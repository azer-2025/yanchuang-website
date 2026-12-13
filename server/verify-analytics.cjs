// Run after npm run build:server on Windows. Always use a new, isolated embedded cluster.
const fs=require('node:fs')
const os=require('node:os')
const path=require('node:path')
const {execFileSync}=require('node:child_process')
const assert=require('node:assert/strict')
const root=fs.mkdtempSync(path.join(os.tmpdir(),'yc-analytics-test-'))
Object.assign(process.env,{YC_ENV:'development',YC_DATA_DIR:root,YC_UPLOAD_DIR:path.join(root,'uploads'),
 YC_DB_MODE:'embedded',YC_DB_PORT:'58337',YC_API_PORT:'58338',YC_WEB_PORT:'58339'})
const config=require('./dist/server/config.cjs').loadConfig()
assert.ok(config.embedded&&config.root===root&&config.uploads===path.join(root,'uploads')&&
 config.db.host==='127.0.0.1'&&config.db.port===58337)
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
  const {initAnalytics,analyticsReport,recordAnalytics}=require('./dist/server/analytics')
  await initAnalytics()
  const initial=await analyticsReport({})
  assert.equal(initial.daily.length,7)
  assert.equal(initial.daily[0].visitors,0)
  assert.deepEqual(initial.pages,[])
  const project=(await store.read()).data.cases.find(item=>item.status==='published')
  const visitor='a'.repeat(32),other='b'.repeat(32)
  const log=(page,kind,extra={})=>recordAnalytics({visitor,page,kind,...extra})
  await Promise.all([log('home','view'),log('home','view'),log('home','view',{visitor:other}),
   log('home','click'),log('home','click'),log('home','qr'),log('embedded','view'),
   log('detail','view',{project:project.id}),log('detail','view',{project:'absent'}),
   log('library','search',{topic:'Java',empty:true}),log('library','search',{topic:'Java',empty:false})])
  await assert.rejects(log('library','search',{topic:'a@example.com',empty:false}),{status:400})
  await assert.rejects(log('home','view',{query:'private'}),{status:400})
  await assert.rejects(log('detail','view'),{status:400})
  await assert.rejects(analyticsReport({days:'365'}),{status:400})
  const report=await analyticsReport({days:'30'})
  assert.equal(report.daily.length,30)
  assert.deepEqual(report.daily[0],{day:report.daily[0].day,views:5,visitors:2,details:1,clicks:2,qr:1,searches:2,empty:1})
  assert.deepEqual(report.terms,[{topic:'Java',searches:2,empty:1}])
  assert.equal(report.pages.find(p=>p.page==='detail').title,project.title)
  assert.equal(report.pages.find(p=>p.page==='home').converted,1)
  assert.equal(report.pages.find(p=>p.page==='home').visitors,2)
  assert.ok(!JSON.stringify(report).includes(visitor))
  console.log('PASS analytics:',report.daily[0],'Home conversion 1/2; validation, deduplication and published-only detail OK')
 }finally{
  await pool?.end()
  postgres('stop')
  assert.ok(path.dirname(root)===os.tmpdir()&&path.basename(root).startsWith('yc-analytics-test-'))
  fs.rmSync(root,{recursive:true,force:true})
 }
}
run().catch(error=>{console.error(error);process.exitCode=1})