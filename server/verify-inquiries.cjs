// Run after npm run build:server on Windows. Always use a new, isolated embedded cluster.
const fs=require('node:fs')
const os=require('node:os')
const path=require('node:path')
const {execFileSync}=require('node:child_process')
const assert=require('node:assert/strict')
const root=fs.mkdtempSync(path.join(os.tmpdir(),'yc-inquiry-test-'))
Object.assign(process.env,{YC_INQUIRIES:'false',YC_ENV:'development',YC_DATA_DIR:root,YC_UPLOAD_DIR:path.join(root,'uploads'),
 YC_DB_MODE:'embedded',YC_DB_PORT:'58447',YC_API_PORT:'58448',YC_WEB_PORT:'58449'})
const config=require('./dist/server/config.cjs').loadConfig()
assert.ok(config.embedded&&config.root===root&&config.uploads===path.join(root,'uploads')&&
 config.db.host==='127.0.0.1'&&config.db.port===58447)
function postgres(action){
 execFileSync(process.execPath,[path.join(__dirname,'postgres.cjs'),action],{stdio:'inherit',windowsHide:true})
}
async function run(){
 postgres('start')
 let pool
 try{
  const store=require('./dist/server/store')
  pool=store.pool
  await store.init()
  const {cleanupInquiries}=require('./dist/server/inquirySchema')
  assert.equal((await pool.query("SELECT name FROM schema_migrations WHERE name='007-inquiries'")).rowCount,1)
  const {InquiryPublicApi,InquiryAdminApi}=require('./dist/server/inquiries')
  const {AdminOnly}=require('./dist/server/security')
  assert.ok(Reflect.getMetadata('__guards__',InquiryAdminApi).includes(AdminOnly))
  const pub=new InquiryPublicApi(),admin=new InquiryAdminApi()
  const req={ip:'192.0.2.10',headers:{},get:()=>''}
  const body={wechat:'test_fixture',topic:'选题咨询',consent:true}
  await assert.rejects(pub.receive(req,body),{status:503})
  store.config.inquiries=true
  for(const invalid of [{consent:false},{wechat:'x'},{wechat:'x'.repeat(21)},{extra:'invalid'},{topic:'invalid'}]){
   await assert.rejects(pub.receive(req,{...body,...invalid}),{status:400})
  }
  await assert.rejects(admin.list('not-a-number'),{status:400})
  const attempts=await Promise.allSettled(Array.from({length:6},()=>pub.receive(req,body)))
  const ok=attempts.filter(x=>x.status==='fulfilled')
  assert.equal(ok.length,5)
  assert.deepEqual(ok[0].value,{received:true})
  assert.equal(attempts.find(x=>x.status==='rejected').reason.status,429)
  const first=(await admin.list()).items[0]
  assert.equal(first.status,'new')
  assert.equal((await admin.list(first.id)).items.length,4)
  await admin.follow(req,first.id,{from:'new',status:'contacted'})
  await assert.rejects(admin.follow(req,first.id,{from:'new',status:'closed'}),{status:409})
  await admin.follow(req,first.id,{from:'contacted',status:'closed'})
  assert.equal((await admin.list()).items[0].wechat,'')
  assert.ok(!(JSON.stringify((await pool.query('SELECT * FROM audit_events')).rows)).includes(body.wechat))
  await pool.query("UPDATE inquiries SET created=now()-interval '31 days'")
  assert.deepEqual((await admin.list()).items,[])
  await cleanupInquiries(pool)
  assert.equal((await pool.query('SELECT 1 FROM inquiries')).rowCount,0)
  console.log('PASS inquiry opt-in, validation, concurrent limit, pagination, status conflicts, redaction and expiry')
 }finally{
  await pool?.end()
  postgres('stop')
  assert.ok(path.dirname(root)===os.tmpdir()&&path.basename(root).startsWith('yc-inquiry-test-'))
  fs.rmSync(root,{recursive:true,force:true})
 }
}
run().catch(error=>{console.error(error);process.exitCode=1})