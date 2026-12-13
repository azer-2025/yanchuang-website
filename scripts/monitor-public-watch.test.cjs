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
