import {Pool,type PoolClient,type PoolConfig} from 'pg'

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
   await db.query('COMMIT')
   return value
  }catch(error){
   // Never replay work or mask its error if rollback itself fails.
   if(!disconnected.has(db)){
    try{await db.query('ROLLBACK')}
    catch(failure){
     disconnected.set(db,failure instanceof Error?failure:Error('Rollback failed'))
     warn()
    }
   }
   throw error
  }finally{db.release(disconnected.get(db))}
 }
 return {pool,transaction}
}
