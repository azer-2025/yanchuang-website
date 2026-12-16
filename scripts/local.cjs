const {spawn,spawnSync}=require('node:child_process')
const {existsSync}=require('node:fs')
const {join}=require('node:path')
process.chdir(join(__dirname,'..'))
if(process.env.YC_ENV==='production'||process.env.NODE_ENV==='production')
 throw Error('生产环境请使用 pnpm start:prod')
process.env.YC_ENV='development'
process.env.YC_STARTER='1'
process.env.NODE_ENV='development'
const {apiPort,webPort,embedded}=require('../server/config.cjs').loadConfig()
function run(...args){
 const result=spawnSync(process.execPath,args,{stdio:'inherit',windowsHide:true})
 if(result.status!==0)throw result.error||new Error(args[0]+' 启动失败')
}
const probe=async url=>{
 try{
  const response=await fetch(url,{signal:AbortSignal.timeout(1500)})
  return !!(await response.json()).data?.cases
 }catch{return false}
}
const wait=ms=>new Promise(resolve=>setTimeout(resolve,ms))
let api,web
function stop(){
 if(web&&!web.killed)web.kill()
 if(api&&!api.killed)api.kill()
}
async function main(){
 const service='http://127.0.0.1:'+apiPort+'/api/content'
 if(!await probe(service)){
  if(!existsSync('server/node_modules/typescript/bin/tsc'))throw Error('请运行 npm.cmd ci --prefix server')
  if(embedded)run('server/postgres.cjs')
  run('server/node_modules/typescript/bin/tsc','-p','server')
  api=spawn(process.execPath,['server/dist/server/main.js'],{stdio:'inherit',windowsHide:true})
  api.once('exit',()=>{if(web)web.kill()})
  for(let i=0;i<40&&api.exitCode===null&&!await probe(service);i++)await wait(250)
  if(!await probe(service))throw Error('本地后端没有就绪，请检查上面的错误信息')
 }
 console.log('官网 http://localhost:'+webPort+'/    管理中心 http://localhost:'+webPort+'/admin')
 if(await probe('http://127.0.0.1:'+webPort+'/api/content'))return
 web=spawn(process.execPath,['node_modules/vite/bin/vite.js'],{stdio:'inherit',windowsHide:true})
 web.once('exit',code=>{process.exitCode=code||0;stop()})
}
process.once('SIGINT',stop)
process.once('SIGTERM',stop)
main().catch(e=>{stop();console.error(e);process.exitCode=1})
