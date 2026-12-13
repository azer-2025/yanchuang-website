// After build:server. Exercise the real INSERT parameters with synthetic
// finish events; no live request, database or filesystem is needed.
const test=require('node:test')
const assert=require('node:assert/strict')
const {EventEmitter}=require('node:events')
const {setImmediate:tick}=require('node:timers/promises')
const {failureAudit}=require('./dist/server/failureAudit')
const owner={name:'admin',role:'owner'},analyst={name:'reader',role:'analyst'}

function fixture(write){
 const events=[]
 const watch=failureAudit({async query(sql,args){
  events.push(args)
  if(write)await write()
 }})
 function send({method='POST',path='/api/admin/accounts',status=400,user=owner,ip='192.0.2.4'}={}){
  const req={method,ip,route:{path},get:()=> 'Chrome/1 private-ua'}
  for(const field of ['body','url','originalUrl','query','params','path']){
   Object.defineProperty(req,field,{get(){assert.fail('read '+field)}})
  }
  const res=Object.assign(new EventEmitter(),{locals:{},statusCode:200})
  watch(req,res)
  res.locals.auditPrincipal=user
  res.statusCode=status
  res.emit('finish')
  res.emit('finish')
  assert.equal(res.statusCode,status)
 }
 return {events,send}
}

test('matched account and follow-up actions persist a single minimal snapshot each',()=>{
 const {events,send}=fixture()
 send()
 send({user:analyst,method:'PATCH',path:'/api/admin/inquiries/:id',status:403,ip:'private-header'})
 send({method:'PATCH',path:'/api/admin/inquiries/:id',status:500,ip:'2001:db8::1'})
 assert.deepEqual(events,[
  ['admin','192.0.2.4','Chrome','auth','账号管理失败','HTTP 400 · 管理员',false],
  ['reader','','Chrome','content','咨询跟进失败','HTTP 403 · 统计员',false],
  ['admin','2001:db8::1','Chrome','content','咨询跟进失败','HTTP 500 · 管理员',false]
 ])
})

test('skip missing identities, reads, public or unknown routes and non-error statuses',()=>{
 const {events,send}=fixture()
 for(const user of [null,{},true,{name:'admin',role:'unknown'}])send({user})
 for(const status of [201,302,399,600,NaN,400.5,'500'])send({status})
 for(const method of ['GET','HEAD','OPTIONS','DELETE'])send({method})
 for(const path of ['/api/inquiries','/api/login','/api/admin/accounts/unknown'])send({path})
 assert.deepEqual(events,[])
})

test('password rejection and throttling do not double log; guard denials still belong to the analyst',()=>{
 const {events,send}=fixture()
 const path='/api/admin/password'
 send({path,status:403})
 send({path,status:429})
 send({path,status:403,user:analyst})
 send({path,status:400})
 assert.deepEqual(events.map(e=>[e[0],e[4],e[5]]),[
  ['reader','修改密码失败','HTTP 403 · 统计员'],['admin','修改密码失败','HTTP 400 · 管理员']
 ])
})

test('previously covered media, backup and project writes retain their groups',()=>{
 const {events,send}=fixture()
 send({method:'PATCH',path:'/api/admin/media/:id'})
 send({path:'/api/admin/backups'})
 send({path:'/api/admin/restore'})
 send({method:'PATCH',path:'/api/admin/projects/:id/status'})
 assert.deepEqual(events.map(e=>e[3]),['media','backup','backup','content'])
})

test('503 never asserts that an uncertain write was rolled back',()=>{
 const {events,send}=fixture()
 for(const path of ['/api/admin/media','/api/admin/restore'])send({path,status:503})
 assert.deepEqual(events.map(e=>e[4]),['素材操作结果待核对','恢复数据结果待核对'])
})

test('stalled and failed audit writes are bounded and recover without echoing errors',async t=>{
 const warnings=t.mock.method(console,'error',()=>{})
 const gate=Promise.withResolvers()
 const {events,send}=fixture(()=>gate.promise)
 for(let i=0;i<20;i++)send()
 assert.equal(events.length,4)
 gate.reject(new Error('private database detail'))
 await tick()
 assert.equal(warnings.mock.callCount(),1)
 assert.deepEqual(warnings.mock.calls[0].arguments,['部分管理操作失败记录未能写入'])
 send()
 await tick()
 assert.equal(events.length,5)
})

test('database rejection alone emits a generic warning and does not change the status',async t=>{
 const warnings=t.mock.method(console,'error',()=>{})
 fixture(()=>{throw Error('private query')}).send({status:409})
 await tick()
 assert.equal(warnings.mock.callCount(),1)
 assert.deepEqual(warnings.mock.calls[0].arguments,['部分管理操作失败记录未能写入'])
})
