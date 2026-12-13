// Run after first start, before changing the generated password. Restores the original content.
const fs=require('node:fs')
const path=require('node:path')
const assert=require('node:assert/strict')
const {root,origins,embedded}=require('./config.cjs').loadConfig()
if(!embedded)throw Error('仅允许在开发环境的内置数据库运行此脚本')
const pass=fs.readFileSync(path.join(root,'初始登录.txt'),'utf8').split('\n')[1].trim()
const base=origins[0]+'/api/'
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
 await call('admin/sessions',undefined,401)
 await call('admin/content',{},401)
 await call('login',{username:'admin',password:pass},201)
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
  const {id:assetId,kind,name,src}=await call('admin/media',fd,201)
  const media={id:assetId,kind,name,src}
  const repeated=await call('admin/media',fd,201)
  assert.ok(repeated.reused&&repeated.id===assetId)
  await call('admin/media',undefined,401,false)
  await call('admin/media/'+assetId+'/links',undefined,401,false)
  const file='files/'+media.id
  assert.deepEqual(await call(file),raw)
  await call(file,undefined,404,false)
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
  const log=await call('admin/events?filter=content')
  assert.ok(log.rows.some(e=>e.action==='发布项目'&&e.ok))
  assert.ok((await call('admin/events?filter=media')).rows.some(e=>e.action==='复用素材'))
  const single='admin/projects/'+id
  const detail=await call(single)
  assert.deepEqual(detail.project,item)
  const {version}=await call(single+'/status',{version:detail.version,status:'draft'},200,true,'PATCH')
  await call('projects/'+id,undefined,404,false)
  await call(file,undefined,404,false)
  await call(single,{version:detail.version,project:item},409,true,'PUT')
  const updated=await call(single,{project:item,version},200,true,'PUT')
  assert.equal((await call('projects/'+id)).project.id,id)
  await call(single,{version:updated.version},200,true,'DELETE')
  await call(single,undefined,404)
  const added=await call('admin/projects',{project:item},201)
  await call('admin/projects',{project:item},409)
  assert.equal(added.project.id,id)
  state=await call('admin/content')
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
