// Node 22. Shared by the local launcher, Vite proxy and compiled Nest service.
const {readFileSync,existsSync}=require('node:fs')
const {join,resolve,isAbsolute,basename,dirname,relative,sep}=require('node:path')
const {parseEnv}=require('node:util')
const {isIP,SocketAddress}=require('node:net')
const serverDir=basename(dirname(__dirname))==='dist'?resolve(__dirname,'../..'):__dirname

// A single address, never a CIDR, hop count, zone ID, list or wildcard bind address.
// One canonical spelling for sessions, audit records and rate-limit buckets.
function canonicalIp(raw){
 if(typeof raw!=='string'||raw.includes('%'))return
 const family=isIP(raw)
 if(!family)return
 let ip=family===4?raw:new SocketAddress({family:'ipv6',address:raw}).address
 if(ip.startsWith('::ffff:')&&isIP(ip.slice(7))===4)ip=ip.slice(7)
 if(ip!=='::'&&ip!=='0.0.0.0')return ip
}

function inside(parent,path){
 const rel=relative(parent,path)
 return !isAbsolute(rel)&&rel!=='..'&&!rel.startsWith('..'+sep)
}

function loadConfig(mode=process.env.YC_ENV||process.env.NODE_ENV||'development', overrides=process.env){
 if(!['development','production'].includes(mode))throw Error('YC_ENV 必须为 development 或 production')
 const production=mode==='production'
 const file=join(serverDir,'.env.'+mode)
 const env={...(overrides===process.env&&existsSync(file)?parseEnv(readFileSync(file,'utf8')):{}),...overrides}
 function required(key,fallback){
  const value=env[key]??fallback
  if(!value?.trim())throw Error('缺少配置 '+key)
  return value
 }
 function port(key,fallback){
  const raw=env[key]??String(fallback)
  if(!/^[1-9]\d{0,4}$/.test(raw)||Number(raw)>65535)throw Error('端口无效 '+key)
  return Number(raw)
 }
 const webPort=port('YC_WEB_PORT',5173)
 const apiPort=port('YC_API_PORT',3519)
 // Leave room for at least one 200 MiB media upload plus working space.
 const freeMiB=env.YC_HEALTH_MIN_FREE_MIB??'512'
 if(!/^[1-9]\d{0,6}$/.test(freeMiB)||Number(freeMiB)<256||Number(freeMiB)>1048576)
  throw Error('YC_HEALTH_MIN_FREE_MIB must be an integer between 256 and 1048576')
 const apiHost=required('YC_API_HOST','127.0.0.1')
 if(!production&&(apiHost!=='127.0.0.1'||webPort===apiPort))throw Error('开发模式仅支持回环地址，前后端端口不能重复')
 const localHosts=['127.0.0.1','localhost']
 const origins=localHosts.map(h=>'http://'+h+':'+webPort)
 const hosts=localHosts.flatMap(h=>[h+':'+webPort,h+':'+apiPort])
 if(production){
  const url=new URL(required('YC_ORIGIN'))
  if(url.protocol!=='https:'||url.username||url.password||url.search||url.hash||url.pathname!=='/')
   throw Error('YC_ORIGIN 必须为 HTTPS 站点根地址')
  origins.splice(0,origins.length,url.origin)
  hosts.splice(0,hosts.length,url.host)
 }
 if(!production&&env.YC_ORIGIN)throw Error('开发模式不能加载生产站点配置')
 const localRoot=overrides.LOCALAPPDATA&&join(overrides.LOCALAPPDATA,'YanchuangStudio')
 const root=required('YC_DATA_DIR',production?undefined:localRoot)
 const uploads=required('YC_UPLOAD_DIR',join(root,'uploads'))
 for(const path of [root,uploads]){
  if(!isAbsolute(path)||inside(dirname(serverDir),path))throw Error('数据与上传目录必须使用项目外的绝对路径')
 }
 if(production&&localRoot&&[root,uploads].some(path=>inside(localRoot,path)))
  throw Error('生产环境不能复用本地数据目录')
 const dbMode=required('YC_DB_MODE',production?'external':'embedded')
 const embedded=dbMode==='embedded'
 if((production&&embedded)||(!embedded&&dbMode!=='external'))
  throw Error('YC_DB_MODE 无效，生产环境仅支持 external')
 if(embedded&&['YC_DB_HOST','YC_DB_USER','YC_DB_NAME','YC_DB_PASSWORD'].some(k=>env[k]))
  throw Error('自定义数据库连接请设置 YC_DB_MODE=external')
 const db={
  port:port('YC_DB_PORT',embedded?55439:5432),
  host:required('YC_DB_HOST',embedded?'127.0.0.1':undefined),
  user:required('YC_DB_USER',embedded?'yc_app':undefined),
  database:required('YC_DB_NAME',embedded?'yanchuang':undefined),
  password:embedded?undefined:required('YC_DB_PASSWORD'),
  ssl:env.YC_DB_SSL==='true'?{rejectUnauthorized:true}:false
 }
 if(production&&['127.0.0.1','localhost','::1'].includes(db.host)&&db.port===55439&&db.database==='yanchuang')
  throw Error('生产环境不能连接默认本地开发库')
 if(!['true','false'].includes(env.YC_DB_SSL??'false')||(embedded&&db.ssl))throw Error('YC_DB_SSL 无效')
 if((env.YC_STORAGE??'local')!=='local')throw Error('当前只支持 YC_STORAGE=local')
 const proxy=production?canonicalIp(required('YC_TRUSTED_PROXY')):undefined
 if(production&&!proxy)throw Error('YC_TRUSTED_PROXY 必须为直接连接后端的 HTTPS 代理的单一固定 IP')
 return {inquiries:env.YC_INQUIRIES==='true',ffmpeg:env.YC_FFMPEG||'ffmpeg',proxy,production,webPort,apiHost,apiPort,origins,hosts,root,uploads,db,embedded,
  healthMinFreeMiB:Number(freeMiB),initialPassword:production?env.YC_INITIAL_ADMIN_PASSWORD:undefined}
}
module.exports={loadConfig,canonicalIp}
