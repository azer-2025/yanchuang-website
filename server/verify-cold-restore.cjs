// Windows only. Generate and restore *only* this run's own offline PG17 and upload copies.
// No connection strings, file names or target paths accepted from the caller.
const assert=require('node:assert/strict')
const fs=require('node:fs')
const path=require('node:path')
const os=require('node:os')
const {randomUUID,createHash,randomInt}=require('node:crypto')
const {execFileSync}=require('node:child_process')
const {once}=require('node:events')
const {createServer}=require('node:net')
const {Pool}=require('pg')

async function port(){
 for(let n=0;n<20;n++){
  const socket=createServer()
  try{
   await once(socket.listen(randomInt(18000,34000),'127.0.0.1'),'listening')
   const selected=socket.address().port
   await new Promise(resolve=>socket.close(resolve))
   return selected
  }catch(error){
   if(!['EADDRINUSE','EACCES'].includes(error.code))throw error
  }
 }
 throw Error('No temporary loopback port available')
}
const digest=bytes=>createHash('sha256').update(bytes).digest('hex')
const pid=root=>path.join(root,'postgres17','postmaster.pid')
function postgres(action){
 execFileSync(process.execPath,[path.join(__dirname,'postgres.cjs'),action],{stdio:'inherit',windowsHide:true,timeout:120000})
}
async function at(root,work){
 Object.assign(process.env,{YC_ENV:'development',YC_DATA_DIR:root,YC_UPLOAD_DIR:path.join(root,'uploads'),
  YC_DB_MODE:'embedded',YC_DB_PORT:String(await port()),YC_DB_SSL:'false'})
 const config=require('./dist/server/config.cjs').loadConfig()
 assert.ok(config.embedded&&!config.production&&config.root===root&&config.uploads===path.join(root,'uploads'))
 assert.equal(config.db.host,'127.0.0.1')
 try{
  postgres('start')
  await work(config)
 }finally{
  if(fs.existsSync(pid(root)))postgres('stop')
 }
}
async function main(){
 if(process.platform!=='win32')throw Error('Run in Windows with embedded PostgreSQL 17')
 for(const key of Object.keys(process.env))if(/^(YC_|PG)/i.test(key))delete process.env[key]
 const temp=fs.realpathSync(os.tmpdir())
 const root=fs.mkdtempSync(path.join(temp,'yc-cold-drill-'))
 const source=path.join(root,'source'),target=path.join(root,'target')
 const id=randomUUID()
 const image=fs.readFileSync(path.join(__dirname,'../public/media/obol/direction-pen.webp'))
 let expected,read
 try{
  await at(source,async cfg=>{
   const store=require('./dist/server/store')
   read=store.read
   assert.equal(store.root,source)
   try{
    await store.init()
    const original=await read(true)
    fs.writeFileSync(path.join(cfg.uploads,id),image)
    await store.pool.query('INSERT INTO media(id,name,mime,bytes,sha256) VALUES ($1,$2,$3,$4,$5)',
     [id,'fixture.webp','image/webp',image.length,digest(image)])
    const data=original.data
    data.contact.qr={id,kind:'image',name:'fixture.webp',src:'/api/files/'+id}
    data.cases[0].status='draft'
    data.cases[0].title='Synthetic drill '+id
    expected=await store.save(data,original.revision)
    await store.pool.query("INSERT INTO inquiries(topic,wechat) VALUES ('其他问题','synthetic_drill')")
   }finally{await store.pool.end()}
  })
  assert.ok(!fs.existsSync(pid(source)))
  // Both stores are quiescent. Copy only the disposable PG cluster, its local keys and upload originals.
  fs.mkdirSync(target)
  const started=Date.now()
  for(const file of ['postgres17','app.key','cluster.key','uploads'])
   fs.cpSync(path.join(source,file),path.join(target,file),{recursive:true,errorOnExist:true,force:false})
  assert.equal(fs.readFileSync(path.join(target,'postgres17','PG_VERSION'),'utf8').trim(),'17')
  assert.ok(fs.existsSync(path.join(target,'postgres17','global','pg_control')))
  await at(target,async cfg=>{
   const pool=new Pool({...cfg.db,password:fs.readFileSync(path.join(target,'app.key'),'utf8').trim(),connectionTimeoutMillis:5000})
   try{
    // No target init/seed: a new empty installation must never pass as recovery.
    assert.deepEqual(await read(true,pool),expected)
    assert.deepEqual((await read(false,pool)).data.cases,expected.data.cases.filter(p=>p.status==='published'))
    const status=await require('./dist/server/migrations').migrationStatus(pool)
    assert.ok(status.length&&status.every(s=>s.applied))
    assert.equal((await pool.query("SELECT 1 FROM admins WHERE role='owner' AND enabled")).rowCount,1)
    assert.equal((await pool.query("SELECT 1 FROM inquiries WHERE wechat='synthetic_drill'")).rowCount,1)
    assert.equal((await pool.query('SELECT 1 FROM history WHERE revision=$1',[expected.revision-1])).rowCount,1)
    const media=await pool.query('SELECT sha256 FROM media WHERE id=$1',[id])
    assert.equal(media.rows[0].sha256,digest(image))
    assert.equal(digest(fs.readFileSync(path.join(cfg.uploads,id))),media.rows[0].sha256)
   }finally{await pool.end()}
  })
  console.log('PASS: isolated PG17 cold restore, accounts, inquiries, revisions, public/draft data, original upload checksum; elapsed ms:',Date.now()-started)
 }finally{
  assert.ok(path.dirname(root)===temp&&/^yc-cold-drill-[a-z0-9]{6}$/i.test(path.basename(root)))
  if(!fs.existsSync(pid(source))&&!fs.existsSync(pid(target)))
   fs.rmSync(root,{recursive:true,maxRetries:4,retryDelay:250})
 }
}
main().catch(error=>{console.error(error);process.exitCode=1})
