// Read-only probe. Always connect to loopback, even for a production deployment.
const http=require('node:http')
const {apiPort,hosts}=require('../server/config.cjs').loadConfig()

async function probe(){
 const start=Date.now()
 let status=0,ok=false,checks={}
 try{
  const result=await new Promise((resolve,reject)=>{
   const request=http.get({hostname:'127.0.0.1',port:apiPort,path:'/api/health',
    headers:{Host:hosts[0]},signal:AbortSignal.timeout(4500)},response=>{
    status=response.statusCode
    let body=''
    response.on('data',part=>{
     body+=part
     if(body.length>2048)request.destroy(Error('Invalid probe response'))
    })
    response.on('error',reject)
    response.on('end',()=>resolve(body))
   })
   request.on('error',reject)
  })
  const state=JSON.parse(result)
  checks={database:state.database===true,storage:state.storage===true}
  ok=status===200&&state.ok===true&&checks.database&&checks.storage
 }catch{/* Do not include internal errors, headers, or server responses in logs. */}
 console.log(JSON.stringify({time:new Date().toISOString(),ok,status,...checks,ms:Date.now()-start}))
 return ok
}

async function main(){
 const watch=process.argv.includes('--watch')
 do{
  const ok=await probe()
  if(!watch){process.exitCode=ok?0:1;return}
  await new Promise(resolve=>setTimeout(resolve,30000))
 }while(watch)
}
main()
