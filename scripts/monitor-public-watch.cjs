// One tick per scheduler invocation; routes are labels, never destinations.
'use strict'
const fs=require('node:fs')
const path=require('node:path')
const {createHash}=require('node:crypto')
const {probe}=require('./monitor-public.cjs')

const failed={event:'monitor_failed',route:'monitor'}
const quiet={event:'monitor_silent',route:'monitor'}

function heartbeat(last,now){
 return now-last>120000?quiet:{event:'heartbeat',route:'none'}
}

// count tracks only the streak that can change the current incident state.
// Missing a scheduled tick breaks the streak, never the incident.
function transition(state,ok,now){
 let {open,count,last}=state
 if(now-last>45000)count=0
 count=ok===open?count+1:0
 let event='sample'
 if(count===(open?2:3)){
  open=!open
  count=0
  event=open?'alert':'recovery'
 }
 return {state:{...state,last:now,open,count},signal:{event,open,route:event==='sample'?'none':'site'}}
}

function dryRun(){
 let state={open:false,count:0,last:0}
 const signals=[false,false,false,false,true,true].map(ok=>{
  const step=transition(state,ok,state.last+30000)
  state=step.state
  return step.signal
 })
 return {dryRun:true,signals:[...signals,failed,heartbeat(state.last,state.last+121000)]}
}

function readState(file,target,now){
 const stat=fs.lstatSync(file)
 if(!stat.isFile()||stat.size>1024)throw Error()
 const data=JSON.parse(fs.readFileSync(file,'utf8'))
 const {open,count,last}=data
 if(data.version!==1||data.target!==target||typeof open!=='boolean'||
  !Number.isInteger(count)||count<0||count>(open?1:2)||
  !Number.isSafeInteger(last)||last<=0||last>now)throw Error()
 return {version:1,target,open,count,last}
}

async function run(mode,env=process.env,clock=Date.now){
 if(mode==='--dry-run')return dryRun()
 const {YC_PUBLIC_WATCH_DIR:dir,YC_PUBLIC_PROBE_ORIGIN:origin}=env
 if(!['--start','--sample','--heartbeat'].includes(mode)||!origin||!dir||!path.isAbsolute(dir))return failed
 try{
  const folder=fs.lstatSync(dir)
  if(!folder.isDirectory())return failed
  const file=path.join(dir,'public-watch.json')
  const target=createHash('sha256').update(origin).digest('hex')
  const now=clock()
  if(mode==='--heartbeat')return heartbeat(readState(file,target,now).last,now)

  // Reserve the next file exclusively. A killed writer leaves evidence for the operator.
  const next=file+'.next'
  fs.writeFileSync(next,'',{flag:'wx',mode:0o600})
  let committed=false
  try{
   let state={version:1,target,open:false,count:0,last:0}
   if(mode==='--start'){
    if(fs.existsSync(file))return failed
   }else{
    state=readState(file,target,now)
    if(now-state.last<20000)return failed
   }
   const result=await probe(origin)
   if(result.reason||typeof result.home?.ok!=='boolean'||typeof result.health?.ok!=='boolean'||
     result.ok!==(result.home.ok&&result.health.ok))return failed
   const step=transition(state,result.ok,now)
   fs.writeFileSync(next,JSON.stringify(step.state),{flag:'r+',flush:true})
   fs.renameSync(next,file)
   committed=true
   return {...step.signal,time:result.time,ok:result.ok,home:result.home,health:result.health}
  }finally{
   if(!committed)fs.unlinkSync(next)
  }
 }catch{return failed}
}

if(require.main===module){
 run(process.argv.length===3?process.argv[2]:undefined).then(result=>{
  process.stdout.write(JSON.stringify(result)+'\n',()=>process.exit(result.route==='monitor'?2:0))
 })
}
module.exports={run}
