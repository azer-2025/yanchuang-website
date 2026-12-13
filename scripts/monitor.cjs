// Read-only probe. The Host header does not change the loopback destination.
const http=require('node:http')
const {setTimeout:sleep}=require('node:timers/promises')
const {performance}=require('node:perf_hooks')

async function probe({apiPort,hosts},timeout=4500){
 const start=performance.now()
 let status=0,ok=false,checks={},reason='connection'
 const signal=AbortSignal.timeout(timeout)
 try{
  const result=await new Promise((resolve,reject)=>{
   const request=http.get({hostname:'127.0.0.1',port:apiPort,path:'/api/health',
    headers:{Host:hosts[0]},signal,agent:false,maxHeaderSize:8192},response=>{
    status=response.statusCode
    reason='invalid_response'
    const chunks=[]
    let size=0
    response.on('data',part=>{
     size+=part.length
     if(size>2048){
      reason='oversized'
      reject(Error('oversized'))
      response.destroy()
     }else chunks.push(part)
    })
    response.on('error',reject)
    response.on('end',()=>resolve(Buffer.concat(chunks).toString('utf8')))
   })
   request.on('error',reject)
  })
  const state=JSON.parse(result)
  if(status===503&&state?.timeout===true)reason='service_timeout'
  else if(typeof state?.database==='boolean'&&typeof state.storage==='boolean'&&typeof state.ok==='boolean'){
   checks={database:state.database,storage:state.storage}
   ok=status===200&&state.ok&&checks.database&&checks.storage
   reason=ok?'healthy':(!checks.database||!checks.storage?'dependency':'service')
  }
 }catch{
  // Never include internal errors, headers, or raw responses in logs.
  if(signal.aborted)reason='timeout'
 }
 return {time:new Date().toISOString(),ok,status,...checks,reason,ms:Math.round(performance.now()-start)}
}

// A streak is local to this watcher. A single successful sample does not rearm alerts.
function incidentTracker(){
 let failures=0,successes=0,open=false
 return ({ok})=>{
  failures=ok?0:failures+1
  successes=ok?successes+1:0
  let event='sample'
  if(!open&&failures===3){
   open=true
   event='alert'
  }else if(open&&successes===2){
   open=false
   event='recovery'
  }
  return {event,open,failures,successes}
 }
}

function standaloneConfig(env=process.env){
 const port=env.YC_MONITOR_API_PORT??'3519'
 if(!/^[1-9]\d{0,4}$/.test(port)||Number(port)>65535)throw Error('invalid monitor port')
 const raw=env.YC_MONITOR_ORIGIN
 if(typeof raw!=='string'||/[\r\n\t]/.test(raw))throw Error('invalid monitor origin')
 const url=new URL(raw)
 if(url.protocol!=='https:'||!url.hostname||url.username||url.password||url.search||url.hash||url.pathname!=='/')
  throw Error('invalid monitor origin')
 // The origin is only the Host header. Never resolve or connect to its hostname.
 return {apiPort:Number(port),hosts:[url.host]}
}

async function main(){
 const config=process.argv.includes('--standalone')?standaloneConfig():require('../server/config.cjs').loadConfig()
 const watch=process.argv.includes('--watch')
 const update=incidentTracker()
 do{
  const result=await probe(config)
  if(!watch){
   console.log(JSON.stringify(result))
   process.exitCode=result.ok?0:1
   return
  }
  const state=update(result)
  console.log(JSON.stringify({...result,...state}))
  await sleep(30000)
 }while(watch)
}
if(require.main===module)main().catch(()=>{
 console.error(JSON.stringify({time:new Date().toISOString(),event:'monitor_error',ok:false}))
 process.exitCode=1
})
module.exports={probe,incidentTracker,standaloneConfig}
