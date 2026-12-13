// Node 22; no database, credentials or outgoing requests.
import {test,after} from 'node:test'
import assert from 'node:assert/strict'
import {createServer} from 'vite'

const server=await createServer({configFile:false,server:{middlewareMode:true,watch:null,hmr:false,ws:false},optimizeDeps:{noDiscovery:true}})
after(()=>server.close())
const {api,ApiError,notify,readable}=await server.ssrLoadModule('/src/studio/api.ts')
const session={ok:true,name:'admin',role:'owner'}
const unavailable=()=>Response.json({message:'INTERNAL_ONLY'},{status:503})
const nativeTimeout=globalThis.setTimeout
function shorten(t){
 t.mock.method(globalThis,'setTimeout',(f,ms,...a)=>nativeTimeout(f,ms===350?1:30,...a))
}

test('GET retries transient failures once; server retry hints and 429 prevent automatic replay',async t=>{
 shorten(t)
 let calls=0
 t.mock.method(globalThis,'fetch',()=>{if(++calls===1)throw Error('INTERNAL_ONLY');return Response.json(session)})
 assert.deepEqual(await api('admin/session'),session)
 assert.equal(calls,2)
 const failed=t.mock.method(globalThis,'fetch',unavailable)
 await assert.rejects(api('admin/session'),e=>e.status===503&&!e.message.includes('INTERNAL_ONLY'))
 assert.equal(failed.mock.callCount(),2)
 for(const status of [429,503]){
  const stop=t.mock.method(globalThis,'fetch',()=>new Response(null,{status,headers:{'Retry-After':'60'}}))
  await assert.rejects(api('admin/session'),{status})
  assert.equal(stop.mock.callCount(),1)
 }
})

test('timeout covers reading the body; pre-cancelled and in-flight GETs remain cancelled',async t=>{
 shorten(t)
 const stalled=t.mock.method(globalThis,'fetch',(_,init)=>({
  ok:true,status:200,json:()=>new Promise((_,reject)=>init.signal.addEventListener('abort',()=>reject(init.signal.reason)))
 }))
 await assert.rejects(api('admin/session'),{status:408})
 assert.equal(stalled.mock.callCount(),2)
 const request=new AbortController()
 const pending=api('admin/session',undefined,'GET',request.signal)
 await Promise.resolve()
 request.abort()
 await assert.rejects(pending,{name:'AbortError'})
 await assert.rejects(api('admin/session',undefined,'GET',request.signal),{name:'AbortError'})
 assert.equal(stalled.mock.callCount(),3)
 await assert.rejects(api('admin/projects',{project:{}}),e=>e.status===408&&e.message.includes('避免重复提交'))
 assert.equal(stalled.mock.callCount(),4)
})

test('cancelling during backoff suppresses the second read',async t=>{
 const request=new AbortController()
 const failed=t.mock.method(globalThis,'fetch',unavailable)
 const load=api('admin/session',undefined,'GET',request.signal)
 await new Promise(resolve=>setImmediate(resolve))
 request.abort()
 await assert.rejects(load,{name:'AbortError'})
 assert.equal(failed.mock.callCount(),1)
})

test('failed writes are uncertain, never reissued or transparently redirected',async t=>{
 for(const method of ['POST','PUT','PATCH','DELETE']){
  for(const respond of [unavailable,()=>{throw Error('INTERNAL_ONLY')},()=>new Response('<html/>'),()=>Response.json({ok:true})]){
   const send=t.mock.method(globalThis,'fetch',respond)
   await assert.rejects(api('admin/projects',{},method),e=>e instanceof ApiError&&e.message.includes('避免重复提交'))
   assert.equal(send.mock.callCount(),1)
   assert.equal(send.mock.calls[0].arguments[1].redirect,'error')
  }
 }
})

test('400/409 business remediation is retained, diagnostics are hidden, admin expiry is separate from bad login',async t=>{
 const previous=globalThis.window
 globalThis.window=new EventTarget()
 t.after(()=>{if(previous)globalThis.window=previous;else delete globalThis.window})
 let expired=0
 window.addEventListener('yc-expired',()=>expired++)
 const mock=t.mock.method(globalThis,'fetch',()=>new Response('<html/>',{status:401}))
 await assert.rejects(api('login',{}),{status:401,message:/账号或密码/})
 assert.equal(expired,0)
 await assert.rejects(api('admin/session'),{status:401,message:/重新登录/})
 assert.equal(expired,1)
 assert.equal(mock.mock.callCount(),2)
 for(const status of [400,403,404,409,413,429]){
  const failed=t.mock.method(globalThis,'fetch',()=>Response.json({message:'INTERNAL_ONLY'},{status}))
  await assert.rejects(api('admin/projects',{}),e=>e.status===status&&!readable(e).includes('INTERNAL_ONLY'))
  assert.equal(failed.mock.callCount(),1)
 }
 const message='该项目已被其他窗口修改，请刷新后核对再保存。'
 t.mock.method(globalThis,'fetch',()=>Response.json({message},{status:409}))
 await assert.rejects(api('admin/projects/1',{},'PUT'),{status:409,message})
 assert.doesNotMatch(readable(new Error('INTERNAL_ONLY')),/INTERNAL_ONLY/)
})

test('invalid 200 payloads never enter list/session views; successful upload and form headers survive',async t=>{
 shorten(t)
 for(const path of ['admin/session','admin/projects?page=1','admin/analytics?days=7','admin/backups','admin/media','admin/inquiries']){
  t.mock.method(globalThis,'fetch',()=>Response.json({message:'INTERNAL_ONLY'}))
  await assert.rejects(api(path),{status:502})
 }
 const upload={id:'file',src:'/api/files/file',name:'sample.png',kind:'image'}
 const send=t.mock.method(globalThis,'fetch',()=>Response.json(upload))
 const form=new FormData()
 assert.deepEqual(await api('admin/media',form),upload)
 const init=send.mock.calls[0].arguments[1]
 assert.equal(init.body,form)
 assert.equal(init.headers['Content-Type'],undefined)
 assert.equal(init.headers['X-YC-Client'],'studio')
})

test('a blocked broadcast channel cannot undo a successful save',t=>{
 t.mock.method(globalThis,'BroadcastChannel',function(){throw Error('blocked')})
 assert.doesNotThrow(notify)
})
