// Opt-in, only invoked by regression.cjs after its disposable Nest API is ready.
const assert=require('node:assert/strict')
const {dirname,basename,resolve,join}=require('node:path')
const {readFileSync}=require('node:fs')
const {tmpdir}=require('node:os')
const {setTimeout:delay}=require('node:timers/promises')

async function login(base,config){
 // No standing credentials: use only the development password generated for this temp cluster.
 const [username,password]=readFileSync(join(config.root,'\u521d\u59cb\u767b\u5f55.txt'),'utf8').trim().split('\n')
 const response=await fetch(base+'/login',{method:'POST',redirect:'error',signal:AbortSignal.timeout(5000),
  headers:{origin:config.origins[0],'x-yc-client':'studio','content-type':'application/json'},
  body:JSON.stringify({username,password})})
 assert.equal(response.status,201)
 assert.equal((await response.json()).ok,true)
 const cookie=response.headers.get('set-cookie')?.split(';')[0]
 assert.ok(cookie?.startsWith('yc_session='))
 return cookie
}

// Shared by the disposable database load and the offline export/approval regression.
function largeBatch(cases,offset){
 return Array.from({length:250},(_,i)=>{
  const n=offset+i+1
  const template=cases[(n+Math.floor(n/cases.length))%cases.length]
  return {...template,id:'cap-'+n,title:template.title+(n%4===0?' capmatch ':' sample ')+n,
   updated:new Date(Date.UTC(2025,0,1+n%365)).toISOString().slice(0,10),
   featured:n%7===0,status:n%5===0?'draft':'published'}
 })
}

async function largeProfile(store,base){
 const {writeProjects}=require('../server/dist/server/catalog.js')
 const {cases}=require('../server/dist/server/content.js').initial()
 assert.equal((await store.pool.query('SELECT count(*)::int n FROM projects')).rows[0].n,cases.length)
 const synthetic=10000
 const seedDeadline=AbortSignal.timeout(60000)
 // Normalize the same way as the application, including project blocks, tags, and search fields.
 const all=[...cases]
 await store.transaction(async db=>{
  await db.query("SET LOCAL statement_timeout='5s'")
  for(let offset=0;offset<synthetic;offset+=250){
   seedDeadline.throwIfAborted()
   const batch=largeBatch(cases,offset)
   await writeProjects(db,batch,1,all.length+1)
   all.push(...batch)
  }
  await db.query('ANALYZE projects; ANALYZE project_blocks')
 })
 const cookie=await login(base,store.config)
 // Mirror the account-page GET and download format separately from timed pagination.
 const response=await fetch(base+'/admin/content',{headers:{cookie},redirect:'error',signal:AbortSignal.timeout(10000)})
 assert.equal(response.status,200)
 const {data}=await response.json()
 assert.deepEqual(data.cases.map(c=>c.id),all.map(c=>c.id))
 const exportBytes=Buffer.byteLength(JSON.stringify(data,null,2))
 assert.ok(exportBytes<=require('./check-launch-evidence.cjs').exportLimit,'Admin export exceeds offline review limit')
 console.log(JSON.stringify({scope:'disposable admin export only',projects:data.cases.length,exportBytes}))
 const published=all.filter(c=>c.status==='published')
 // Independent ordering oracle: stable sort retains insertion position within each date.
 const recent=[...all].sort((a,b)=>b.updated.localeCompare(a.updated))
 const matches=c=>c.title.includes('capmatch')
 const scenarios=[
  {kind:'publicPaging',rows:published},
  {kind:'publicSearch',rows:published.filter(matches),q:'capmatch'},
  {kind:'adminPaging',rows:recent,admin:true},
  {kind:'adminDraftSearch',rows:recent.filter(c=>matches(c)&&c.status==='draft'),q:'capmatch',admin:true}
 ]
 return {synthetic,concurrency:[8,12],scenarios:scenarios.map(({kind,rows,q,admin})=>{
  const limit=admin?8:20
  const pages=Math.ceil(rows.length/limit)
  const scope=q?recent.filter(matches):recent
  const counts={total:scope.length,draft:scope.filter(c=>c.status==='draft').length,
   published:scope.filter(c=>c.status==='published').length,
   featured:scope.filter(c=>c.status==='published'&&c.featured).length}
  return {kind,cookie:admin?cookie:undefined,request(turn){
   // Deliberate past-end requests must clamp to the actual, sometimes partial, final page.
   const page=pages-turn%12
   const query={limit,page:page===pages?pages+1:page}
   if(q)query.q=q
   if(admin&&q)query.status='draft'
   return {query,check(body){
    assert.equal(body.total,rows.length)
    assert.equal(body.page,page)
    assert.equal(body.pages,pages)
    const expected=rows.slice((page-1)*limit,page*limit)
    assert.deepEqual(body.data.cases.map(c=>[c.id,c.status]),expected.map(c=>[c.id,c.status]))
    if(admin){
     assert.deepEqual(body.counts,counts)
     assert.deepEqual(body.versions,Object.fromEntries(expected.map(c=>[c.id,1])))
    }else assert.equal(body.versions,undefined)
   }}
  }}
 })}
}

async function smallProfile({pool}){
 const {rows:[{total}]}=await pool.query("SELECT count(*)::int total FROM projects WHERE status='published'")
 assert.ok(total>0)
 const inserted=await pool.query(`
  INSERT INTO projects(id,position,content)
  SELECT 'cap-'||n,100000+n,content||jsonb_build_object('id','cap-'||n,
    'title',CASE WHEN n%4=0 THEN 'capmatch ' ELSE 'sample ' END||n)
  FROM (SELECT content FROM projects WHERE status='published' ORDER BY position LIMIT 1) sample
  CROSS JOIN generate_series(1,1000) n`)
 assert.equal(inserted.rowCount,1000)
 return {synthetic:1000,concurrency:[8,24],scenarios:['paging','search'].map(kind=>({
  kind,request(turn){
   const search=kind==='search'
   const page=(search?1:35)+turn%12
   return {query:{page,limit:20,q:search?'capmatch':''},check(body){
    assert.equal(body.total,search?250:total+1000)
    assert.equal(body.page,page)
    assert.equal(body.data.cases.length,20)
    assert.ok(body.data.cases.every(c=>c.status==='published'))
    if(search)assert.deepEqual(body.data.cases.map(c=>c.id),
     Array.from({length:20},(_,i)=>'cap-'+(4*((page-1)*20+i+1))))
   }}
  }
 }))}
}

async function runTier(api,base,scenarios,concurrency,timeout){
 const timings=Object.fromEntries(scenarios.map(({kind})=>[kind,[]]))
 const start=performance.now()
 const deadline=AbortSignal.timeout(timeout)
 for(let round=0;round<12;round++){
  if(round)await delay(100,undefined,{signal:deadline})
  assert.equal(api.exitCode,null)
  const results=await Promise.allSettled(Array.from({length:concurrency},async (_,i)=>{
   const {kind,cookie,request}=scenarios[i%scenarios.length]
   const {query,check}=request(round+Math.floor(i/scenarios.length))
   const path=cookie?'/admin/projects?':'/projects?'
   const before=performance.now()
   const response=await fetch(base+path+new URLSearchParams(query),{
    headers:cookie?{cookie}:{},redirect:'error',signal:AbortSignal.any([deadline,AbortSignal.timeout(5000)])})
   assert.equal(response.status,200,kind+' page '+query.page)
   const body=await response.json()
   timings[kind].push(performance.now()-before)
   check(body)
  }))
  for(const result of results)if(result.status==='rejected')throw result.reason
 }
 const tier={concurrency,elapsedMs:Math.round(performance.now()-start)}
 for(const [kind,values] of Object.entries(timings)){
  values.sort((a,b)=>a-b)
  const percentile=p=>Math.round(values[Math.ceil(values.length*p)-1]*10)/10
  tier[kind]={requests:values.length,p50Ms:percentile(.5),p95Ms:percentile(.95)}
 }
 return tier
}

module.exports=async function catalogCapacity(root,api){
 assert.equal(dirname(root),resolve(tmpdir()))
 assert.match(basename(root),/^yc-regression-[a-zA-Z0-9]{6}$/)
 assert.equal(api.spawnargs[1],'server/dist/server/main.js')
 assert.equal(api.exitCode,null)
 const store=require('../server/dist/server/store.js')
 const {config,pool}=store
 try{
  assert.ok(config.embedded&&!config.production&&config.root===root)
  assert.equal(config.apiHost,'127.0.0.1')
  assert.equal(config.db.host,'127.0.0.1')
  const pidFile=readFileSync(join(root,'postgres17','postmaster.pid'),'utf8').split(/\r?\n/)
  assert.equal(Number(pidFile[3]),config.db.port)
  const base='http://127.0.0.1:'+config.apiPort+'/api'
  const large=process.argv.includes('--large')
  const profile=large?await largeProfile(store,base):await smallProfile(store)
  const tiers=[]
  for(const concurrency of profile.concurrency)
   tiers.push(await runTier(api,base,profile.scenarios,concurrency,large?30000:15000))
  console.log(JSON.stringify({scope:'disposable loopback only',synthetic:profile.synthetic,tiers}))
 }finally{await pool.end()}
}

module.exports.largeBatch=largeBatch
