import {Controller,Get,Header,ServiceUnavailableException} from '@nestjs/common'
import {access,stat,statfs} from 'node:fs/promises'
import {constants} from 'node:fs'
import {config,pool,files} from './store'

async function uploadsReady(){
 await access(files,constants.R_OK|constants.W_OK|constants.X_OK)
 if(!(await stat(files)).isDirectory())return false
 const disk=await statfs(files,{bigint:true})
 // Use space available to this process, never blocks reserved for root.
 // Windows and some other filesystems report no inode accounting (files=0).
 return disk.bsize>0n&&disk.bavail>0n&&disk.bavail<=disk.blocks&&
  disk.bavail*disk.bsize>=BigInt(config.healthMinFreeMiB)*1024n*1024n&&
  (disk.files===0n||disk.ffree>0n)
}

async function databaseReady(){
 // A readable standby or SELECT-only role cannot save settings or accept media.
 // Probe without a write transaction, row locks or a synthetic content change.
 const query={text:`SELECT NOT pg_is_in_recovery()
  AND current_setting('transaction_read_only')='off'
  AND has_table_privilege('site','UPDATE')
  AND has_table_privilege('media','INSERT') AS writable
  FROM site WHERE id=1`,query_timeout:2000}
 const result=await pool.query(query)
 return result.rowCount===1&&result.rows[0]?.writable===true
}

async function check(){
 const [database,storage]=await Promise.allSettled([databaseReady(),uploadsReady()])
 const db=database.status==='fulfilled'&&database.value
 const media=storage.status==='fulfilled'&&storage.value
 return {ok:db&&media,database:db,storage:media}
}

// Share concurrent probes so a slow database cannot consume the connection pool.
let pending:ReturnType<typeof check>|undefined
@Controller('api')
export class HealthController{
 @Get('health')
 @Header('Cache-Control','no-store')
 async health(){
  pending??=check().finally(()=>{pending=undefined})
  let timer:NodeJS.Timeout|undefined
  try{
   const state=await Promise.race([pending,new Promise<never>((_,reject)=>{
    timer=setTimeout(()=>reject(new ServiceUnavailableException({ok:false,timeout:true})),3000)
   })])
   if(!state.ok)throw new ServiceUnavailableException(state)
   return state
  }finally{clearTimeout(timer)}
 }
}
