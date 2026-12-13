import {ServiceUnavailableException} from '@nestjs/common'
import {DatabaseError,Pool,type PoolClient,type PoolConfig} from 'pg'

export class CommitOutcomeUnknown extends ServiceUnavailableException{
 constructor(){super('暂时无法确认操作结果。请先刷新核对，避免重复提交。')}
}

// Only explicit constraint/rollback responses prove rejection. In particular
// 40003 (statement completion unknown) and 08007 are not proof of rollback.
function rejectedCommit(error:unknown){
 return error instanceof DatabaseError&&error.severity==='ERROR'&&
  /^(?:23[A-Z0-9]{3}|40000|40001|40002|40P01)$/.test(error.code??'')
}

export function createDatabase(options:PoolConfig){
 const pool=new Pool(options)
 const disconnected=new WeakMap<PoolClient,Error>()
 let nextWarning=0
 function warn(){
  const now=Date.now()
  if(now<nextWarning)return
  nextWarning=now+60_000
  console.error('数据库连接异常，连接已弃用')
 }

 // pg reports idle errors on the pool, but removes its idle listener during
 // checkout. Install once per physical client, not once per transaction.
 pool.on('error',warn)
 pool.on('connect',client=>client.on('error',error=>{
  if(!disconnected.has(client))disconnected.set(client,error)
  warn()
 }))

 async function transaction<T>(work:(db:PoolClient)=>Promise<T>){
  const db=await pool.connect()
  let committing=false
  function checkConnection(){
   const error=disconnected.get(db)
   if(error)throw error
  }
  try{
   checkConnection()
   await db.query('BEGIN')
   checkConnection()
   const value=await work(db)
   checkConnection()
   committing=true
   const outcome=await db.query('COMMIT')
   if(outcome?.command==='ROLLBACK'){
    committing=false
    throw Error('数据库已回滚事务')
   }
   if(outcome?.command!=='COMMIT')throw Error('Commit not acknowledged')
   return value
  }catch(error){
   // ROLLBACK on a fresh/idle session cannot establish whether COMMIT won.
   // Discard this client and never replay the transaction or its side effects.
   if(committing&&!rejectedCommit(error)){
    if(!disconnected.has(db))disconnected.set(db,error instanceof Error?error:Error('Commit failed'))
    warn()
    throw new CommitOutcomeUnknown()
   }
   // Never replay work or mask its error if rollback itself fails.
   if(!disconnected.has(db)){
    try{await db.query('ROLLBACK')}
    catch(failure){
     disconnected.set(db,failure instanceof Error?failure:Error('Rollback failed'))
     warn()
    }
   }
   throw error
  }finally{
   // A release hook failure must never turn a confirmed or uncertain commit
   // into an apparent rollback that triggers destructive compensation.
   try{db.release(disconnected.get(db))}catch{warn()}
  }
 }
 return {pool,transaction}
}
