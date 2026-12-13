// Starts a disposable Nest/Vite stack. Never target a standing server or database.
const {mkdtempSync,rmSync,existsSync,renameSync}=require('node:fs')
const {tmpdir}=require('node:os')
const {join,resolve,dirname,basename}=require('node:path')
const {createServer}=require('node:net')
const {randomInt}=require('node:crypto')
const {execFileSync,spawn}=require('node:child_process')
const {once,errorMonitor}=require('node:events')
const {setTimeout:delay}=require('node:timers/promises')
const assert=require('node:assert/strict')
process.chdir(resolve(__dirname,'..'))
const node=process.execPath
const run=(file,...args)=>execFileSync(node,[file,...args],{stdio:'inherit',windowsHide:true,timeout:120000})
const postgres=action=>run('server/postgres.cjs',action)

async function getPorts(){
 const listeners=[createServer(),createServer(),createServer()]
 try{
  // Avoid Windows ephemeral client ports during the comparatively slow initdb.
  for(const server of listeners){
   for(let attempt=0;attempt<20;attempt++){
    try{await once(server.listen(randomInt(18000,34000),'127.0.0.1'),'listening');break}
    catch(error){if(attempt===19||!['EADDRINUSE','EACCES'].includes(error.code))throw error}
   }
  }
  return listeners.map(server=>String(server.address().port))
 }finally{for(const server of listeners)server.close()}
}

async function ready(api,base){
 for(let attempt=0;attempt<60;attempt++){
  if(api.exitCode!==null)throw Error('API process exited before startup')
  const response=await fetch(base+'/api/health',{signal:AbortSignal.timeout(1000)}).catch(()=>null)
  if(response?.ok){
   assert.deepEqual(await response.json(),{ok:true,database:true,storage:true})
   return
  }
  await delay(250)
 }
 throw Error('Disposable API not ready')
}

async function browser(script,base){
 const child=spawn('python',['scripts/'+script+'.py',base],{stdio:'inherit',windowsHide:true,timeout:180000})
 const [code]=await once(child,'exit')
 assert.equal(code,0,script)
}

// Exercise both an idle API pool and a checked-out transaction against the
// same disposable cluster. errorMonitor observes but does not handle errors.
async function databaseRecovery(cfg,api){
 const {pool,transaction,config}=require('../server/dist/server/store')
 const base='http://127.0.0.1:'+cfg.apiPort
 try{
  assert.deepEqual(config,cfg)
  assert.ok(cfg.embedded&&cfg.db.host==='127.0.0.1')
  let interrupted,attempts=0
  await assert.rejects(transaction(async db=>{
   attempts++
   await db.query('CREATE TABLE yc_recovery_probe (id int)')
   db.once(errorMonitor,error=>{interrupted=error})
   postgres('stop')
   for(let i=0;i<100&&!interrupted;i++)await delay(50)
   assert.ok(interrupted,'Expected a disconnected PostgreSQL client')
  }),error=>error===interrupted)
  assert.equal(attempts,1)
  assert.equal(pool.totalCount,0)
  const response=await fetch(base+'/api/health',{signal:AbortSignal.timeout(5000)})
  assert.equal(response.status,503)
  assert.deepEqual(await response.json(),{ok:false,database:false,storage:true})
  postgres('start')
  await ready(api,base)
  const result=await transaction(db=>db.query("SELECT to_regclass('yc_recovery_probe') AS relation"))
  assert.equal(result.rows[0].relation,null)
  console.log('PASS: unchanged API process, health 200 -> 503 -> 200, interrupted transaction not committed or replayed')
 }finally{await pool.end()}
}

async function main(){
 if(process.platform!=='win32')throw Error('Integration tests require embedded PostgreSQL on Windows')
 const [dbPort,apiPort,webPort]=await getPorts()
 const root=mkdtempSync(join(tmpdir(),'yc-regression-'))
 const uploads=join(root,'uploads')
 let api,web
 try{
  for(const key of Object.keys(process.env))if(/^(YC_|PG)/i.test(key))delete process.env[key]
  Object.assign(process.env,{YC_ENV:'development',YC_DATA_DIR:root,YC_UPLOAD_DIR:uploads,
   YC_DB_MODE:'embedded',YC_API_HOST:'127.0.0.1',YC_API_PORT:apiPort,YC_WEB_PORT:webPort,YC_DB_PORT:dbPort})
  if(process.argv.includes('--without-ffmpeg'))process.env.YC_FFMPEG=join(root,'absent-ffmpeg')
  const cfg=require('../server/config.cjs').loadConfig()
  assert.ok(cfg.embedded&&cfg.root===root&&cfg.uploads===uploads)
  postgres('start')
  const checkRoles=process.argv.includes('--roles-only')?await require('../server/verify-roles.cjs')(cfg):null
  api=spawn(node,['server/dist/server/main.js'],{stdio:'inherit',windowsHide:true})
  await ready(api,'http://127.0.0.1:'+apiPort)
  if(process.argv.includes('--db-recovery'))return await databaseRecovery(cfg,api)
  if(process.argv.includes('--catalog-capacity'))return await require('./catalog-capacity.cjs')(root,api)
  if(checkRoles){await checkRoles();return}
  run('scripts/monitor.cjs')
  const {preview}=await import('vite')
  web=await preview()
  const base=cfg.origins[0]
  assert.equal(web.httpServer.address().port,Number(webPort))
  await ready(api,base)
  const verify=spawn(node,['server/verify.cjs'],{stdio:'inherit',windowsHide:true,timeout:90000})
  assert.equal((await once(verify,'exit'))[0],0,'verify.cjs')
  if(process.argv.includes('--api-only'))return
  await browser('check-site-status',base)
  await browser('check-shared-ui',base)
  await browser('check-analytics-browser',base)
  await browser('check-home-loading',base)
  // Deliberately break only the temporary upload directory and verify recovery.
  renameSync(uploads,uploads+'.offline')
  const failure=await fetch(base+'/api/health')
  assert.equal(failure.status,503)
  assert.deepEqual(await failure.json(),{ok:false,database:true,storage:false})
  assert.throws(()=>run('scripts/monitor.cjs'),{status:1})
  renameSync(uploads+'.offline',uploads)
  run('scripts/monitor.cjs')
 }finally{
  if(web)web.httpServer.close()
  if(api?.pid&&api.exitCode===null){const closed=once(api,'exit');api.kill();await closed}
  if(existsSync(join(root,'postgres17','postmaster.pid')))postgres('stop')
  assert.ok(resolve(root)===root&&dirname(root)===resolve(tmpdir())&&/^yc-regression-[a-zA-Z0-9]{6}$/.test(basename(root)))
  rmSync(root,{recursive:true,force:true,maxRetries:5,retryDelay:200})
 }
 run('server/verify-backups.cjs')
}
main().catch(error=>{console.error(error);process.exitCode=1})
