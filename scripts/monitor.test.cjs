const test=require('node:test')
const assert=require('node:assert/strict')
const http=require('node:http')
const {once}=require('node:events')
const {probe,incidentTracker,standaloneConfig}=require('./monitor.cjs')

async function fixture(t,respond){
 const server=http.createServer((req,res)=>{
  assert.equal(req.url,'/api/health')
  assert.equal(req.headers.host,'site.invalid')
  respond(res)
 })
 server.listen(0,'127.0.0.1')
 await once(server,'listening')
 t.after(()=>{
  server.close()
  server.closeAllConnections()
 })
 return {apiPort:server.address().port,hosts:['site.invalid']}
}

const healthy={ok:true,database:true,storage:true}
for(const [status,body,reason] of [
 [200,JSON.stringify(healthy),'healthy'],
 [503,JSON.stringify({...healthy,ok:false,storage:false}),'dependency'],
 [503,JSON.stringify({ok:false,timeout:true}),'service_timeout'],
 [200,JSON.stringify({...healthy,database:'yes'}),'invalid_response'],
 [302,JSON.stringify(healthy),'service'],
 [200,'not-json','invalid_response'],
 [200,'x'.repeat(2049),'oversized']
]){
 test(status+' '+reason,async t=>{
  const config=await fixture(t,res=>{
   res.writeHead(status,{'x-private':'do-not-log'})
   res.end(body)
  })
  const result=await probe(config)
  assert.equal(result.status,status)
  assert.equal(result.reason,reason)
  assert.equal(result.ok,reason==='healthy')
  assert.doesNotMatch(JSON.stringify(result),/do-not-log|not-json|xxxx/)
 })
}

test('timeout also applies to an incomplete body',async t=>{
 const config=await fixture(t,res=>res.write('{'))
 assert.equal((await probe(config,150)).reason,'timeout')
})

test('debounce, suppress duplicates, require stable recovery, then rearm',()=>{
 const update=incidentTracker()
 const sequence='ffpffffpfpppfff'.split('').map(char=>update({ok:char==='p'}))
 assert.deepEqual(sequence.flatMap((s,i)=>s.event==='sample'?[]:[[i,s.event]]),
  [[5,'alert'],[10,'recovery'],[14,'alert']])
 assert.equal(sequence[7].open,true)
 assert.equal(sequence[10].open,false)
})

for(const ok of [true,false]){
 test('one-shot CLI exit for ok='+ok,async t=>{
  const {spawn}=require('node:child_process')
  const server=http.createServer((req,res)=>{
   res.writeHead(ok?200:503)
   res.end(JSON.stringify({...healthy,ok,storage:ok}))
  })
  server.listen(0,'127.0.0.1')
  await once(server,'listening')
  t.after(()=>server.close())
  const port=server.address().port
  const child=spawn(process.execPath,[require.resolve('./monitor.cjs')],{
   windowsHide:true,env:{SystemRoot:process.env.SystemRoot,YC_ENV:'development',
    YC_API_PORT:String(port),YC_WEB_PORT:port===5173?'5174':'5173',YC_DATA_DIR:require('node:os').tmpdir()}
  })
  let output=''
  child.stdout.on('data',chunk=>output+=chunk)
  const [code]=await once(child,'close')
  assert.equal(code,ok?0:1)
  assert.equal(JSON.parse(output).ok,ok)
 })
}

test('standalone needs only a production Host and loopback port',()=>{
 assert.deepEqual(standaloneConfig({YC_MONITOR_ORIGIN:'https://site.invalid'}),{apiPort:3519,hosts:['site.invalid']})
 for(const origin of [undefined,'http://site.invalid','https://a:b@site.invalid','https://site.invalid/a','https://site.invalid/?p=1','https://site.invalid/#a','https://site.invalid\r\n']){
  assert.throws(()=>standaloneConfig({YC_MONITOR_ORIGIN:origin}))
 }
 for(const port of ['0','65536','12e2','9000\n','abc']){
  assert.throws(()=>standaloneConfig({YC_MONITOR_ORIGIN:'https://site.invalid',YC_MONITOR_API_PORT:port}))
 }
})

test('standalone CLI only probes loopback and never needs API credentials',async t=>{
 const {spawn}=require('node:child_process')
 const config=await fixture(t,res=>res.end(JSON.stringify(healthy)))
 const child=spawn(process.execPath,[require.resolve('./monitor.cjs'),'--standalone'],{
  windowsHide:true,env:{SystemRoot:process.env.SystemRoot,YC_ENV:'production',
   YC_MONITOR_ORIGIN:'https://site.invalid',YC_MONITOR_API_PORT:String(config.apiPort)}
 })
 let output=''
 child.stdout.on('data',chunk=>output+=chunk)
 const [code]=await once(child,'close')
 assert.equal(code,0)
 assert.equal(JSON.parse(output).ok,true)
})
