// Run after build:server. Never load the real store or connect to a user's DB.
const {test}=require('node:test')
const assert=require('node:assert/strict')
const fs=require('node:fs/promises')
const {join}=require('node:path')
const {tmpdir}=require('node:os')
const {loadConfig}=require('./dist/server/config.cjs')

const healthy={ok:true,database:true,storage:true}
const writer={rowCount:1,rows:[{writable:true}]}
const disk={bsize:4096n,blocks:1048576n,bfree:524288n,bavail:131072n,files:0n,ffree:0n}
const configuration=value=>loadConfig('development',{LOCALAPPDATA:tmpdir(),YC_HEALTH_MIN_FREE_MIB:value})

async function fixture(t){
 const files=await fs.mkdtemp(join(tmpdir(),'yc-health-'))
 t.after(()=>fs.rmdir(files)) // also proves the probe left no test files
 const pool={query:t.mock.fn(async()=>writer)}
 const config=configuration()
 const store=require.resolve('./dist/server/store'),health=require.resolve('./dist/server/health')
 assert.ok(!require.cache[store]&&!require.cache[health])
 require.cache[store]={loaded:true,exports:{config,pool,files}}
 t.after(()=>{delete require.cache[store];delete require.cache[health]})
 const state={disk}
 const stats=t.mock.method(fs,'statfs',async()=>state.disk)
 const controller=new (require(health).HealthController)()
 return {files,config,pool,state,stats,probe:()=>controller.health()}
}

async function unavailable(probe,failed){
 await assert.rejects(probe(),error=>{
  assert.equal(error.getStatus(),503)
  assert.deepEqual(error.getResponse(),{...healthy,ok:false,...failed})
  return true
 })
}

test('upload reserve has a bounded whole-MiB default and rejects malformed overrides',()=>{
 assert.equal(configuration().healthMinFreeMiB,512)
 for(const valid of ['256','768','1048576'])
  assert.equal(configuration(valid).healthMinFreeMiB,Number(valid))
 for(const invalid of ['','0','-1','255','512.1','0x200','1e3',' 512','1048577','Infinity'])
  assert.throws(()=>configuration(invalid),/YC_HEALTH_MIN_FREE_MIB/)
})

test('one bounded, read-only probe is shared by concurrent requests',async t=>{
 const {pool,files,stats,probe}=await fixture(t)
 assert.deepEqual(await Promise.all([probe(),probe()]),[healthy,healthy])
 assert.equal(pool.query.mock.callCount(),1)
 assert.equal(stats.mock.callCount(),1)
 assert.deepEqual(stats.mock.calls[0].arguments,[files,{bigint:true}])
 const {text,query_timeout}=pool.query.mock.calls[0].arguments[0]
 assert.equal(query_timeout,2000)
 assert.match(text,/^SELECT NOT pg_is_in_recovery\(\)/)
 assert.match(text,/current_setting\('transaction_read_only'\)='off'/)
 assert.match(text,/has_table_privilege\('site','UPDATE'\)/)
 assert.match(text,/has_table_privilege\('media','INSERT'\)/)
 assert.match(text,/FROM site WHERE id=1$/)
})

test('read-only, absent or ambiguous writer state fails closed and recovers',async t=>{
 const {pool,probe}=await fixture(t)
 for(const result of [{rowCount:0,rows:[]},{rowCount:1,rows:[{}]},
  {rowCount:1,rows:[{writable:false}]},{rowCount:1,rows:[{writable:'true'}]}]){
  pool.query.mock.mockImplementationOnce(async()=>result)
  await unavailable(probe,{database:false})
 }
 assert.deepEqual(await probe(),healthy)
})

test('reserved, exhausted or unknown space and exhausted inodes cannot report ready',async t=>{
 const {config,state,probe}=await fixture(t)
 assert.deepEqual(await probe(),healthy) // exactly 512 MiB; Windows has no inode accounting
 for(const change of [{bavail:0n},{bavail:disk.bavail-1n},{bsize:0n},{bavail:disk.blocks+1n},
  {files:1200n,ffree:0n}]){
  state.disk={...disk,...change}
  await unavailable(probe,{storage:false})
 }
 state.disk={...disk,files:1200n,ffree:1n}
 config.healthMinFreeMiB=513
 await unavailable(probe,{storage:false})
 config.healthMinFreeMiB=512
 assert.deepEqual(await probe(),healthy)
})

test('filesystem and database failures stay independent without disclosing details',async t=>{
 const {stats,pool,probe}=await fixture(t)
 const fail=async()=>{throw Error('sensitive path, bytes or database detail')}
 stats.mock.mockImplementationOnce(fail)
 await unavailable(probe,{storage:false})
 pool.query.mock.mockImplementationOnce(fail)
 stats.mock.mockImplementationOnce(fail)
 await unavailable(probe,{database:false,storage:false})
 assert.deepEqual(await probe(),healthy)
})
