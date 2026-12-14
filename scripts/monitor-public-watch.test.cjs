'use strict'
const {test}=require('node:test')
const assert=require('node:assert/strict')
const {spawnSync}=require('node:child_process')
const fs=require('node:fs')
const path=require('node:path')
const os=require('node:os')
const https=require('node:https')
const {Readable}=require('node:stream')
const {EventEmitter}=require('node:events')
const {run}=require('./monitor-public-watch.cjs')

const origin='https://stage.example.invalid'
const failed={event:'monitor_failed',route:'monitor'}
function setup(t){
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'yc-public-watch-'))
 const file=path.join(dir,'public-watch.json')
 const env={YC_PUBLIC_WATCH_DIR:dir,YC_PUBLIC_PROBE_ORIGIN:origin}
 t.after(()=>{
  for(const f of [file,file+'.next'])if(fs.existsSync(f))fs.unlinkSync(f)
  fs.rmdirSync(dir)
 })
 // Exercise the actual public probe without DNS or a listener.
 let down=false,now=1000000
 const calls=t.mock.method(https,'get',(url,options,receive)=>{
  const home=url===origin+'/'
  const body=home?'<html><meta name="yc-origin" content="'+origin+'"><div id="root"><main></main></div></html>':
   down?'hidden-data':'{"ok":true,"database":true,"storage":true}'
  const response=Object.assign(Readable.from([Buffer.from(body)]),{
   statusCode:!home&&down?503:200,complete:true,
   headers:{'content-type':home?'text/html':'application/json','cache-control':'no-store'}
  })
  queueMicrotask(()=>receive(response))
  return Object.assign(new EventEmitter(),{destroy(){}})
 })
 const tick=(mode,ok=true,advance=30000,extra={})=>{
  now+=advance
  down=!ok
  return run(mode,{...env,...extra},()=>now)
 }
 return {file,env,tick,calls}
}

test('scheduler CLI: dry run is marked; invalid inputs are a redacted job failure',t=>{
 const {env,file}=setup(t)
 for(const args of [['--dry-run'],[],['--start'],['--sample','extra'],['--unknown']]){
  const child=spawnSync(process.execPath,[require.resolve('./monitor-public-watch.cjs'),...args],{
   env:{SystemRoot:process.env.SystemRoot,...env,YC_PUBLIC_PROBE_ORIGIN:origin+'?token=hidden-data'},
   windowsHide:true,encoding:'utf8',timeout:5000
  })
  assert.doesNotMatch(child.stdout+child.stderr,/hidden-data/)
  const result=JSON.parse(child.stdout)
  if(args[0]==='--dry-run'){
   assert.equal(child.status,0)
   assert.equal(result.dryRun,true)
   assert.deepEqual(result.signals.map(x=>x.event),['sample','sample','alert','sample','sample','recovery','monitor_failed','monitor_silent'])
  }else{
   assert.equal(child.status,2)
   assert.deepEqual(result,failed)
  }
  assert.ok(!fs.existsSync(file))
 }
})

test('separate invocations: single alert after three outages; two consecutive passes to recover',async t=>{
 const {file,tick}=setup(t)
 const events=[]
 for(const ok of [false,false,true,false,false,false,false,true,false,true,true,true]){
  const result=await tick(events.length?'--sample':'--start',ok)
  events.push(result.event)
  assert.equal(result.route,result.event==='sample'?'none':'site')
  assert.equal(result.health.status,ok?200:503)
  assert.equal(JSON.parse(fs.readFileSync(file,'utf8')).open,result.open)
  assert.doesNotMatch(JSON.stringify(result)+fs.readFileSync(file,'utf8'),/hidden-data|stage\.example/)
 }
 assert.deepEqual(events,['sample','sample','sample','sample','sample','alert','sample','sample','sample','sample','recovery','sample'])
})

test('stale heartbeat and gaps never fabricate site recovery or carry over a partial streak',async t=>{
 const {calls,file,tick}=setup(t)
 await tick('--start',false)
 await tick('--sample',false)
 assert.equal((await tick('--sample',false,60000)).event,'sample')
 await tick('--sample',false)
 assert.equal((await tick('--sample',false)).event,'alert')
 await tick('--sample')
 const before=fs.readFileSync(file,'utf8')
 assert.deepEqual(await tick('--heartbeat',true,120000),{event:'heartbeat',route:'none'})
 assert.deepEqual(await tick('--heartbeat',true,1),{event:'monitor_silent',route:'monitor'})
 assert.equal(fs.readFileSync(file,'utf8'),before)
 assert.equal(calls.mock.callCount(),12)
 assert.equal((await tick('--sample')).open,true)
 assert.equal((await tick('--sample')).event,'recovery')
})

test('overlap, accidental reset, duplicate tick and wrong target cannot overwrite an incident',async t=>{
 const {file,tick,calls}=setup(t)
 assert.deepEqual(await tick('--sample'),failed)
 await tick('--start',false)
 await tick('--sample',false)
 await tick('--sample',false)
 const before=fs.readFileSync(file,'utf8')
 assert.deepEqual(await tick('--sample',true,1000),failed)
 assert.deepEqual(await tick('--start'),failed)
 assert.deepEqual(await tick('--sample',true,30000,{YC_PUBLIC_PROBE_ORIGIN:'https://other.example.invalid'}),failed)
 fs.writeFileSync(file+'.next','reserved')
 assert.deepEqual(await tick('--sample'),failed)
 assert.equal(fs.readFileSync(file+'.next','utf8'),'reserved')
 assert.equal(fs.readFileSync(file,'utf8'),before)
 assert.equal(calls.mock.callCount(),6)
})

test('malformed, oversized, future and missing state fail closed without any HTTPS',async t=>{
 const {file,tick,calls}=setup(t)
 assert.deepEqual(await tick('--heartbeat'),failed)
 await tick('--start')
 const valid=JSON.parse(fs.readFileSync(file,'utf8'))
 for(const body of ['{hidden-data','0'.repeat(1025),...[
  {version:2},{open:'false'},{count:3},{count:-1},{last:999999999}
 ].map(change=>JSON.stringify({...valid,...change}))]){
  fs.writeFileSync(file,body)
  for(const mode of ['--sample','--heartbeat'])assert.deepEqual(await tick(mode),failed)
  assert.equal(fs.readFileSync(file,'utf8'),body)
 }
 assert.equal(calls.mock.callCount(),2)
})

test('a state commit failure cannot publish a phantom alert or leak its error',async t=>{
 const {file,tick}=setup(t)
 await tick('--start',false)
 await tick('--sample',false)
 const before=fs.readFileSync(file,'utf8')
 const rename=t.mock.method(fs,'renameSync',()=>{throw Error('hidden-data')})
 assert.deepEqual(await tick('--sample',false),failed)
 rename.mock.restore()
 assert.equal(fs.readFileSync(file,'utf8'),before)
 assert.equal(fs.existsSync(file+'.next'),false)
 assert.equal((await tick('--sample',false)).event,'sample')
})

const stage={YC_PUBLIC_ALERT_URL:'https://relay.example.invalid/incident',YC_PUBLIC_ALERT_ENV:'staging'}
const credentials={...stage,YC_PUBLIC_ALERT_TOKEN:'synthetic-'.repeat(3)}
async function openIncident(tick){
 for(const mode of ['--start','--sample','--sample'])await tick(mode,false,30000,stage)
}

test('delivery is explicit, tied to the same destination and cannot drop or leak events',async t=>{
 const {tick,file}=setup(t)
 const post=t.mock.method(https,'request',()=>{throw Error('unexpected request')})
 await tick('--start',false)
 assert.deepEqual(await tick('--deliver',true,0,credentials),failed)
 await tick('--sample',false,30000,stage) // Upgrade a closed legacy state.
 await tick('--sample',false,30000,stage)
 const before=fs.readFileSync(file,'utf8')
 assert.equal(JSON.parse(before).pending.length,1)
 for(const env of [{},stage,{...credentials,YC_PUBLIC_ALERT_ENV:'production'},
   {...credentials,YC_PUBLIC_ALERT_URL:'https://other.example.invalid'},
   {...credentials,YC_PUBLIC_ALERT_URL:'http://relay.example.invalid'},
   {...credentials,YC_PUBLIC_ALERT_URL:stage.YC_PUBLIC_ALERT_URL+'?hidden-data'}]){
  assert.deepEqual(await tick('--deliver',true,0,env),failed)
 }
 assert.deepEqual(await tick('--sample',true),failed)
 assert.equal(fs.readFileSync(file,'utf8'),before)
 assert.doesNotMatch(before,/relay\.|stage\.|synthetic-|hidden-data/)
 assert.equal((await tick('--dry-run',true,0,credentials)).dryRun,true)
 assert.equal(post.mock.callCount(),0)
})

test('heartbeat detects an absent delivery worker without exposing credentials or faking site status',async t=>{
 const {tick,file,calls}=setup(t)
 await openIncident(tick)
 for(let i=0;i<5;i++)await tick('--sample',false,30000,stage)
 const before=fs.readFileSync(file,'utf8')
 assert.deepEqual(await tick('--heartbeat',true,0),{event:'delivery_stalled',route:'monitor',pending:1})
 assert.deepEqual(await tick('--heartbeat',true,120001),{event:'monitor_silent',route:'monitor'})
 assert.equal(calls.mock.callCount(),16)
 assert.equal(fs.readFileSync(file,'utf8'),before)
})

test('queue never silently drops a change on saturation or corruption',async t=>{
 const {tick,file}=setup(t)
 await openIncident(tick)
 const sample=ok=>tick('--sample',ok,30000,stage)
 for(let i=1;i<64;i++){
  const ok=i%2===1
  for(let j=0;j<(ok?2:3);j++)await sample(ok)
 }
 const before=fs.readFileSync(file,'utf8')
 const data=JSON.parse(before)
 assert.equal(data.pending.length,64)
 assert.deepEqual(await sample(false),{...failed,reason:'queue_full'})
 assert.equal(fs.readFileSync(file,'utf8'),before)
 data.pending.reverse()
 fs.writeFileSync(file,JSON.stringify(data))
 assert.deepEqual(await tick('--deliver',true,0,credentials),failed)
 assert.deepEqual(await sample(true),failed)
})

test('site transitions are persisted FIFO; TLS receiver must accept each stable key, even after a lost acknowledgment',async t=>{
 const {tick,file,env,calls}=setup(t)
 const folder=env.YC_PUBLIC_WATCH_DIR
 const cfg=path.join(folder,'test.cnf'),key=path.join(folder,'test.key'),cert=path.join(folder,'test.crt')
 const host='relay.example.invalid'
 fs.writeFileSync(cfg,'[req]\nprompt=no\ndistinguished_name=dn\nx509_extensions=ext\n[dn]\nCN='+host+
  '\n[ext]\nsubjectAltName=DNS:'+host+'\nextendedKeyUsage=serverAuth\n')
 const gen=spawnSync('openssl',['req','-x509','-newkey','rsa:2048','-nodes','-days','1','-sha256',
  '-config',cfg,'-keyout',key,'-out',cert],{windowsHide:true,timeout:30000,stdio:'pipe'})
 let tls
 try{
  assert.equal(gen.status,0,'OpenSSL is required for the local TLS receiver')
  tls={key:fs.readFileSync(key),cert:fs.readFileSync(cert)}
 }finally{
  for(const f of [cfg,key,cert])if(fs.existsSync(f))fs.unlinkSync(f)
 }
 let reply='error'
 const receipts=[],accepted=new Set()
 const server=https.createServer(tls,async(req,res)=>{
  let body=''
  for await(const chunk of req)body+=chunk
  const message=JSON.parse(body)
  assert.equal(req.method,'POST')
  assert.equal(req.url,'/incident')
  assert.equal(req.headers.authorization,'Bearer '+credentials.YC_PUBLIC_ALERT_TOKEN)
  assert.equal(req.headers['idempotency-key'],message.id)
  assert.deepEqual(Object.keys(message).sort(),['environment','event','id','service','time'])
  assert.equal(message.environment,'staging')
  assert.equal(message.service,'yanchuang')
  assert.doesNotMatch(body,/stage\.|relay\.|synthetic-|hidden-data/)
  assert.match(message.id,/^[0-9a-f]{64}$/)
  receipts.push(message)
  if(reply==='error')return res.writeHead(503).end('hidden-data')
  if(reply==='redirect')return res.writeHead(302,{Location:'/ignored'}).end()
  if(reply==='wrong')return res.writeHead(204,{'Idempotency-Key':'unrelated'}).end()
  if(reply==='timeout')return
  accepted.add(message.id)
  if(reply==='lost')return res.destroy()
  res.writeHead(204,{'Idempotency-Key':message.id}).end()
 })
 await new Promise((resolve,reject)=>server.once('error',reject).listen(0,'127.0.0.1',resolve))
 t.after(()=>server.close())
 const request=https.request
 // Override the test connection target and CA only; certificate and host checks stay enabled.
 t.mock.method(https,'request',(url,options,callback)=>{
  assert.equal(url.href,stage.YC_PUBLIC_ALERT_URL)
  assert.equal(options.rejectUnauthorized,true)
  assert.equal(options.minVersion,'TLSv1.2')
  return request({...options,hostname:'127.0.0.1',port:server.address().port,
   path:url.pathname,ca:tls.cert,servername:host},callback)
 })
 const deliver=()=>tick('--deliver',true,0,credentials)
 await openIncident(tick)
 await tick('--sample',true,30000,stage)
 await tick('--sample',true,30000,stage)
 const initial=fs.readFileSync(file,'utf8')
 assert.equal(receipts.length,0)
 for(reply of ['error','redirect','wrong','timeout','lost']){
  assert.deepEqual(await deliver(),{...failed,reason:'delivery',pending:2})
  assert.equal(fs.readFileSync(file,'utf8'),initial)
 }
 reply='ok'
 const rename=t.mock.method(fs,'renameSync',()=>{throw Error('hidden-data')})
 assert.deepEqual(await deliver(),failed)
 rename.mock.restore()
 assert.equal(fs.readFileSync(file,'utf8'),initial)
 assert.deepEqual(await deliver(),{event:'delivery_accepted',route:'none',siteEvent:'alert',pending:1})
 assert.deepEqual(await deliver(),{event:'delivery_accepted',route:'none',siteEvent:'recovery',pending:0})
 assert.deepEqual(await deliver(),{event:'delivery_idle',route:'none'})
 assert.equal(calls.mock.callCount(),10)
 assert.equal(receipts.length,8)
 assert.equal(accepted.size,2)
 for(const message of receipts.slice(0,-1))assert.deepEqual(message,receipts[0])
 assert.equal(receipts[0].event,'alert')
 assert.equal(receipts.at(-1).event,'recovery')
 assert.equal((await tick('--heartbeat',true,120001)).event,'monitor_silent')
})
