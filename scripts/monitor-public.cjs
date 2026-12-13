// Standalone external check. No app .env, credentials, webhook, redirects or retries.
'use strict'
const https=require('node:https')
const {isIP}=require('node:net')

function configuredOrigin(value){
 // Operator-controlled canonical HTTPS origin only; never accept a request parameter.
 const match=typeof value==='string'&&/^https:\/\/([a-z0-9.-]{1,253})(?::443)?\/?$/i.exec(value)
 if(!match)return
 const labels=match[1].toLowerCase().split('.')
 if(labels.length<2||['local','localhost'].includes(labels.at(-1))||
  labels.some(s=>!/^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/.test(s)))return
 try{
  const url=new URL(value)
  if(!isIP(url.hostname))return url.origin
 }catch{/* Invalid origin. Never log operator input. */}
}

const home={
 path:'/',mime:'text/html',limit:512*1024,
 validate(body,headers,origin){
  // Production Nest renderer, not a reverse-proxy placeholder or unrendered Vite shell.
  if(!body.includes('<meta name="yc-origin" content="'+origin+'">')||
   !body.includes('<div id="root"><main>')||!body.includes('</html>'))return 'home-content'
 }
}
const health={
 path:'/api/health',mime:'application/json',limit:4096,
 validate(body,headers){
  if(!String(headers['cache-control']).toLowerCase().split(',').some(s=>s.trim()==='no-store')||
   Number(headers.age??0)!==0)return 'health-cache'
  let state
  try{state=JSON.parse(body)}catch{return 'health-json'}
  if(state?.ok!==true||state.database!==true||state.storage!==true)return 'health-state'
 }
}

function transportError(error){
 const code=error?.code||''
 if(/^ERR_TLS_|^ERR_SSL_|CERT|SELF_SIGNED|^UNABLE_TO_(GET|VERIFY)/.test(code))return 'tls'
 if(['ENOTFOUND','EAI_AGAIN'].includes(code))return 'dns'
 return code==='ETIMEDOUT'?'timeout':'network'
}

function check(origin,spec){
 return new Promise(resolve=>{
  let request,finished=false,status=0
  const started=Date.now()
  // Wall-clock deadline, not an inactivity timer: a trickling body cannot extend it.
  const timer=setTimeout(()=>finish('timeout'),6000)
  function finish(reason){
   if(finished)return
   finished=true
   clearTimeout(timer)
   resolve({ok:!reason,status,reason,ms:Date.now()-started})
   if(reason)request?.destroy()
  }
  try{
   request=https.get(origin+spec.path,{
    agent:false,rejectUnauthorized:true,minVersion:'TLSv1.2',maxHeaderSize:16384,
    headers:{Accept:spec.mime,'Accept-Encoding':'identity','Cache-Control':'no-cache'}
   },response=>{
    response.on('error',()=>finish('incomplete'))
    response.on('aborted',()=>finish('incomplete'))
    if(finished){response.destroy();return}
    status=response.statusCode
    if(status!==200)return finish(status>=300&&status<400?'redirect':'http')
    const headers=response.headers
    if(headers['content-type']?.split(';')[0].trim().toLowerCase()!==spec.mime)return finish('content-type')
    if(Number(headers['content-length'])>spec.limit)return finish('too-large')
    const chunks=[]
    let size=0
    response.on('data',chunk=>{
     if(finished)return
     size+=chunk.length
     if(size>spec.limit)return finish('too-large')
     chunks.push(chunk)
    })
    response.on('end',()=>{
     if(!finished)finish(response.complete?spec.validate(Buffer.concat(chunks).toString('utf8'),headers,origin):'incomplete')
    })
   })
   request.on('error',error=>finish(transportError(error)))
  }catch(error){finish(transportError(error))}
 })
}

async function probe(value){
 const origin=configuredOrigin(value)
 const time=new Date().toISOString()
 if(!origin)return {time,ok:false,reason:'config'}
 const checks=await Promise.all([check(origin,home),check(origin,health)])
 return {time,ok:checks.every(c=>c.ok),home:checks[0],health:checks[1]}
}

if(require.main===module){
 probe(process.env.YC_PUBLIC_PROBE_ORIGIN).then(result=>{
  // Flush one line before exit, even when a timed-out OS DNS lookup is still pending.
  process.stdout.write(JSON.stringify(result)+'\n',()=>process.exit(result.ok?0:result.reason==='config'?2:1))
 })
}
module.exports={probe}
