import {Controller,Get,Header,ServiceUnavailableException} from '@nestjs/common'
import {access,stat} from 'node:fs/promises'
import {constants} from 'node:fs'
import {pool,files} from './store'

async function check(){
 const query={text:'SELECT 1 FROM site WHERE id=1',query_timeout:2000}
 const [database,storage]=await Promise.allSettled([
  pool.query(query)
   .then(result=>result.rowCount===1),
  access(files,constants.R_OK|constants.W_OK).then(()=>stat(files)).then(info=>info.isDirectory())
 ])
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
