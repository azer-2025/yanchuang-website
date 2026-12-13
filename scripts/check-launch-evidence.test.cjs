const {test}=require('node:test')
const assert=require('node:assert/strict')
const fs=require('node:fs')
const os=require('node:os')
const path=require('node:path')
const {createHash}=require('node:crypto')
const {spawnSync}=require('node:child_process')
const {initial}=require('../server/dist/server/content')
const {releasePlan,stageRelease}=require('./release-plan.mjs')
const {builtFiles,privateFile,contentProblems,evidenceProblems}=require('./check-launch-evidence.cjs')

const current=Date.parse('2026-12-13T12:00:00.000Z')
const then=new Date(current-1000).toISOString()
const fingerprints={buildSha256:'a'.repeat(64),contentSha256:'b'.repeat(64)}
function record(){
 return {...fingerprints,version:2,reviewedAt:then,reviewerRef:'TEST-A',companyRef:'TEST-B',contactRef:'TEST-C',
  projectPublicationRef:'TEST-D',privacyAndFilingRef:'TEST-E',uploadAndInlineRightsRef:'TEST-F',
  recovery:{restoredAt:then,offsiteBackupRef:'TEST-G',databaseRestoreRef:'TEST-H',uploadsRestoreRef:'TEST-I',
   switchbackRef:'TEST-J',elapsedSeconds:5,rtoSeconds:10,dataLossSeconds:0,rpoSeconds:0}}
}
function candidate(){
 const data=initial()
 data.company.intro='Synthetic company'
 data.company.contact='Synthetic local contact'
 data.company.timeline=''
 data.contact={wechat:'fixture_01',note:''}
 const item=data.cases[1]
 data.cases=[{...item,blocks:[],story:{title:'',projectType:'',problem:'',support:'',outcome:'',summary:'',demo:false,visible:true,order:1}},
  {...data.cases[0],status:'draft'}]
 return data
}
const problems=data=>contentProblems(Buffer.from(JSON.stringify(data)))

test('reject seed, empty production catalog, sample assets and incomplete public projects; ignore private draft notes',()=>{
 assert.ok(problems(initial()).length)
 assert.deepEqual(problems(candidate()),[])
 const data=candidate()
 data.cases[0].status='draft'
 assert.ok(problems(data).includes('no published projects'))
 for(const mutate of [
  d=>d.cases[0].story.demo=true,d=>d.cases[0].cover=initial().cases[0].cover,
  d=>d.company.timeline=initial().company.timeline,d=>d.contact.wechat='invalid handle',
  d=>d.cases[0].blocks=[{id:'b',type:'image',text:''}],d=>d.contact.qr=initial().cases[0].cover,
  d=>d.home.title='尚未定稿',d=>d.cases[0].category=''
 ]){
  const data=candidate()
  mutate(data)
  assert.ok(problems(data).length)
 }
})
test('require signed-off candidate, current references, measured recovery and approved targets',()=>{
 assert.deepEqual(evidenceProblems(record(),fingerprints,current),[])
 assert.ok(evidenceProblems(null,fingerprints,current).length)
 for(const mutate of [
  x=>x.version=1,x=>delete x.version,
  x=>x.buildSha256='x',x=>x.contentSha256='x',x=>x.projectPublicationRef='TODO',
  x=>x.reviewedAt=new Date(current+1000).toISOString(),x=>delete x.uploadAndInlineRightsRef,
  x=>delete x.recovery.switchbackRef,x=>x.recovery.restoredAt='2020-01-01T00:00:00.000Z',
  x=>x.recovery.dataLossSeconds=1,x=>x.recovery.elapsedSeconds=11,x=>x.recovery.elapsedSeconds=-1,
  x=>x.recovery.elapsedSeconds=null
 ]){
  const evidence=record()
  mutate(evidence)
  assert.ok(evidenceProblems(evidence,fingerprints,current).length)
 }
})
test('gate fails closed for missing evidence and never reads repo files as private approvals',()=>{
 assert.throws(()=>privateFile(__filename,65536))
 const result=spawnSync(process.execPath,[path.join(__dirname,'check-launch-evidence.cjs')],{
  env:{...process.env,YC_LAUNCH_EVIDENCE:''},encoding:'utf8',windowsHide:true})
 assert.equal(result.status,1)
 assert.match(result.stderr,/BLOCKED: set YC_LAUNCH_EVIDENCE/)
})
function fixture(t){
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'yc-evidence-'))
 t.after(()=>{
  assert.equal(path.dirname(dir),path.resolve(os.tmpdir()))
  assert.match(path.basename(dir),/^yc-evidence-[a-z0-9]{6}$/i)
  fs.rmSync(dir,{recursive:true})
 })
 const base=path.join(dir,'checkout')
 const put=(name,body='fixture')=>{
  const file=path.join(base,name)
  fs.mkdirSync(path.dirname(file),{recursive:true})
  fs.writeFileSync(file,body)
 }
 const emitted=['server/main.js','server/config.cjs','server/migrationStatus.js']
 const runtime=['server/package.json','server/config.cjs','server/production.cjs','server/backup.cjs','scripts/monitor.cjs']
 for(const file of ['dist/index.html',...emitted.map(name=>'server/dist/'+name),...runtime])put(file)
 put('server/package.json','{"type":"commonjs"}')
 put('server/package-lock.json','{"packages":{}}')
 return {base,put,emitted,runtime,dir}
}
test('front and server artifacts both bind review to this release',t=>{
 const {base:dir,put}=fixture(t)
 const original=builtFiles(dir)
 assert.equal(original.draft,false)
 put('server/dist/server/main.js','xyz')
 const changed=builtFiles(dir)
 assert.notEqual(changed.buildSha256,original.buildSha256)
 put('dist/index.html','尚未定稿')
 assert.equal(builtFiles(dir).draft,true)
 assert.notEqual(builtFiles(dir).buildSha256,changed.buildSha256)
})

test('every runtime entry and the dependency lock invalidate a prior approval',t=>{
 const {base,put,runtime}=fixture(t)
 const previous={...record(),buildSha256:builtFiles(base).buildSha256}
 const check=()=>evidenceProblems(previous,{...fingerprints,buildSha256:builtFiles(base).buildSha256},current)
 assert.deepEqual(check(),[])
 for(const file of [...runtime,'server/package-lock.json']){
  const original=fs.readFileSync(path.join(base,file))
  put(file,Buffer.concat([original,Buffer.from('\r\n')]))
  assert.ok(check().includes('candidate changed or evidence version mismatch'),file)
  put(file,original)
 }
 assert.deepEqual(check(),[])
 put('server/package-lock.json','invalid')
 assert.throws(()=>builtFiles(base))
})

test('fingerprints CLI binds v2 evidence to the exact staged bytes and refuses build drift',t=>{
 const {base,dir,put,emitted}=fixture(t)
 for(const file of ['release-plan.mjs','release-assets.mjs','check-launch-evidence.cjs'])
  put('scripts/'+file,fs.readFileSync(path.join(__dirname,file)))
 // Exercise the real export validator; no database, operator approvals or release tree are used.
 put('server/dist/server/content.js','module.exports=require('+JSON.stringify(require.resolve('../server/dist/server/content'))+')')
 const plan=releasePlan(base,[...emitted,'server/content.js'])
 const target=stageRelease(base,plan)
 const sha=bytes=>createHash('sha256').update(bytes).digest('hex')
 const expected=sha(fs.readFileSync(path.join(target,'sha256.json')))
 assert.equal(path.basename(target),expected)
 const evidence=path.join(dir,'review.json')
 const content=Buffer.from(JSON.stringify(candidate()))
 fs.writeFileSync(path.join(dir,'content.json'),content)
 const run=(...args)=>spawnSync(process.execPath,[path.join(base,'scripts/check-launch-evidence.cjs'),...args],{
  env:{...process.env,YC_LAUNCH_EVIDENCE:evidence},encoding:'utf8',windowsHide:true})
 const output=run('--fingerprints')
 assert.equal(output.status,0,output.stderr)
 const hashes=JSON.parse(output.stdout.split(/\r?\n/)[0])
 assert.deepEqual(hashes,{version:2,contentSha256:sha(content),buildSha256:expected})
 const arg='--expect-manifest='+expected
 assert.equal(run(arg).status,1,'a correct digest is not a substitute for private review')
 const now=new Date().toISOString()
 const approval={...record(),...hashes,reviewedAt:now}
 approval.recovery.restoredAt=now
 fs.writeFileSync(evidence,JSON.stringify(approval))
 assert.equal(run(arg).status,0)
 assert.equal(run('--expect-manifest=bad').status,1)
 assert.equal(run('--fingerprints',arg).status,1)
 put('scripts/monitor.cjs','changed')
 assert.equal(run().status,1,'old approval cannot authorize the new script')
 fs.writeFileSync(evidence,JSON.stringify({...approval,buildSha256:builtFiles(base).buildSha256}))
 assert.equal(run().status,0,'review of the new script matches the current working tree')
 const stale=run(arg)
 assert.equal(stale.status,1)
 assert.match(stale.stderr,/release manifest changed since build/)
})
