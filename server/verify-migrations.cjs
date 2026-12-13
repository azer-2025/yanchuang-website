// Windows only; never run against an existing data directory or external DB.
const fs=require('node:fs')
const path=require('node:path')
const os=require('node:os')
const assert=require('node:assert/strict')
const {execFileSync}=require('node:child_process')
const root=fs.mkdtempSync(path.join(os.tmpdir(),'yc-migration-test-'))
const port=58347
Object.assign(process.env,{YC_ENV:'development',YC_DATA_DIR:root,YC_UPLOAD_DIR:path.join(root,'uploads'),
 YC_DB_MODE:'embedded',YC_DB_SSL:'false',YC_DB_PORT:String(port)})
for(const mod of ['./config.cjs','./dist/server/config.cjs']){
 const cfg=require(mod).loadConfig()
 assert.ok(cfg.embedded&&cfg.root===root&&cfg.uploads===path.join(root,'uploads')&&
  cfg.db.host==='127.0.0.1'&&cfg.db.port===port)
}
function postgres(action){
 execFileSync(process.execPath,[path.join(__dirname,'postgres.cjs'),action],{stdio:'inherit',windowsHide:true})
}
async function run(){
 let pool
 try{
  postgres('start')
  const {migrate,revisions,migrationStatus}=require('./dist/server/migrations')
  const store=require('./dist/server/store')
  pool=store.pool
  const tx=store.transaction
  assert.ok((await tx(db=>migrationStatus(db))).every(s=>!s.applied))
  await Promise.all([store.init(),store.init(),store.init()])
  const first=await tx(db=>migrationStatus(db))
  assert.ok(first.every(s=>s.applied&&s.installed))
  const snapshot=await store.read(true)
  await store.init()
  assert.deepEqual(await tx(db=>migrationStatus(db)),first)
  assert.deepEqual(await store.read(true),snapshot)
  execFileSync(process.execPath,[path.join(__dirname,'dist/server/migrationStatus.js')],{stdio:'inherit'})

  // Reproduce the older two-entry ledger and a non-default site in an isolated schema.
  await tx(async db=>{
   await db.query('CREATE SCHEMA legacy; SET LOCAL search_path=legacy')
   await revisions[0].up(db)
   await db.query("INSERT INTO admins(name,digest) VALUES ('legacy','fixture')")
   const {cases,...settings}=snapshot.data
   await db.query('INSERT INTO site VALUES (1,42,$1)',[settings])
   await db.query(`INSERT INTO projects(id,position,content)
    SELECT item->>'id',pos,item FROM jsonb_array_elements($1::jsonb) WITH ORDINALITY AS t(item,pos)`,[JSON.stringify(cases)])
   await revisions[1].up(db)
   await db.query('SET CONSTRAINTS ALL IMMEDIATE')
   await revisions[2].up(db)
   await db.query(`CREATE TABLE schema_migrations(name text PRIMARY KEY,installed timestamptz DEFAULT now());
    INSERT INTO schema_migrations VALUES ('project-catalog-v1','2020-01-01'),('project-search-v1','2020-01-02')`)
   const before=await store.read(true,db)
   const old=(await db.query('SELECT * FROM schema_migrations ORDER BY name')).rows
   await migrate(db,async()=>{})
   assert.deepEqual(await store.read(true,db),before)
   assert.deepEqual((await db.query("SELECT * FROM schema_migrations WHERE name LIKE 'project-%' ORDER BY name")).rows,old)
   assert.equal((await db.query('SELECT digest FROM admins')).rows[0].digest,'fixture')
  })
  const bad=[...revisions,{name:'test-ddl',up:async db=>{await db.query('CREATE TABLE test_ddl(id int)')}},
   {name:'test-error',up:async()=>{throw Error('simulated failure')}}]
  await assert.rejects(tx(db=>migrate(db,async()=>{},bad)),/simulated failure/)
  assert.equal((await pool.query("SELECT to_regclass('test_ddl') AS relation")).rows[0].relation,null)
  assert.deepEqual(await tx(db=>migrationStatus(db)),first)
  await assert.rejects(tx(async db=>{
   await db.query("INSERT INTO schema_migrations(name) VALUES ('future')")
   await migrate(db,async()=>{})
  }),/Unknown database revision/)
  await assert.rejects(tx(db=>migrationStatus(db,[...revisions,revisions[0]])),/Duplicate migration/)
  console.log('Migration checks passed')
 }finally{
  if(pool)await pool.end()
  if(fs.existsSync(path.join(root,'postgres17','postmaster.pid')))postgres('stop')
  if(!fs.existsSync(path.join(root,'postgres17','postmaster.pid'))&&path.dirname(root)===os.tmpdir()&&path.basename(root).startsWith('yc-migration-test-'))
   fs.rmSync(root,{recursive:true,maxRetries:3})
 }
}
run().catch(error=>{console.error(error);process.exitCode=1})
