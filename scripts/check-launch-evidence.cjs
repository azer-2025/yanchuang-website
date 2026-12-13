// Offline release gate. Never connects to PostgreSQL, uploads evidence or prints content.
const fs=require('node:fs')
const path=require('node:path')
const {createHash}=require('node:crypto')
const {snapshot,check,initial}=require('../server/dist/server/content')
const root=fs.realpathSync(path.resolve(__dirname,'..'))
const day=86400000
const digest=bytes=>createHash('sha256').update(bytes).digest('hex')
const sample=/待补充核实|示例历程|本示例用于理解项目|虚构演示案例|需求验证阶段的公司介绍示例|正式上线前需核实|可替换示例文案|尚未定稿/
const upload=m=>m?.src==='/api/files/'+m?.id&&/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i.test(m.id)

function contentProblems(raw){
 let data
 try{
  data=snapshot.parse(JSON.parse(raw.toString('utf8')))
  check(data)
 }catch{return ['content.json: invalid full admin export']}
 const problems=[]
 if(!data.company.intro.trim()||!data.company.contact.trim()||
    data.company.timeline.trim()===initial().company.timeline.trim()||
    sample.test(JSON.stringify([data.company,data.home,data.contact,data.zones,data.categories])))
  problems.push('company, timeline or site copy: missing or sample')
 const {wechat,qr}=data.contact
 if((wechat.trim()&&!/^[A-Za-z][A-Za-z0-9_-]{5,19}$/.test(wechat.trim()))||
   (qr&&!upload(qr))||(!wechat.trim()&&!qr))
  problems.push('contact: configure a valid WeChat ID or uploaded QR')
 const live=data.cases.filter(c=>c.status==='published')
 if(!live.length)problems.push('no published projects')
 const blocked=live.filter(c=>c.story?.demo!==false||!c.major.trim()||!c.summary.trim()||
   !c.category||!c.zone||c.zone==='pending'||sample.test(JSON.stringify(c))||
   (c.cover&&!upload(c.cover))||c.blocks.some(b=>
    (b.type==='image'||b.type==='video'||b.media)&&!upload(b.media)))
 if(blocked.length)problems.push('sample or incomplete published projects: '+blocked.length)
 return problems
}

function builtFiles(base=root){
 const result=[]
 let draft=false
 function visit(name){
  const file=path.join(base,name)
  const stat=fs.lstatSync(file)
  if(stat.isDirectory()){
   for(const entry of fs.readdirSync(file).sort())visit(name+'/'+entry)
  }else if(stat.isFile()){
   const raw=fs.readFileSync(file)
   if(name.startsWith('dist/')&&/\.(js|html)$/.test(name)&&sample.test(raw.toString('utf8')))draft=true
   result.push([name,digest(raw)])
  }else throw Error('Unexpected build entry')
 }
 visit('dist')
 visit('server/dist')
 for(const name of ['dist/index.html','server/dist/server/main.js'])
  if(!result.some(([key])=>key===name))throw Error('Missing output')
 return {buildSha256:digest(JSON.stringify(result)),draft}
}

function privateFile(file,limit){
 if(!path.isAbsolute(file))throw Error('Expected a private absolute path')
 const absolute=fs.realpathSync(file)
 const relative=path.relative(root,absolute)
 const stat=fs.lstatSync(file)
 if((!path.isAbsolute(relative)&&relative!=='..'&&!relative.startsWith('..'+path.sep))||
   !stat.isFile()||stat.size>limit)throw Error('Expected a private regular file')
 return fs.readFileSync(file)
}

function evidenceProblems(record,hashes,now=Date.now()){
 const problems=[]
 const ref=value=>typeof value==='string'&&/^[A-Za-z0-9][A-Za-z0-9._/-]{2,95}$/.test(value)&&
  !/^(?:todo|pending|tbd|example|sample|none|null)$/i.test(value)
 const recent=value=>{
  if(typeof value!=='string')return false
  const time=Date.parse(value)
  return Number.isFinite(time)&&new Date(time).toISOString()===value&&time<=now&&now-time<=30*day
 }
 if(record?.version!==1||record?.contentSha256!==hashes.contentSha256||record?.buildSha256!==hashes.buildSha256)
  problems.push('candidate changed or evidence version mismatch')
 for(const key of ['reviewerRef','companyRef','contactRef','projectPublicationRef','privacyAndFilingRef','uploadAndInlineRightsRef'])
  if(!ref(record?.[key]))problems.push('missing review: '+key)
 if(!recent(record?.reviewedAt))problems.push('content review missing, expired or in future')
 const drill=record?.recovery
 if(!recent(drill?.restoredAt)||!ref(drill?.offsiteBackupRef)||!ref(drill?.databaseRestoreRef)||
  !ref(drill?.uploadsRestoreRef)||!ref(drill?.switchbackRef))problems.push('recent offsite recovery evidence incomplete')
 for(const [measurement,target] of [['elapsedSeconds','rtoSeconds'],['dataLossSeconds','rpoSeconds']]){
  const measured=drill?.[measurement],goal=drill?.[target]
  const minimum=measurement==='elapsedSeconds'?1:0
  if(!Number.isSafeInteger(measured)||!Number.isSafeInteger(goal)||measured<minimum||measured>goal)
   problems.push('missing or exceeded recovery target: '+target)
 }
 return problems
}

function main(){
 const args=process.argv.slice(2)
 if(args.length>1||args.length===1&&args[0]!=='--fingerprints')throw Error('Unexpected arguments')
 const evidence=process.env.YC_LAUNCH_EVIDENCE
 if(!evidence||!path.isAbsolute(evidence)){
  console.error('BLOCKED: set YC_LAUNCH_EVIDENCE to a private absolute path. See P0-12-14-readiness.md.')
  process.exitCode=1
  return
 }
 const raw=privateFile(path.join(path.dirname(evidence),'content.json'),12*1024*1024)
 const {buildSha256,draft}=builtFiles()
 const hashes={contentSha256:digest(raw),buildSha256}
 const problems=contentProblems(raw)
 if(draft)problems.push('placeholder text in compiled public bundle')
 if(args[0]==='--fingerprints'){
  console.log(JSON.stringify(hashes))
  console.log('Candidate fingerprints only. No sign-off checked.')
 }else{
  const record=JSON.parse(privateFile(evidence,65536).toString('utf8'))
  problems.push(...evidenceProblems(record,hashes))
 }
 if(problems.length){
  console.error('BLOCKED: '+problems.join('; '))
  process.exitCode=1
 }else if(!args.length)console.log('PASS: candidate fingerprints and review references match. Operator must verify the evidence and deployed content.')
}
if(require.main===module){
 try{main()}catch{
  console.error('BLOCKED: missing/invalid private evidence, content.json or build outputs. See P0-12-14-readiness.md.')
  process.exitCode=1
 }
}
module.exports={builtFiles,privateFile,contentProblems,evidenceProblems}
