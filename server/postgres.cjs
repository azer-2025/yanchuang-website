// Windows local cluster. The data directory is deliberately outside the Vite root.
const {join}=require('node:path')
const {existsSync,mkdirSync,writeFileSync,readFileSync}=require('node:fs')
const {spawnSync}=require('node:child_process')
const {randomBytes}=require('node:crypto')
const {Client}=require('pg')
const {embedded,root,db:{port}}=require('./config.cjs').loadConfig()
if(!embedded)throw Error('外部数据库不由本地脚本启停')
const data=join(root,'postgres17')
const bin=join(__dirname,'node_modules/@embedded-postgres/windows-x64/native/bin')

function run(name,args,optional=false){
 const result=spawnSync(join(bin,name+'.exe'),args,{windowsHide:true,stdio:'inherit'})
 if(result.error)throw result.error
 if(result.status&&!optional)throw Error(name+' failed: '+result.status)
 return result.status
}
function secret(name){
 const file=join(root,name)
 if(!existsSync(file))writeFileSync(file,randomBytes(32).toString('hex'),{flag:'wx'})
 return readFileSync(file,'utf8').trim()
}
async function start(){
 mkdirSync(root,{recursive:true})
 const password=secret('cluster.key')
 if(!existsSync(join(data,'PG_VERSION'))){
  run('initdb',['-D',data,'-U','postgres','-E','UTF8','--locale=C','--auth=scram-sha-256','--pwfile='+join(root,'cluster.key')])
 }
 if(run('pg_ctl',['-D',data,'status'],true)){
  run('pg_ctl',['-D',data,'-l',join(root,'postgres.log'),'-o','-h 127.0.0.1 -p '+port,'-w','start'])
 }
 const db=new Client({host:'127.0.0.1',port,user:'postgres',database:'postgres',password})
 await db.connect()
 try{
  if(!(await db.query("SELECT 1 FROM pg_roles WHERE rolname='yc_app'")).rowCount){
   const key=secret('app.key')
   if(!/^[0-9a-f]{64}$/.test(key))throw Error('Invalid app key')
   await db.query("CREATE ROLE yc_app LOGIN PASSWORD '"+key+"'")
  }
  if(!(await db.query("SELECT 1 FROM pg_database WHERE datname='yanchuang'")).rowCount)
   await db.query('CREATE DATABASE yanchuang OWNER yc_app')
 }finally{await db.end()}
}
if(process.argv[2]==='stop')run('pg_ctl',['-D',data,'-m','fast','-w','stop'])
else start().catch(error=>{console.error(error);process.exitCode=1})
