// Optional, one queued transition per explicit delivery tick; no site data or app .env.
'use strict'
const https=require('node:https')
const {isIP}=require('node:net')
const {createHash}=require('node:crypto')
const limit=64
const digest=s=>createHash('sha256').update(s).digest('hex')

function channel(env){
 const {YC_PUBLIC_ALERT_ENV:stage,YC_PUBLIC_ALERT_URL:value}=env
 if(stage===undefined&&value===undefined&&env.YC_PUBLIC_ALERT_TOKEN===undefined)return null
 if(!['staging','production'].includes(stage)||!value||value.length>2048||/[\s\\?#]/.test(value))throw Error()
 const url=new URL(value)
 if(url.protocol!=='https:'||url.username||url.password||url.port||!url.hostname.includes('.')||
    isIP(url.hostname)||/\.(?:local|localhost)\.?$/i.test(url.hostname))throw Error()
 return {stage,url,id:digest(stage+':'+url.href)}
}

// Reject malformed or reordered entries. Do not propagate arbitrary fields from disk.
function readQueue(data){
 if(typeof data.channel!=='string'||!/^[0-9a-f]{64}$/.test(data.channel)||!Array.isArray(data.pending)||data.pending.length>limit)throw Error()
 let previous=0,kind
 const pending=data.pending.map(({event,at})=>{
  if(!['alert','recovery'].includes(event)||event===kind||!Number.isSafeInteger(at)||at<=previous||at>data.last)throw Error()
  previous=at
  kind=event
  return {event,at}
 })
 if(kind&&(kind==='alert')!==data.open)throw Error()
 return {channel:data.channel,pending}
}

function validateToken(token){
 if(typeof token!=='string'||!/^[a-zA-Z0-9._~+/-]{16,2048}={0,2}$/.test(token))throw Error()
}

function send(endpoint,token,state){
 const {event,at}=state.pending[0]
 const id=digest([state.target,state.channel,event,at].join(':'))
 const body=JSON.stringify({service:'yanchuang',environment:endpoint.stage,event,time:new Date(at).toISOString(),id})
 return new Promise(resolve=>{
  let request
  const deadline=setTimeout(()=>{request?.destroy();resolve(false)},4000)
  function finish(ok){clearTimeout(deadline);resolve(ok)}
  try{
   request=https.request(endpoint.url,{
    method:'POST',agent:false,rejectUnauthorized:true,minVersion:'TLSv1.2',maxHeaderSize:8192,
    headers:{'Content-Type':'application/json','Content-Length':Buffer.byteLength(body),
     'Idempotency-Key':id,Authorization:'Bearer '+token}
   },response=>{
    // A redirect, an ordinary success page, or an ambiguous reply is not a receipt.
    const accepted=response.statusCode===204&&response.headers['idempotency-key']===id
    response.destroy()
    finish(accepted)
   })
   request.on('error',()=>finish(false))
   request.end(body)
  }catch{request?.destroy();finish(false)}
 })
}

module.exports={limit,channel,readQueue,validateToken,send}
