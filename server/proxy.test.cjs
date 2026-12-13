// Compile with pnpm build:server first. All sockets are loopback only.
const {test}=require('node:test')
const assert=require('node:assert/strict')
const {once}=require('node:events')
const {ExpressAdapter}=require('@nestjs/platform-express')
const {installProductionProxy}=require('./dist/server/proxy.js')
const {actor}=require('./dist/server/audit.js')
const loopback='127.0.0.1'
const headers={'x-forwarded-for':'192.0.2.25','x-forwarded-proto':'https'}

async function gateway(t,peer=loopback){
 const app=new ExpressAdapter().getInstance()
 installProductionProxy(app,peer)
 app.use((req,res)=>res.json({ip:req.ip,audit:actor(req).ip}))
 const server=app.listen(0,loopback)
 t.after(async()=>{
  server.closeAllConnections()
  await new Promise(done=>server.close(done))
 })
 await once(server,'listening')
 const base='http://'+loopback+':'+server.address().port
 return (path,headers={},method='GET')=>fetch(base+path,{headers,method,redirect:'error',
   signal:AbortSignal.timeout(3000)})
}

test('approved peer: Express, rate-limit inputs and audit use the same canonical client',async t=>{
 const request=await gateway(t)
 for(const [raw,ip] of [['192.0.2.25','192.0.2.25'],['::ffff:c000:219','192.0.2.25'],['2001:DB8:0::8','2001:db8::8']]){
  const res=await request('/',{...headers,'x-forwarded-for':raw})
  assert.equal(res.status,200)
  assert.deepEqual(await res.json(),{ip,audit:ip})
 }
})
test('a different configured TCP peer cannot provide visitor identity',async t=>{
 const request=await gateway(t,'203.0.113.10')
 const res=await request('/',headers)
 assert.equal(res.status,403)
 assert.match(res.headers.get('cache-control'),/no-store/)
 assert.deepEqual(await res.json(),{message:'请求来源不受信任'})
})
test('production rejects missing, non-HTTPS, ambiguous or invalid gateway identity',async t=>{
 const request=await gateway(t)
 for(const values of [{},{'x-forwarded-for':'192.0.2.25'},{'x-forwarded-proto':'https'},
   {...headers,'x-forwarded-proto':'http'}, {...headers,'x-forwarded-for':'192.0.2.1, 192.0.2.2'},
   {...headers,'x-forwarded-for':'unspecified'},{...headers,'x-forwarded-for':'::'}]){
  assert.equal((await request('/',values)).status,403)
 }
})
test('header-free loopback exception is exact, read-only and health-only',async t=>{
 const request=await gateway(t)
 for(const method of ['GET','HEAD'])assert.equal((await request('/api/health',{},method)).status,200)
 assert.equal((await request('/api/health',{},'POST')).status,403)
 for(const value of [{'x-forwarded-proto':'https'},{'x-real-ip':'192.0.2.25'},{forwarded:'proto=https'}])
  assert.equal((await request('/api/health',value)).status,403)
 for(const path of ['/api/health?detail=1','/api/health/','/api/projects','/api/admin/content','/']){
  assert.equal((await request(path)).status,403)
 }
})
