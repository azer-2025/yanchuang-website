// Compiled application paths with a synthetic pg client and preview encoder.
// Originals, checksums, preview cleanup, snapshots and restore run on temp files.
const test=require('node:test')
const assert=require('node:assert/strict')
const {EventEmitter}=require('node:events')
const fs=require('node:fs/promises')
const {join}=require('node:path')
const {tmpdir}=require('node:os')
const {DatabaseError}=require('pg')
const {createDatabase,CommitOutcomeUnknown}=require('./dist/server/database')
const {localStorage}=require('./dist/server/storage')
const {system}=require('./dist/server/audit')
const {initial}=require('./dist/server/content')
const {inspectBackup}=require('./dist/server/backupIntegrity')
const png=Buffer.from('89504e470d0a1a0a0102030405','hex')

async function fixture(t){
 const root=await fs.mkdtemp(join(tmpdir(),'yc-outcome-'))
 t.after(()=>fs.rm(root,{recursive:true,force:true}))
 const files=join(root,'uploads'),cache=join(files,'previews')
 await fs.mkdir(cache,{recursive:true})
 const state={mode:'normal',media:[],commits:0,rollbacks:0,inserts:0,revision:1}
 class Client extends EventEmitter{
  _queryable=true
  connect(done){queueMicrotask(done)}
  end(done){queueMicrotask(done)}
  async query(sql,args){
   if(sql==='BEGIN'){this.added=[];this.revision=state.revision}
   else if(sql==='ROLLBACK')state.rollbacks++
   else if(sql==='COMMIT'){
    state.commits++
    if(state.mode==='reject')throw Object.assign(new DatabaseError('rejected',10,'error'),{code:'23505',severity:'ERROR'})
    if(state.mode!=='lost-abort'){
     state.media.push(...this.added)
     state.revision=this.revision
    }
    if(state.mode.startsWith('lost'))throw Error('private SQL details')
   }else if(sql.includes('pg_try_advisory_xact_lock'))return {rows:[{locked:true}]}
   else if(sql.startsWith('SELECT revision FROM site'))return {rows:[{revision:state.revision}]}
   else if(sql.startsWith('SELECT id,name,trashed_at FROM media'))return {rows:state.media.filter(m=>m.sha256===args[0])}
   else if(sql.startsWith('SELECT * FROM media'))return {rows:structuredClone(state.media)}
   else if(sql.startsWith('INSERT INTO media')){
    state.inserts++
    const [id,name,mime,bytes,sha256,width,height]=args
    this.added.push({id,name,mime,bytes,sha256,width,height,created:new Date()})
   }else if(sql.startsWith('INSERT INTO audit_events')){
    if(state.mode==='audit-failure')throw Error('audit failed')
   }else if(!sql.includes('pg_advisory_xact_lock'))assert.fail(sql)
   return {rows:[],command:sql}
  }
 }
 const {pool,transaction}=createDatabase({Client,max:1,idleTimeoutMillis:0})
 t.after(()=>pool.end())
 const errors=t.mock.method(console,'error',()=>{})
 const modules=['store','previews','assets','backups'].map(name=>require.resolve('./dist/server/'+name))
 for(const path of modules)assert.ok(!require.cache[path])
 t.after(()=>{for(const path of modules)delete require.cache[path]})
 const [store,previews,assets,backups]=modules
 const read=async()=>({revision:state.revision,data:initial({production:true})})
 require.cache[store]={loaded:true,exports:{root,files,pool,transaction,storage:localStorage(files),read,
  saveWithin:async db=>({revision:++db.revision})}}
 t.mock.method(require(previews),'prepareImage',async id=>{
  await fs.writeFile(join(cache,id+'.webp'),'preview')
  return {width:1,height:1}
 })
 async function upload(){
  const path=join(files,'incoming')
  await fs.writeFile(path,png)
  return require(assets).upload({path,originalname:'sample.png',mimetype:'image/png',size:png.length},system)
 }
 return {state,errors,upload,files,cache,folder:join(root,'backups'),...require(backups)}
}

function uncertain(error){
 assert.ok(error instanceof CommitOutcomeUnknown)
 assert.equal(error.getStatus(),503)
 assert.match(error.getResponse().message,/刷新核对，避免重复提交/)
 assert.doesNotMatch(JSON.stringify(error.getResponse()),/private|未改动/)
 return true
}

test('committed upload with lost reply remains readable and passes full backup verification',async t=>{
 const {state,upload,files,cache,folder,createBackup}=await fixture(t)
 state.mode='lost-commit'
 await assert.rejects(upload(),uncertain)
 assert.deepEqual([state.inserts,state.commits,state.rollbacks,state.media.length],[1,1,0,1])
 const {id}=state.media[0]
 assert.deepEqual(await fs.readFile(join(files,id)),png)
 assert.equal(await fs.readFile(join(cache,id+'.webp'),'utf8'),'preview')
 state.mode='normal'
 await createBackup('auto')
 assert.equal((await inspectBackup([folder])).files,1)
 // A duplicate never owns the existing files; only its scratch bytes are removed.
 state.mode='lost-commit'
 await assert.rejects(upload(),uncertain)
 assert.equal(state.inserts,1)
 assert.deepEqual((await fs.readdir(files)).sort(),[id,'previews'].sort())
 assert.deepEqual(await fs.readdir(cache),[id+'.webp'])
})

test('abort without a definitive response keeps unindexed files and never replays',async t=>{
 const {state,upload,files,cache}=await fixture(t)
 state.mode='lost-abort'
 await assert.rejects(upload(),uncertain)
 assert.deepEqual([state.inserts,state.commits,state.rollbacks,state.media.length],[1,1,0,0])
 const originals=(await fs.readdir(files)).filter(name=>name!=='previews')
 assert.equal(originals.length,1)
 assert.deepEqual(await fs.readFile(join(files,originals[0])),png)
 assert.deepEqual(await fs.readdir(cache),[originals[0]+'.webp'])
})

for(const mode of ['reject','audit-failure']){
 test('confirmed '+mode+' removes the new original and preview',async t=>{
  const {state,upload,files,cache}=await fixture(t)
  state.mode=mode
  await assert.rejects(upload(),mode==='reject'?{code:'23505'}:/audit failed/)
  assert.deepEqual([state.inserts,state.commits,state.rollbacks,state.media.length],[1,Number(mode==='reject'),1,0])
  assert.deepEqual(await fs.readdir(files),['previews'])
  assert.deepEqual(await fs.readdir(cache),[])
 })
}

test('restore with lost commit reply does not claim that the site is unchanged',async t=>{
 const {state,errors,createBackup,restore}=await fixture(t)
 const {id}=await createBackup('manual')
 state.mode='lost-commit'
 await assert.rejects(restore(id,1),uncertain)
 assert.deepEqual([state.revision,state.commits,state.rollbacks],[2,2,0])
 assert.deepEqual(errors.mock.calls.map(c=>c.arguments),[['数据库连接异常，连接已弃用']])
})
