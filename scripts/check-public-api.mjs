// node --test scripts/check-public-api.mjs; no network or database access.
import {test,after} from 'node:test'
import assert from 'node:assert/strict'
import {createServer} from 'vite'

const server=await createServer({configFile:false,server:{middlewareMode:true,watch:null,hmr:false},optimizeDeps:{noDiscovery:true}})
after(()=>server.close())
const {loadPublicSnapshot,loadPublicProject,loadProjectPage,pageQuery}=await server.ssrLoadModule('/src/publicApi.ts')
const project={id:'A/B?',title:'示例',status:'published',blocks:[]}
const snapshot={revision:1,data:{home:{},company:{},contact:{},cases:[project],categories:[]}}
const fail=()=>new Response('private server hint',{status:503})
const cache=new Map()
globalThis.sessionStorage={getItem:key=>cache.get(key),setItem:(key,value)=>cache.set(key,value),removeItem:key=>cache.delete(key)}
const nativeTimeout=globalThis.setTimeout
// Compress the backoff and deadline, retaining their order.
globalThis.setTimeout=(cb,ms,...args)=>nativeTimeout(cb,ms===6000?60:ms===350?1:ms,...args)

test('GET retries once, uses validated cache only on transient failure and respects expiry',async t=>{
 let calls=0
 t.mock.method(globalThis,'fetch',()=>++calls===1?fail():Response.json(snapshot))
 assert.deepEqual(await loadPublicSnapshot(),{snapshot,stale:false})
 assert.equal(calls,2)
 globalThis.fetch=()=>{calls++;return fail()}
 assert.deepEqual(await loadPublicSnapshot(),{snapshot,stale:true})
 assert.equal(calls,4)
 const later=Date.now()+31*60*1000
 t.mock.method(Date,'now',()=>later)
 await assert.rejects(loadPublicSnapshot(),e=>e.status===503&&!e.message.includes('private'))
 assert.equal(calls,6)
})
test('encoded detail uses only matching cache; 404 is authoritative and evicts stale data',async t=>{
 cache.clear()
 t.mock.method(globalThis,'fetch',path=>{
  assert.equal(path,'/api/projects/A%2FB%3F')
  return Response.json({project})
 })
 assert.equal((await loadPublicProject(project.id)).stale,false)
 globalThis.fetch=fail
 await assert.rejects(loadPublicProject('other'),{status:503})
 assert.equal((await loadPublicProject(project.id)).stale,true)
 let count=0
 globalThis.fetch=()=>{count++;return new Response(null,{status:404})}
 await assert.rejects(loadPublicProject(project.id),{status:404})
 assert.equal(count,1)
 globalThis.fetch=fail
 await assert.rejects(loadPublicProject(project.id),{status:503})
})
test('timeout aborts both attempts; caller cancellation never retries or falls back',async t=>{
 cache.clear()
 const fetch=t.mock.method(globalThis,'fetch',(_,options)=>new Promise((_,reject)=>{
  options.signal.addEventListener('abort',()=>reject(options.signal.reason))
 }))
 await assert.rejects(loadPublicSnapshot(),{status:408})
 assert.equal(fetch.mock.callCount(),2)
 const request=new AbortController()
 const pending=loadPublicSnapshot(request.signal)
 request.abort()
 await assert.rejects(pending,{name:'AbortError'})
 assert.equal(fetch.mock.callCount(),3)
})
test('draft and malformed responses do not poison the tab cache',async t=>{
 cache.clear()
 t.mock.method(globalThis,'fetch',()=>Response.json({project:{...project,status:'draft'}}))
 await assert.rejects(loadPublicProject(project.id),{status:502})
 assert.equal(cache.size,0)
 globalThis.fetch=()=>Response.json({data:{}})
 await assert.rejects(loadPublicSnapshot(),{status:502})
 assert.equal(cache.size,0)
})

test('bounded showcase and last page outside it; only matching detail survives a refresh',async t=>{
 cache.clear()
 const page={...snapshot,page:2,pages:2,total:7,limit:6,tags:['C++'],categories:['a']}
 const query=pageQuery({zone:'sw',category:'a',tech:'C++',q:' A&B ',page:99})
 assert.equal(query,'page=99&limit=6&zone=sw&category=a&tech=C%2B%2B&q=A%26B')
 const responses=new Map([
  ['/api/showcase',{revision:1,data:{...snapshot.data,cases:[]}}],
  ['/api/projects?'+query,page],['/api/projects/A%2FB%3F',{project}]
 ])
 t.mock.method(globalThis,'fetch',path=>Response.json(responses.get(path)))
 assert.deepEqual((await loadPublicSnapshot()).snapshot.data.cases,[])
 assert.deepEqual(await loadProjectPage(query),page)
 assert.equal(cache.size,1)
 await loadPublicProject(project.id)
 await loadPublicSnapshot()
 globalThis.fetch=fail
 assert.equal((await loadPublicProject(project.id)).stale,true)
 await assert.rejects(loadProjectPage(query),{status:503})
})
test('page validation rejects inconsistent totals, draft entries and unpaged responses',async t=>{
 const query=pageQuery({zone:'',category:'',tech:'',q:'',page:-2})
 assert.equal(query,'page=1&limit=6')
 const good={...snapshot,page:1,pages:1,total:1,limit:6,tags:[],categories:[]}
 let value=good
 t.mock.method(globalThis,'fetch',()=>Response.json(value))
 for(value of [snapshot,{...good,total:2},{...good,data:{...snapshot.data,cases:[{...project,status:'draft'}]}}]){
  await assert.rejects(loadProjectPage(query),{status:502})
 }
})
