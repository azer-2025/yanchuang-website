// Offline release gate. Never connects to PostgreSQL, uploads evidence or prints content.
const fs=require('node:fs')
const path=require('node:path')
const {createHash}=require('node:crypto')
const {isDeepStrictEqual}=require('node:util')
const {reviewFingerprint}=require('./release-plan.mjs')
const {snapshot,check,initial}=require('../server/dist/server/content')
const evidenceVersion=2
const root=fs.realpathSync(path.resolve(__dirname,'..'))
const day=86400000
// Full, formatted offline exports can exceed the API request limit (10k profile: ~18 MiB).
const exportLimitMiB=32
const exportLimit=exportLimitMiB*1024*1024
class ExportTooLarge extends Error {}
const exportWindow=15*60*1000
const digest=bytes=>createHash('sha256').update(bytes).digest('hex')
const sample=/待补充核实|示例历程|本示例用于理解项目|虚构演示案例|需求验证阶段的公司介绍示例|正式上线前需核实|可替换示例文案|尚未定稿/
const upload=m=>m?.src==='/api/files/'+m?.id&&/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i.test(m.id)

function fullExport(raw){
 const input=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(raw))
 const data=snapshot.parse(input)
 check(data)
 // Reject extra fields or coercion instead of silently comparing only a subset.
 if(!isDeepStrictEqual(input,data))throw Error('Not a full, unmodified admin export')
 return data
}

function contentProblems(raw){
 let data
 try{data=fullExport(raw)}catch{return ['content.json: invalid full admin export']}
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
 let draft=false
 const buildSha256=reviewFingerprint(base,(name,raw)=>{
  if(name.startsWith('dist/')&&/\.(js|html)$/.test(name)&&sample.test(raw.toString('utf8')))draft=true
 })
 return {buildSha256,draft}
}

function privateFile(file,limit){
 if(!path.isAbsolute(file))throw Error('Expected a private absolute path')
 const absolute=fs.realpathSync(file)
 const relative=path.relative(root,absolute)
 const stat=fs.lstatSync(file)
 if((!path.isAbsolute(relative)&&relative!=='..'&&!relative.startsWith('..'+path.sep))||
   !stat.isFile())throw Error('Expected a private regular file')
 if(stat.size>limit){
  if(limit===exportLimit)throw new ExportTooLarge('export exceeds '+exportLimitMiB+' MiB')
  throw Error('Private file too large')
 }
 return fs.readFileSync(file)
}

// JSONB/browser key order and indentation can differ. Preserve every value, including
// drafts, optional fields, media references and order within every array.
function normalizedDigest(raw){
 return digest(JSON.stringify(fullExport(raw),(_,value)=>{
  if(!value||typeof value!=='object'||Array.isArray(value))return value
  return Object.fromEntries(Object.keys(value).sort().map(key=>[key,value[key]]))
 }))
}

function targetProblems(candidate,raw,target,reviewedAt){
 try{
  const copy=privateFile(target,exportLimit)
  const source=fs.lstatSync(candidate,{bigint:true})
  const stat=fs.lstatSync(target,{bigint:true})
  if(source.dev===stat.dev&&source.ino===stat.ino)
   return ['target must be a separate export, not the approved file']
  // A guard against a mistaken old download, not a proof of origin or freshness.
  const modified=Number(stat.mtimeMs),age=Date.now()-modified
  if(modified<Date.parse(reviewedAt)||age<0||age>exportWindow)
   return ['re-export target content after approval and within the last 15 minutes']
  if(normalizedDigest(copy)!==normalizedDigest(raw))
   return ['target content differs from the approved export']
  return []
 }catch(err){return [err instanceof ExportTooLarge?'target '+err.message:'target export missing, unsafe or invalid']}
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
 if(record?.version!==evidenceVersion||record?.contentSha256!==hashes.contentSha256||record?.buildSha256!==hashes.buildSha256)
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
 const expected=args[0]?.match(/^--expect-manifest=([0-9a-f]{64})$/)?.[1]
 const target=args[1]?.startsWith('--target-export=')?args[1].slice('--target-export='.length):null
 if(args.length>2||args.length===2&&(!expected||!target)||
    args.length===1&&args[0]!=='--fingerprints'&&!expected){
  console.error('BLOCKED: expected --fingerprints or --expect-manifest=<sha256> [--target-export=<absolute file>].')
  process.exitCode=1
  return
 }
 const evidence=process.env.YC_LAUNCH_EVIDENCE
 if(!evidence||!path.isAbsolute(evidence)){
  console.error('BLOCKED: set YC_LAUNCH_EVIDENCE to a private absolute path. See P0-12-14-readiness.md.')
  process.exitCode=1
  return
 }
 const candidate=path.join(path.dirname(evidence),'content.json')
 const raw=privateFile(candidate,exportLimit)
 const {buildSha256,draft}=builtFiles()
 const hashes={version:evidenceVersion,contentSha256:digest(raw),buildSha256}
 const problems=contentProblems(raw)
 if(expected&&expected!==buildSha256)problems.push('release manifest changed since build')
 if(draft)problems.push('placeholder text in compiled public bundle')
 if(args[0]==='--fingerprints'){
  console.log(JSON.stringify(hashes))
  console.log('Candidate fingerprints only. No sign-off checked.')
 }else{
  const record=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(privateFile(evidence,65536)))
  problems.push(...evidenceProblems(record,hashes))
  if(target&&!problems.length)problems.push(...targetProblems(candidate,raw,target,record.reviewedAt))
 }
 if(problems.length){
  console.error('BLOCKED: '+problems.join('; '))
  process.exitCode=1
 }else if(target)console.log('PASS: supplied target export matches the reviewed candidate. Live database and deployment NOT verified.')
 else if(args[0]!=='--fingerprints')console.log('PASS: candidate fingerprints and review references match. Target content NOT checked.')
}
if(require.main===module){
 try{main()}catch(err){
  console.error(err instanceof ExportTooLarge?'BLOCKED: candidate '+err.message:
   'BLOCKED: missing/invalid private evidence, content.json or build outputs. See P0-12-14-readiness.md.')
  process.exitCode=1
 }
}
module.exports={exportLimit,builtFiles,privateFile,contentProblems,evidenceProblems}
