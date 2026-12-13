// Run after build:server. Only the database boundary is stubbed; exercise the
// compiled scheduler, manifest parser, disk storage and hashes in a fresh tree.
const test=require('node:test')
const assert=require('node:assert/strict')
const fs=require('node:fs/promises')
const {join,sep}=require('node:path')
const {tmpdir}=require('node:os')
const {randomUUID}=require('node:crypto')
const {spawnSync}=require('node:child_process')
const {localStorage}=require('./dist/server/storage')
const {initial}=require('./dist/server/content')
const hour=3600000

async function fixture(t){
 const root=await fs.mkdtemp(join(tmpdir(),'yc-cadence-'))
 t.after(()=>fs.rm(root,{recursive:true,force:true}))
 const files=join(root,'uploads'),folder=join(root,'backups')
 await fs.mkdir(files)
 const png=Buffer.from('89504e470d0a1a0a0102030405','hex')
 const items=[randomUUID(),randomUUID()].map(id=>({id,name:'internal.png',mime:'image/png',bytes:png.length,created:new Date()}))
 for(const item of items)await fs.writeFile(join(files,item.id),png)
 const events=[],data=initial()
 data.cases=[]
 data.contact={wechat:'',note:''}
 const pool={async query(sql,args){
  if(sql.includes('pg_try_advisory_xact_lock'))return {rows:[{locked:true}]}
  if(sql.startsWith('SELECT * FROM media'))return {rows:structuredClone(items)}
  if(sql.startsWith('INSERT INTO audit_events'))events.push(args)
  else if(!sql.includes('FROM history'))assert.fail(sql)
  return {rows:[]}
 }}
 const store=require.resolve('./dist/server/store'),backups=require.resolve('./dist/server/backups')
 assert.ok(!require.cache[store]&&!require.cache[backups])
 require.cache[store]={loaded:true,exports:{root,files,pool,storage:localStorage(files),
  transaction:fn=>fn(pool),read:async()=>({revision:1,data})}}
 t.after(()=>{delete require.cache[store];delete require.cache[backups]})
 const api=require(backups)
 const {id}=await api.createBackup('auto')
 const recent='auto-'+new Date(Date.now()-hour).toISOString().replace(/[:.]/g,'-')
 const dir=join(folder,recent)
 await fs.rename(join(folder,id),dir)
 const last=items.at(-1).id
 return {...api,dir,folder,recent,target:join(dir,'uploads',last),source:join(files,last),last,png,events}
}

test('recent auto checks each original serially, not when listing, and skips only while intact',async t=>{
 const {createBackup,listBackups,dir}=await fixture(t)
 const stat=fs.lstat
 let active=0,checks=0,peak=0
 t.mock.method(fs,'lstat',async path=>{
  if(!path.startsWith(join(dir,'uploads')+sep))return stat(path)
  checks++
  peak=Math.max(peak,++active)
  try{return await stat(path)}finally{active--}
 })
 await listBackups()
 assert.equal(checks,0)
 assert.equal(await createBackup('auto'),null)
 assert.equal(checks,2)
 assert.equal(peak,1)
})

for(const [name,damage] of Object.entries({
 missing:({target})=>fs.rename(target,target+'.lost'),
 truncated:({target})=>fs.truncate(target,8),
 directory:async({target})=>{await fs.rename(target,target+'.lost');await fs.mkdir(target)},
 checksum:({dir})=>fs.writeFile(join(dir,'sha256'),'0'.repeat(64))
})){
 test('replace recent auto immediately on '+name+' without pruning or logging private details',async t=>{
  const f=await fixture(t)
  for(let day=1;day<=14;day++)await fs.mkdir(join(f.folder,'auto-2000-01-'+String(day).padStart(2,'0')+'T00-00-00-000Z'))
  await damage(f)
  const warnings=t.mock.method(console,'warn',()=>{})
  const result=await f.createBackup('auto')
  assert.ok(result&&result.id!==f.recent)
  assert.deepEqual(await fs.readFile(join(f.folder,result.id,'uploads',f.last)),f.png)
  assert.equal((await fs.readdir(f.folder)).length,16)
  assert.equal((await f.listBackups()).copies.find(x=>x.id===f.recent).invalid,true)
  assert.equal(await f.createBackup('auto'),null)
  assert.equal(warnings.mock.callCount(),1)
  assert.equal(warnings.mock.calls[0].arguments.length,1)
  assert.ok(f.events.some(e=>e.at(-1)===false&&e.includes(f.recent)))
  const logs=JSON.stringify([warnings.mock.calls[0].arguments,f.events])
  for(const label of [f.folder,f.last,'internal.png'])assert.ok(!logs.includes(label))
 })
}

test('unreadable original makes replacement fail visibly and safely; next scheduled run recovers', {timeout:5000},async t=>{
 const f=await fixture(t)
 await fs.truncate(f.target,8)
 await fs.rename(f.source,f.source+'.lost')
 const failed=Promise.withResolvers()
 const errors=t.mock.method(console,'error',()=>failed.resolve())
 t.mock.method(console,'warn',()=>{})
 let next
 t.mock.method(global,'setInterval',(run,ms)=>{
  assert.equal(ms,hour)
  next=run
  return {unref(){}}
 })
 f.startBackups()
 await failed.promise
 assert.equal(errors.mock.calls[0].arguments.length,1)
 assert.equal(typeof errors.mock.calls[0].arguments[0],'string')
 assert.ok(!errors.mock.calls[0].arguments[0].includes(f.last))
 assert.equal((await f.listBackups()).failure,true)
 assert.deepEqual(await fs.readdir(f.folder),[f.recent])
 await fs.rename(f.source+'.lost',f.source)
 await next()
 const report=await f.listBackups()
 assert.equal(report.failure,false)
 assert.equal(report.copies.length,2)
 assert.equal(report.copies[0].files,2)
})

test('a transient permissions failure never creates or prunes snapshots',async t=>{
 const f=await fixture(t)
 const stat=fs.lstat
 t.mock.method(fs,'lstat',async path=>{
  if(path===f.target)throw Object.assign(new Error('permission failure'),{code:'EACCES'})
  return stat(path)
 })
 await assert.rejects(f.createBackup('auto'),{code:'EACCES'})
 assert.deepEqual(await fs.readdir(f.folder),[f.recent])
})

test('ordinary daily rotation keeps 14, ignores future timestamps and preserves manual snapshots',async t=>{
 const f=await fixture(t)
 const {id}=await f.createBackup('manual')
 const future='auto-2999-01-01T00-00-00-000Z'
 await fs.mkdir(join(f.folder,future))
 await fs.rename(f.dir,join(f.folder,'auto-2000-01-14T00-00-00-000Z'))
 for(let day=1;day<=13;day++)await fs.mkdir(join(f.folder,'auto-2000-01-'+String(day).padStart(2,'0')+'T00-00-00-000Z'))
 const result=await f.createBackup('auto')
 const entries=await fs.readdir(f.folder)
 assert.equal(entries.length,16)
 assert.ok(entries.includes(id)&&entries.includes(future)&&entries.includes(result.id))
 assert.ok(!entries.includes('auto-2000-01-01T00-00-00-000Z'))
})

function cli(folder){
 const env=Object.fromEntries(['SystemRoot','PATH','TEMP','TMP'].filter(k=>process.env[k]).map(k=>[k,process.env[k]]))
 // Invalid configuration would throw if the CLI ever imported the live store.
 env.YC_ENV='no-database-allowed'
 const run=spawnSync(process.execPath,[require.resolve('./dist/server/backupIntegrity'),folder],
  {env,encoding:'utf8',windowsHide:true,timeout:10000})
 assert.ifError(run.error)
 return run
}

test('offline CLI catches same-length corruption, never falls back to an older good snapshot or writes',async t=>{
 const f=await fixture(t)
 await fs.cp(f.dir,join(f.folder,'auto-2000-01-01T00-00-00-000Z'),{recursive:true})
 await fs.mkdir(join(f.folder,'.pending-staging'))
 await f.createBackup('manual')
 const ok=cli(f.folder)
 assert.equal(ok.status,0,ok.stderr)
 assert.deepEqual(JSON.parse(ok.stdout),{ok:true,id:f.recent,revision:1,files:2})
 const changed=Buffer.from(f.png)
 changed[changed.length-1]^=1
 await fs.writeFile(f.target,changed)
 const before=await fs.readdir(f.folder)
 const failed=cli(f.folder)
 assert.equal(failed.status,1)
 assert.equal(failed.stdout,'')
 assert.match(failed.stderr,/自检失败/)
 for(const label of [f.last,f.folder,'internal.png','Error:'])assert.ok(!failed.stderr.includes(label))
 assert.deepEqual(await fs.readFile(f.target),changed)
 assert.deepEqual(await fs.readdir(f.folder),before)
})

test('offline CLI fails closed without creating a missing path or accepting a relative directory',async t=>{
 const f=await fixture(t)
 const missing=join(f.folder,'missing')
 assert.equal(cli(missing).status,1)
 await assert.rejects(fs.lstat(missing),{code:'ENOENT'})
 assert.equal(cli('backups').status,1)
})
