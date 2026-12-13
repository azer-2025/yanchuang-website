// Exercise the installed pg-pool lifecycle; no sockets or application config.
const {test}=require('node:test')
const assert=require('node:assert/strict')
const {EventEmitter}=require('node:events')
const {DatabaseError}=require('pg')
const {createDatabase,CommitOutcomeUnknown}=require('./dist/server/database')

class Client extends EventEmitter{
 _queryable=true
 statements=[]
 failures=new Map()
 connect(done){queueMicrotask(done)}
 end(done){queueMicrotask(done)}
 query(sql,values,done){
  this.statements.push(sql)
  const error=this.failures.get(sql)
  if(done)return queueMicrotask(()=>done(error,sql))
  return error?Promise.reject(error):Promise.resolve(sql==='COMMIT'?{command:sql}:sql)
 }
}
function fixture(t){
 const warnings=t.mock.method(console,'error',()=>{})
 const {pool,transaction}=createDatabase({Client,max:1,idleTimeoutMillis:0})
 const releases=[]
 pool.on('release',error=>releases.push(error))
 t.after(()=>pool.end())
 return {pool,transaction,releases,warnings}
}
const warning=['数据库连接异常，连接已弃用']

test('an idle disconnect evicts the socket; repeated checkouts do not stack listeners',async t=>{
 const {pool,transaction,warnings}=fixture(t)
 const idle=await pool.connect()
 idle.release()
 assert.equal(pool.listenerCount('error'),1)
 for(let i=0;i<20;i++)await transaction(async db=>{
  assert.equal(db,idle)
  assert.equal(db.listenerCount('error'),1)
 })
 idle.emit('error',Error('private host and credentials'))
 assert.equal(pool.totalCount,0)
 assert.deepEqual(warnings.mock.calls.map(c=>c.arguments),[warning])
 assert.equal(await pool.query('next'),'next')
})

test('disconnect between statements rejects once, skips commit and discards the client',async t=>{
 const {pool,transaction,releases,warnings}=fixture(t)
 const lost=Error('private connection info')
 const work=t.mock.fn(async db=>{
  db.emit('error',lost)
  db.emit('error',Error('later socket error'))
  assert.deepEqual(db.statements,['BEGIN'])
 })
 await assert.rejects(transaction(work),error=>error===lost)
 assert.equal(work.mock.callCount(),1)
 assert.deepEqual(work.mock.calls[0].arguments[0].statements,['BEGIN'])
 assert.deepEqual(releases,[lost])
 assert.equal(pool.totalCount,0)
 assert.deepEqual(warnings.mock.calls.map(c=>c.arguments),[warning])
 assert.equal(await transaction(db=>db.query('recovered')),'recovered')
})

test('idle and checked-out disconnects share one fixed warning per minute',async t=>{
 const {pool,transaction,warnings}=fixture(t)
 let now=100
 t.mock.method(Date,'now',()=>now)
 const fail=async db=>db.emit('error',Error('private socket details'))
 await assert.rejects(transaction(fail))
 now+=59_999
 const idle=await pool.connect()
 idle.release()
 idle.emit('error',Error('sensitive SQL'))
 assert.equal(warnings.mock.callCount(),1)
 now++
 await assert.rejects(transaction(fail))
 assert.deepEqual(warnings.mock.calls.map(c=>c.arguments),[warning,warning])
})

test('rollback preserves query errors; failed rollback discards the connection',async t=>{
 const {pool,transaction,releases,warnings}=fixture(t)
 const original=Error('original SQL failure'),rollback=Error('rollback failure')
 const db=await pool.connect()
 db.failures.set('write',original)
 db.release()
 const write=()=>transaction(client=>client.query('write'))
 await assert.rejects(write(),error=>error===original)
 assert.deepEqual(db.statements,['BEGIN','write','ROLLBACK'])
 assert.equal(pool.idleCount,1)
 assert.equal(warnings.mock.callCount(),0)
 db.failures.set('ROLLBACK',rollback)
 await assert.rejects(write(),error=>error===original)
 assert.equal(releases.at(-1),rollback)
 assert.equal(pool.totalCount,0)
 assert.deepEqual(warnings.mock.calls.map(c=>c.arguments),[warning])
})

test('plain pool query errors still reject without replay or warning',async t=>{
 const {pool,warnings}=fixture(t)
 const db=await pool.connect()
 const original=Error('ordinary query failure')
 db.failures.set('read',original)
 db.release()
 await assert.rejects(pool.query('read'),error=>error===original)
 assert.deepEqual(db.statements,['read'])
 assert.equal(warnings.mock.callCount(),0)
})

test('an in-flight pool query rejects and releases just once even with a late callback',async t=>{
 const {pool,releases}=fixture(t)
 const db=await pool.connect()
 const lost=Error('socket lost')
 db.query=t.mock.fn((sql,values,done)=>{
  db.emit('error',lost)
  done(Error('query callback after disconnect'))
 })
 db.release()
 await assert.rejects(pool.query('pending'),error=>error===lost)
 assert.equal(db.query.mock.callCount(),1)
 assert.deepEqual(releases,[undefined,lost])
 assert.equal(pool.totalCount,0)
})

test('lost COMMIT response does not trigger a second write or imply success',async t=>{
 const {pool,transaction}=fixture(t)
 const db=await pool.connect()
 const lost=Error('socket lost'),unknown=Error('commit result unknown')
 db.failures.set('COMMIT',unknown)
 db.query=function(sql){
  if(sql==='COMMIT')this.emit('error',lost)
  return Client.prototype.query.call(this,sql)
 }
 db.release()
 await assert.rejects(transaction(client=>client.query('write')),CommitOutcomeUnknown)
 assert.deepEqual(db.statements,['BEGIN','write','COMMIT'])
 assert.equal(pool.totalCount,0)
})

test('unknown SQLSTATEs and disconnects never authorize rollback compensation',async t=>{
 const {pool,transaction}=fixture(t)
 for(const code of ['40003','08007','57P01']){
  const db=await pool.connect()
  db.failures.set('COMMIT',Object.assign(new DatabaseError('private',10,'error'),{code,severity:'ERROR'}))
  db.release()
  await assert.rejects(transaction(client=>client.query('write')),CommitOutcomeUnknown)
  assert.deepEqual(db.statements,['BEGIN','write','COMMIT'])
  assert.equal(pool.totalCount,0)
 }
})

test('a missing command tag is not a commit acknowledgement',async t=>{
 const {pool,transaction}=fixture(t)
 const db=await pool.connect()
 db.release()
 db.query=async()=>({command:null})
 await assert.rejects(transaction(async()=>true),CommitOutcomeUnknown)
 assert.equal(pool.totalCount,0)
})

test('a definite rollback is not success; a failed release cannot turn success into rollback',async t=>{
 const {pool,transaction}=fixture(t)
 const db=await pool.connect()
 db.release()
 db.query=async sql=>({command:sql==='COMMIT'?'ROLLBACK':sql})
 await assert.rejects(transaction(async()=>true),/已回滚/)
 db.query=Client.prototype.query
 assert.equal(await transaction(async client=>{
  const release=client.release
  client.release=error=>{release(error);throw Error('observer failure')}
  return true
 }),true)
})
