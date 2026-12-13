const {test}=require('node:test')
const assert=require('node:assert/strict')
const fs=require('node:fs')
const os=require('node:os')
const path=require('node:path')
const {spawnSync}=require('node:child_process')
const {initial}=require('../server/dist/server/content')
const {builtFiles,privateFile,contentProblems,evidenceProblems}=require('./check-launch-evidence.cjs')

const current=Date.parse('2026-12-13T12:00:00.000Z')
const then=new Date(current-1000).toISOString()
const fingerprints={buildSha256:'a'.repeat(64),contentSha256:'b'.repeat(64)}
function record(){
 return {...fingerprints,version:1,reviewedAt:then,reviewerRef:'TEST-A',companyRef:'TEST-B',contactRef:'TEST-C',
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
test('front and server artifacts both bind review to this release',t=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'yc-evidence-'))
 t.after(()=>{
  assert.equal(path.dirname(dir),path.resolve(os.tmpdir()))
  assert.match(path.basename(dir),/^yc-evidence-[a-z0-9]{6}$/i)
  fs.rmSync(dir,{recursive:true})
 })
 fs.mkdirSync(path.join(dir,'dist'))
 fs.mkdirSync(path.join(dir,'server/dist/server'),{recursive:true})
 const front=path.join(dir,'dist/index.html'),server=path.join(dir,'server/dist/server/main.js')
 fs.writeFileSync(front,'safe')
 fs.writeFileSync(server,'abc')
 const original=builtFiles(dir)
 assert.equal(original.draft,false)
 fs.writeFileSync(server,'xyz')
 const changed=builtFiles(dir)
 assert.notEqual(changed.buildSha256,original.buildSha256)
 fs.writeFileSync(front,'尚未定稿')
 assert.equal(builtFiles(dir).draft,true)
 assert.notEqual(builtFiles(dir).buildSha256,changed.buildSha256)
})
