import {readFileSync} from 'node:fs'
import {join} from 'node:path'
import {createDatabase} from './database'
import {loadConfig} from './config.cjs'
import {migrationStatus} from './migrations'

async function status(){
 const {db,root}=loadConfig()
 const {pool}=createDatabase({...db,password:db.password??readFileSync(join(root,'app.key'),'utf8').trim(),connectionTimeoutMillis:5000})
 try{
  const client=await pool.connect()
  try{
   await client.query('BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY')
   console.table(await migrationStatus(client))
   await client.query('COMMIT')
  }finally{client.release(true)}
 }finally{await pool.end()}
}
status().catch(error=>{console.error(error.message);process.exitCode=1})
