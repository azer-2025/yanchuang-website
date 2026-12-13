// Run after first start, before changing the generated password. Restores the original content.
const fs=require('node:fs')
const path=require('node:path')
const assert=require('node:assert/strict')
const {root,origins,embedded,ffmpeg}=require('./config.cjs').loadConfig()
if(!embedded)throw Error('仅允许在开发环境的内置数据库运行此脚本')
const pass=fs.readFileSync(path.join(root,'初始登录.txt'),'utf8').split('\n')[1].trim()
const base=origins[0]+'/api/'
function canEncodeWebp(){
 try{
  const output=require('node:child_process').execFileSync(ffmpeg,['-nostdin','-hide_banner','-encoders'],{windowsHide:true,timeout:10000,encoding:'utf8'})
  return /^\s*V\S*\s+libwebp\s/m.test(output)
 }catch(error){
  if(error.code==='ENOENT')return false
  throw error
 }
}
let cookie=''
async function call(endpoint,body,expected=200,useLogin=true,method){
 const form=body instanceof FormData
 const r=await fetch(base+endpoint,{method:method||(!body?'GET':endpoint==='admin/content'?'PUT':'POST'),
 headers:{origin:origins[0],'x-yc-client':'studio',...(form?{}:{'content-type':'application/json'}),...(useLogin&&cookie?{cookie}:{})},
 body:form?body:JSON.stringify(body)})
 if(r.status!==expected)throw Error(endpoint+' expected '+expected+' got '+r.status+' '+(await r.text()).slice(0,160))
 if(endpoint==='login'&&r.ok)cookie=r.headers.get('set-cookie').split(';')[0]
 if(endpoint.startsWith('files/'))return Buffer.from(await r.arrayBuffer())
 return r.json()
}
async function test(){
 await call('admin/content',undefined,401)
 await call('admin/events',undefined,401)
 await call('admin/analytics',undefined,401)
 await call('admin/session',undefined,401)
 await call('admin/sessions',undefined,401)
 await call('admin/content',{},401)
 await call('login',{username:'admin',password:pass},201)
 const report=await call('admin/analytics')
 assert.ok(Array.isArray(report.daily)&&report.daily.length===7)
 console.log('PASS analytics authorization and seven-day report')
 const active=await call('admin/session')
 assert.match(active.draftScope,/^[a-f0-9]{64}$/)
 assert.equal(active.draftScope,(await call('admin/session')).draftScope)
 assert.deepEqual(Object.keys(active).sort(),['draftScope','name','ok','role'])
 assert.equal(active.role,'owner')
 const sessions=await call('admin/sessions')
 assert.equal(sessions.filter(s=>s.current).length,1)
 assert.ok(sessions.every(s=>!('token' in s)))
 const events=await call('admin/events?filter=auth')
 assert.equal(events.rows[0].action,'登录成功')
 assert.ok(!JSON.stringify(events).includes(pass))
 console.log('PASS authenticated audit and session list')
 let state=await call('admin/content')
 const original=structuredClone(state.data)
 const id='verify-'+crypto.randomUUID()
 const visible=async()=> (await call('content',undefined,200,false)).data.cases.some(c=>c.id===id)
 console.log('Authenticated. Original projects:',original.cases.length,'categories:',original.categories.length)
 let saved=false
 try{
  const raw=fs.readFileSync(path.join(__dirname,'../public/media/obol/direction-pen.webp'))
  const fd=new FormData()
  fd.append('file',new Blob([raw],{type:'image/webp'}),'方向插图.webp')
  const {id:assetId,kind,name,src,processingUnavailable}=await call('admin/media',fd,201)
  const media={id:assetId,kind,name,src}
  const repeated=await call('admin/media',fd,201)
  assert.ok(repeated.reused&&repeated.id===assetId)
  await call('admin/media',undefined,401,false)
  await call('admin/media/'+assetId+'/links',undefined,401,false)
  const file='files/'+media.id
  const card=file+'?variant=card'
  const asset=(await call('admin/media')).items.find(x=>x.id===assetId)
  const thumb=await call(card)
  if(!canEncodeWebp()){
   assert.equal(processingUnavailable,true)
   assert.equal(asset.width,null)
   assert.equal(asset.height,null)
   assert.deepEqual(thumb,raw)
   assert.ok(!fs.existsSync(path.join(root,'uploads','previews',assetId+'.webp')))
   console.log('PASS original-only upload without image processor')
  }else{
   assert.equal(processingUnavailable,undefined)
   assert.ok(asset.width>0&&asset.height>0)
   assert.equal(thumb.toString('ascii',8,12),'WEBP')
   assert.notDeepEqual(thumb,raw)
   const invalid=new FormData()
   invalid.append('file',new Blob([raw.subarray(0,12)],{type:'image/webp'}),'incomplete.webp')
   await call('admin/media',invalid,400)
   console.log('PASS derived card, dimensions and invalid image rejection')
  }
  assert.deepEqual(await call(file),raw)
  await call(file,undefined,404,false)
  await call(card,undefined,404,false)
  console.log('Local file protected and read back byte-for-byte')
  const item={...original.cases[0],id,title:'临时联调验证',status:'draft',cover:media}
  const data={...original,cases:[...original.cases,item]}
  state=await call('admin/content',{revision:state.revision,data});saved=true
  assert.equal(await visible(),false)
  const links=await call('admin/media/'+assetId+'/links')
  assert.ok(links.some(row=>row.title===item.title&&row.status==='draft'))
  await call('admin/media/'+assetId,{action:'trash'},409,true,'PATCH')
  await call('admin/content',{revision:state.revision-1,data},409)
  item.status='published'
  state=await call('admin/content',{revision:state.revision,data})
  assert.equal(await visible(),true)
  assert.deepEqual(await call(file,undefined,200,false),raw)
  assert.deepEqual(await call(card,undefined,200,false),thumb)
  const search='projects?q='+encodeURIComponent(item.title)
  assert.deepEqual((await call(search)).data.cases.map(c=>c.id),[id])
  const [first,second]=await Promise.all([1,2].map(page=>call('projects?limit=1&page='+page)))
  assert.equal(first.data.cases.length,1)
  assert.equal(second.page,2)
  assert.notEqual(first.data.cases[0].id,second.data.cases[0].id)
  const sample=original.cases.find(c=>c.status==='published'&&c.category&&c.zone)
  const filtered=await call('projects?'+new URLSearchParams({category:sample.category,zone:sample.zone}))
  assert.ok(filtered.total>0&&filtered.data.cases.every(c=>c.category===sample.category&&c.zone===sample.zone))
  await call('projects?limit=51',undefined,400)
  console.log('PASS keyword search, pagination, category and zone filters, invalid query')
  const log=await call('admin/events?filter=content')
  assert.ok(log.rows.some(e=>e.action==='发布项目'&&e.ok))
  assert.ok((await call('admin/events?filter=media')).rows.some(e=>e.action==='复用素材'))
  const single='admin/projects/'+id
  const detail=await call(single)
  assert.deepEqual(detail.project,item)
  const {version}=await call(single+'/status',{version:detail.version,status:'draft'},200,true,'PATCH')
  await call('projects/'+id,undefined,404,false)
  await call(file,undefined,404,false)
  await call(card,undefined,404,false)
  await call(single,{version:detail.version,project:item},409,true,'PUT')
  const updated=await call(single,{project:item,version},200,true,'PUT')
  assert.equal((await call('projects/'+id)).project.id,id)
  await call(single,{version:updated.version},200,true,'DELETE')
  await call(single,undefined,404)
  const added=await call('admin/projects',{project:item},201)
  await call('admin/projects',{project:item},409)
  assert.equal(added.project.id,id)
  const other=await call('admin/projects',{project:{...item,id:id+'-second'}},201)
  const batch=(items,status='draft',expected=200,auth=true)=>
   call('admin/projects/status',{items,status},expected,auth,'PATCH')
  const items=[{id,version:added.version},{id:other.project.id,version:other.version}]
  await batch(items,'draft',401,false)
  await batch([],'draft',400)
  await batch(Array(51).fill(items[0]),'draft',400)
  await batch([items[0],items[0]],'draft',400)
  await batch(items,'delete',400)
  await batch([items[0],{...items[1],version:other.version+1}],'draft',409)
  await batch([items[0],{id:id+'-absent',version:1}],'draft',404)
  assert.equal((await call(single)).version,added.version)
  const withdrawn=await batch(items)
  assert.deepEqual(withdrawn,{revision:other.revision+1,changed:2})
  for(const row of items)await call('projects/'+row.id,undefined,404,false)
  const revised=items.map(row=>({...row,version:withdrawn.revision}))
  assert.deepEqual(await batch(revised),{revision:withdrawn.revision,changed:0})
  const published=await batch(revised,'published')
  assert.equal(published.changed,2)
  for(const row of items)assert.equal((await call('projects/'+row.id,undefined,200,false)).project.id,row.id)
  assert.ok((await call('admin/events?filter=content')).rows.some(e=>e.action==='撤下项目'&&e.ok))
  console.log('PASS atomic batch status, selection limits, conflicts, no-op and audit')
  state=path.dirname(root)===path.resolve(require('node:os').tmpdir())&&/^yc-regression-[a-zA-Z0-9]{6}$/.test(path.basename(root))
   ?await require('./verify-sheet.cjs')(call):await call('admin/content')
  console.log('PASS project CRUD, status, conflicts and draft media')
  console.log('PASS draft isolation, revision conflict, publishing and public file delivery')
 }finally{
  if(saved){
   state=await call('admin/content',{revision:state.revision,data:original})
   assert.deepEqual(state.data,original)
   assert.equal(await visible(),false)
  }
  await call('logout',{},201)
  await call('admin/content',undefined,401)
  console.log('PASS restore, unpublish, logout')
 }
}
test().catch(error=>{console.error(error.message);process.exitCode=1})
