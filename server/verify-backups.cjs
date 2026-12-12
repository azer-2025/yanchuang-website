// Isolated Windows integration test. Never use the user's running development cluster.
const fs=require('node:fs')
const os=require('node:os')
const path=require('node:path')
const {execFileSync}=require('node:child_process')
const assert=require('node:assert/strict')
const root=fs.mkdtempSync(path.join(os.tmpdir(),'yc-restore-test-'))
const cfg={YC_ENV:'development',YC_DATA_DIR:root,YC_UPLOAD_DIR:path.join(root,'uploads'),
 YC_DB_MODE:'embedded',YC_DB_PORT:'57463',YC_API_PORT:'57465',YC_WEB_PORT:'57464'}
Object.assign(process.env,cfg)
const {loadConfig}=require('./dist/server/config.cjs')
const config=loadConfig()
assert.ok(config.embedded&&config.root===root&&config.uploads===cfg.YC_UPLOAD_DIR)
function postgres(action){
 execFileSync(process.execPath,[path.join(__dirname,'postgres.cjs'),action],{stdio:'inherit',windowsHide:true})
}
async function run(){
 postgres('start')
 const {pool,init,read,save,files}=require('./dist/server/store')
 const {createBackup,listBackups,restore}=require('./dist/server/backups')
 try{
  await init()
  const original=await read(true)
  const {mutate,updateSettings}=require('./dist/server/projects')
  const {system}=require('./dist/server/audit')
  const [first,second]=original.data.cases
  const updated=await mutate('update',first.id,{project:{...first,title:'A'},version:original.versions[first.id]},system)
  await assert.rejects(mutate('delete',first.id,{version:original.versions[first.id]},system),{status:409})
  const removed=await mutate('delete',second.id,{version:original.versions[second.id]},system)
  const {cases,...settings}=original.data
  const changed=await updateSettings({revision:removed.revision,settings:{...settings,home:{...settings.home,title:'Test'}}},system)
  const extra=await mutate('create','',{project:{...first,id:'added'}},system)
  assert.equal(extra.revision,changed.revision+1)
  const recovered=await restore('history-'+original.revision,extra.revision)
  assert.deepEqual(recovered.data,original.data)
  original.revision=recovered.revision
  console.log('PASS concurrent projects and mixed revision restore')
  const auto=await createBackup('auto')
  assert.equal(await createBackup('auto'),null)
  const fileId=crypto.randomUUID()
  const source=fs.readFileSync(path.join(__dirname,'../public/media/obol/direction-pen.webp'))
  const file=path.join(files,fileId)
  fs.writeFileSync(file,source)
  await pool.query('INSERT INTO media (id,name,mime,bytes) VALUES ($1,$2,$3,$4)',[fileId,'test.webp','image/webp',source.length])
  const data=structuredClone(original.data)
  data.contact.qr={kind:'image',name:'test.webp',id:fileId,src:'/api/files/'+fileId}
  const saved=await save(data,original.revision)
  const copy=await createBackup('manual')
  const latest=await save(original.data,saved.revision)
  const target=path.join(root,'backups',copy.id,'uploads',fileId)
  const broken=Buffer.from(source)
  broken[broken.length-1]^=1
  fs.writeFileSync(target,broken)
  await assert.rejects(restore(copy.id,latest.revision),{status:400})
  assert.deepEqual(await read(true),latest)
  fs.writeFileSync(target,source)
  await assert.rejects(restore(copy.id,saved.revision),{status:409})
  fs.unlinkSync(file)
  const restored=await restore(copy.id,latest.revision)
  assert.deepEqual(restored.data,saved.data)
  assert.deepEqual(fs.readFileSync(file),source)
  const safety=(await listBackups()).copies.find(c=>c.kind==='before')
  const rolledBack=await restore(safety.id,restored.revision)
  assert.deepEqual(rolledBack.data,original.data)
  const history=await restore('history-'+saved.revision,rolledBack.revision)
  assert.deepEqual(history.data,saved.data)
  const legacy=copy.id.slice('manual-'.length)
  fs.cpSync(path.join(root,'backups',copy.id),path.join(root,'backups',legacy),{recursive:true})
  assert.deepEqual((await restore(legacy,history.revision)).data,saved.data)
  const autoPath=path.join(root,'backups',auto.id)
  for(let n=1;n<=14;n++){
   const name='auto-2020-01-'+String(n).padStart(2,'0')+'T00-00-00-000Z'
   fs.cpSync(autoPath,path.join(root,'backups',name),{recursive:true})
  }
  fs.renameSync(autoPath,path.join(root,'backups','auto-2020-01-15T00-00-00-000Z'))
  await createBackup('auto')
  const {copies}=await listBackups()
  assert.equal(copies.filter(c=>c.kind==='auto').length,14)
  assert.ok(copies.some(c=>c.id===copy.id)&&copies.some(c=>c.id===safety.id))
  console.log('PASS checksum, stale version, missing file, safety copy, history, legacy and retention')
 }finally{
  await pool.end()
  postgres('stop')
  fs.rmSync(root,{recursive:true,force:true})
 }
}
run().catch(error=>{console.error(error);process.exitCode=1})
