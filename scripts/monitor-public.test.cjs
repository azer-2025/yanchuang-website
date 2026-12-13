'use strict'
const {test}=require('node:test')
const assert=require('node:assert/strict')
const {EventEmitter}=require('node:events')
const {spawnSync}=require('node:child_process')
const https=require('node:https')
const {probe}=require('./monitor-public.cjs')

const origin='https://stage.example.invalid'
const page='<html><head><meta name="yc-origin" content="'+origin+'"></head><body><div id="root"><main>研创亦行</main></div></body></html>'
const healthy='{"ok":true,"database":true,"storage":true}'

// Replace the transport, not the checks. No DNS, network, live secrets or insecure TLS switch.
function fixture(t,{home={},health={}}={}){
 const requests=[]
 t.mock.method(https,'get',(url,options,onResponse)=>{
  const item=url===origin+'/'?home:health
  const request=new EventEmitter()
  request.destroy=()=>{request.destroyed=true}
  requests.push({url,options,request})
  queueMicrotask(()=>{
   if(item.error)return request.emit('error',Object.assign(Error('hidden-data'),{code:item.error}))
   if(item.noHeaders)return
   const response=Object.assign(new EventEmitter(),{
    statusCode:item.status??200,complete:item.complete??true,
    headers:{'content-type':(item===home?'text/html':'application/json')+'; charset=utf-8',
     'cache-control':'private, no-store',...item.headers}
   })
   onResponse(response)
   for(const part of item.parts??[item===home?page:healthy])response.emit('data',Buffer.from(part))
   if(!item.stall)response.emit('end')
  })
  return request
 })
 return requests
}

test('missing or malformed config does not make requests or leak values',async t=>{
 const calls=fixture(t)
 for(const bad of [undefined,'','http://stage.example.invalid',origin+'/admin',origin+'/.',origin+'?token=hidden-data',
  origin+'#',origin+':444','https://user:hidden-data@stage.example.invalid','https://127.1','https://0x7f.1',
  'https://[::1]','https://localhost','https://api.localhost','https://bad..invalid','https://test.local']){
  assert.equal((await probe(bad)).reason,'config')
 }
 assert.equal(calls.length,0)
 const run=spawnSync(process.execPath,[require.resolve('./monitor-public.cjs')],{
  env:{...process.env,YC_PUBLIC_PROBE_ORIGIN:origin+'?token=hidden-data'},encoding:'utf8',timeout:5000
 })
 assert.equal(run.status,2)
 assert.equal(JSON.parse(run.stdout).reason,'config')
 assert.doesNotMatch(run.stdout+run.stderr,/hidden-data/)
})

test('one verified HTTPS GET per endpoint; no auth, retries or credentials',async t=>{
 const calls=fixture(t,{home:{parts:[page.slice(0,15),page.slice(15)]}})
 const result=await probe(origin.toUpperCase()+':443/')
 assert.equal(result.ok,true)
 assert.equal(result.health.status,200)
 assert.deepEqual(calls.map(c=>c.url),[origin+'/',origin+'/api/health'])
 for(const {options} of calls){
  assert.equal(options.rejectUnauthorized,true)
  assert.equal(options.minVersion,'TLSv1.2')
  assert.equal(options.maxHeaderSize,16384)
  assert.deepEqual(Object.keys(options.headers).sort(),['Accept','Accept-Encoding','Cache-Control'])
 }
})

for(const [check,reason,change] of [
 ['home','redirect',{status:308,headers:{location:'https://hidden-data.invalid/'}}],
 ['home','home-content',{parts:['<html>hidden-data</html>']}],
 ['home','home-content',{parts:[page.replace(origin,'https://wrong.invalid')]}],
 ['home','home-content',{parts:[page.replace('<main>','')]}],
 ['home','content-type',{headers:{'content-type':'text/plain'}}],
 ['home','too-large',{headers:{'content-length':524289}}],
 ['home','incomplete',{complete:false}],
 ['home','tls',{error:'ERR_TLS_CERT_ALTNAME_INVALID'}],
 ['health','tls',{error:'CERT_HAS_EXPIRED'}],
 ['health','dns',{error:'ENOTFOUND'}],
 ['health','network',{error:'ECONNRESET'}],
 ['health','http',{status:503,parts:['hidden-data']}],
 ['health','health-cache',{headers:{'cache-control':'public'}}],
 ['health','health-cache',{headers:{age:'8'}}],
 ['health','health-json',{parts:['hidden-data']}],
 ['health','health-state',{parts:['{"ok":true}']}],
 ['health','health-state',{parts:[healthy.replace('true','"true"')]}],
 ['health','health-state',{parts:[healthy.replace('storage":true','storage":false')]}],
 ['health','too-large',{parts:['界'.repeat(1000),'界'.repeat(500)]}]
]){
 test(check+' rejects '+reason+' '+(change.error??change.status??''),async t=>{
  const calls=fixture(t,{[check]:change})
  const result=await probe(origin)
  assert.equal(result.ok,false)
  assert.equal(result[check].reason,reason)
  assert.equal(result[check==='home'?'health':'home'].ok,true)
  assert.equal(calls.length,2)
  assert.doesNotMatch(JSON.stringify(result),/hidden-data|<html>|database/)
 })
}

test('a hung lookup and an unfinished response are both cancelled at the deadline',async t=>{
 t.mock.timers.enable({apis:['setTimeout']})
 const calls=fixture(t,{home:{noHeaders:true},health:{stall:true}})
 const run=probe(origin)
 await Promise.resolve()
 t.mock.timers.tick(6000)
 const result=await run
 assert.equal(result.home.reason,'timeout')
 assert.equal(result.home.status,0)
 assert.equal(result.health.reason,'timeout')
 assert.equal(result.health.status,200)
 assert.ok(calls.every(c=>c.request.destroyed))
})
