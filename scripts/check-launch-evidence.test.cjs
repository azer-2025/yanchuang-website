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

function stagedFixture(t){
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
 return {base,dir,put,expected,evidence,content,run,sha}
}

test('fingerprints CLI binds v2 evidence to the exact staged bytes and refuses build drift',t=>{
 const {base,put,expected,evidence,content,run,sha}=stagedFixture(t)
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

function parityFixture(t){
 const {base,dir,put,expected,evidence,content,run,sha}=stagedFixture(t)
 const reviewedAt=new Date(Date.now()-60000).toISOString()
 const approval={...record(),contentSha256:sha(content),buildSha256:expected,reviewedAt}
 approval.recovery.restoredAt=reviewedAt
 fs.writeFileSync(evidence,JSON.stringify(approval))
 const target=path.join(dir,'private-target.json')
 const approved=path.join(dir,'content.json')
 const manifest='--expect-manifest='+expected
 const arg='--target-export='+target
 const verify=(...args)=>{
  const result=run(...(args.length?args:[manifest,arg]))
  assert.doesNotMatch(result.stdout+result.stderr,/private-target|SECRET|fixture_01|[a-f0-9]{64}|yc-evidence-/i)
  return result
 }
 const blocked=(pattern,...args)=>{
  const out=verify(...args)
  assert.equal(out.status,1,out.stdout)
  assert.match(out.stderr,pattern)
 }
 return {target,approved,base,put,manifest,arg,approval,evidence,content,verify,blocked}
}

test('operator CLI compares complete admin exports, not JSON layout or a public subset',t=>{
 const {target,content,verify,blocked}=parityFixture(t)
 const reordered=JSON.stringify(JSON.parse(content),(_,v)=>v&&typeof v==='object'&&!Array.isArray(v)
  ?Object.fromEntries(Object.entries(v).reverse()):v,2)
 fs.writeFileSync(target,reordered)
 const out=verify()
 assert.equal(out.status,0,out.stderr)
 assert.match(out.stdout,/supplied target export matches.*Live database and deployment NOT verified/)
 assert.equal(fs.readFileSync(target,'utf8'),reordered)
 for(const change of [
  d=>d.cases[0].summary='SECRET published edit',
  d=>d.cases[1].title='SECRET private edit',
  d=>d.cases[0].status='draft',
  d=>d.cases.reverse(),
  d=>d.cases.pop(),
  d=>d.contact.note='SECRET contact',
  d=>d.cases[0].cover={id:'aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee',kind:'image',name:'SECRET',
   src:'/api/files/aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee'}
 ]){
  const data=JSON.parse(content)
  change(data)
  fs.writeFileSync(target,JSON.stringify(data))
  blocked(/target content differs/)
 }
})

test('operator CLI refuses stale approval, candidate byte drift or another release manifest',t=>{
 const {target,content,manifest,arg,blocked,approval,evidence,approved,put}=parityFixture(t)
 fs.writeFileSync(target,content)
 blocked(/release manifest changed/,'--expect-manifest='+'0'.repeat(64),arg)
 blocked(/expected --fingerprints/,arg)
 blocked(/expected --fingerprints/,'--fingerprints',arg)
 blocked(/expected --fingerprints/,manifest,'--target-export=')
 fs.writeFileSync(evidence,JSON.stringify({...approval,reviewedAt:'2020-01-01T00:00:00.000Z'}))
 blocked(/expired/)
 fs.writeFileSync(evidence,JSON.stringify(approval))
 fs.appendFileSync(approved,'\n')
 blocked(/candidate changed/)
 fs.writeFileSync(approved,content)
 put('server/production.cjs','changed')
 blocked(/candidate changed/)
})

test('operator CLI rejects unsafe, reused, stale and invalid target files without echoing input',t=>{
 const {target,content,manifest,approved,base,blocked}=parityFixture(t)
 const invalid=/target export missing, unsafe or invalid/
 blocked(invalid)
 blocked(invalid,manifest,'--target-export=relative.json')
 blocked(invalid,manifest,'--target-export='+path.join(base,'dist/index.html'))
 blocked(/separate export/,manifest,'--target-export='+approved)
 const linked=target+'.alias'
 fs.linkSync(approved,linked)
 blocked(/separate export/,manifest,'--target-export='+linked)
 fs.writeFileSync(target,content)
 for(const offset of [-2*60000,60000]){
  const date=new Date(Date.now()+offset)
  fs.utimesSync(target,date,date)
  blocked(/re-export target/)
 }
 for(const bad of ['SECRET bad JSON',JSON.stringify({data:JSON.parse(content)}),
  JSON.stringify({...JSON.parse(content),ignored:'SECRET'}),Buffer.from([0xff,0xfe])]){
  fs.writeFileSync(target,bad)
  blocked(invalid)
 }
 const data=JSON.parse(content)
 data.cases[1].title='SECRET validation error'
 data.cases[1].category='nonexistent'
 fs.writeFileSync(target,JSON.stringify(data))
 blocked(invalid)
})

// Do not approve load-test placeholders as public content. Use those rows as
// private drafts alongside the existing synthetic public project.
test('10k admin export binds the original bytes and compares even the last draft at cutover',t=>{
 const {largeBatch}=require('./catalog-capacity.cjs')
 const {dir,expected,evidence,run,sha}=stagedFixture(t)
 const approved=path.join(dir,'content.json')
 const target=path.join(dir,'private-target.json')
 const data=candidate()
 const {cases}=initial()
 data.cases=[data.cases[0],...cases.filter(item=>item.id!==data.cases[0].id)]
 for(let offset=0;offset<10000;offset+=250)data.cases.push(...largeBatch(cases,offset))
 for(const item of data.cases.slice(1))item.status='draft'
 assert.equal(data.cases.length,cases.length+10000)
 // Same two-space UTF-8 JSON as the Account download, not the API envelope.
 const download=Buffer.from(JSON.stringify(data,null,2))
 const compact=Buffer.from(JSON.stringify(data))
 assert.ok(compact.length>12*1024*1024&&download.length>compact.length)
 fs.writeFileSync(approved,download)
 const output=run('--fingerprints')
 assert.equal(output.status,0,output.stderr)
 const hashes=JSON.parse(output.stdout.split(/\r?\n/)[0])
 assert.deepEqual(hashes,{version:2,contentSha256:sha(download),buildSha256:expected})
 const reviewedAt=new Date(Date.now()-1000).toISOString()
 const approval={...record(),...hashes,reviewedAt}
 approval.recovery.restoredAt=reviewedAt
 fs.writeFileSync(evidence,JSON.stringify(approval))
 const verify=()=>run('--expect-manifest='+expected,'--target-export='+target)
 fs.writeFileSync(target,compact)
 const matched=verify()
 assert.equal(matched.status,0,matched.stderr)
 assert.match(matched.stdout,/supplied target export matches/)
 data.cases.at(-1).summary='SECRET final draft drift'
 fs.writeFileSync(target,JSON.stringify(data,null,2))
 const changed=verify()
 assert.equal(changed.status,1,changed.stdout)
 assert.match(changed.stderr,/target content differs/)
 assert.doesNotMatch(changed.stderr,/SECRET|private-target|yc-evidence-/)
})

test('candidate and target enforce the same 32 MiB byte limit before parsing; review stays 64 KiB',t=>{
 const {approved,target,content,verify,blocked,evidence}=parityFixture(t)
 const oversized=/export exceeds 32 MiB/
 fs.writeFileSync(target,content)
 // Trailing spaces are legal JSON: isolate file length from syntax validation.
 fs.appendFileSync(target,Buffer.alloc(32*1024*1024-content.length,0x20))
 assert.equal(verify().status,0)
 fs.appendFileSync(target,' ')
 blocked(oversized)
 fs.copyFileSync(target,approved)
 fs.writeFileSync(target,content)
 blocked(oversized,'--fingerprints')
 fs.writeFileSync(approved,content)
 fs.appendFileSync(evidence,Buffer.alloc(65536+1-fs.statSync(evidence).size,0x20))
 blocked(/missing\/invalid private evidence/)
})
