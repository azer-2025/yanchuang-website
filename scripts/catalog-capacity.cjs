// Only invoked from regression.cjs, after its disposable API reports ready.
const assert=require('node:assert/strict')
const {dirname,basename,resolve}=require('node:path')
const {tmpdir}=require('node:os')
const {setTimeout:delay}=require('node:timers/promises')

module.exports=async function catalogCapacity(root,api){
 assert.equal(dirname(root),resolve(tmpdir()))
 assert.match(basename(root),/^yc-regression-[a-zA-Z0-9]{6}$/)
 const {config,pool}=require('../server/dist/server/store.js')
 try{
  assert.ok(config.embedded&&!config.production&&config.root===root)
  assert.equal(config.apiHost,'127.0.0.1')
  assert.equal(config.db.host,'127.0.0.1')
  assert.equal(api.exitCode,null)
  const {rows:[{total}]}=await pool.query("SELECT count(*)::int total FROM projects WHERE status='published'")
  assert.ok(total>0)
  const inserted=await pool.query(`
   INSERT INTO projects(id,position,content)
   SELECT 'cap-'||n,100000+n,content||jsonb_build_object('id','cap-'||n,
     'title',CASE WHEN n%4=0 THEN 'capmatch ' ELSE 'sample ' END||n)
   FROM (SELECT content FROM projects WHERE status='published' ORDER BY position LIMIT 1) sample
   CROSS JOIN generate_series(1,1000) n`)
  assert.equal(inserted.rowCount,1000)
  const summaries=[]
  for(const concurrency of [8,24]){
   const timings={paging:[],search:[]}
   const start=performance.now()
   const deadline=AbortSignal.timeout(15000)
   for(let round=0;round<12;round++){
    if(round)await delay(100,undefined,{signal:deadline})
    assert.equal(api.exitCode,null)
    const results=await Promise.allSettled(Array.from({length:concurrency},async (_,i)=>{
     const search=i%2===1
     const kind=search?'search':'paging'
     const page=(search?1:35)+(round+Math.floor(i/2))%12
     const query=new URLSearchParams({page,limit:20,q:search?'capmatch':''})
     const before=performance.now()
     const response=await fetch('http://127.0.0.1:'+config.apiPort+'/api/projects?'+query,{
      redirect:'error',signal:AbortSignal.any([deadline,AbortSignal.timeout(5000)])})
     assert.equal(response.status,200)
     const body=await response.json()
     timings[kind].push(performance.now()-before)
     assert.equal(body.total,search?250:total+1000)
     assert.equal(body.page,page)
     assert.equal(body.data.cases.length,20)
     assert.ok(body.data.cases.every(c=>c.status==='published'))
     if(search)assert.deepEqual(body.data.cases.map(c=>c.id),
      Array.from({length:20},(_,i)=>'cap-'+(4*((page-1)*20+i+1))))
    }))
    for(const result of results)if(result.status==='rejected')throw result.reason
   }
   const elapsedMs=Math.round(performance.now()-start)
   const tier={concurrency,elapsedMs}
   for(const [kind,values] of Object.entries(timings)){
    values.sort((a,b)=>a-b)
    const percentile=p=>Math.round(values[Math.ceil(values.length*p)-1]*10)/10
    tier[kind]={requests:values.length,p50Ms:percentile(.5),p95Ms:percentile(.95)}
   }
   summaries.push(tier)
  }
  console.log(JSON.stringify({scope:'disposable loopback only',synthetic:1000,tiers:summaries}))
 }finally{await pool.end()}
}
