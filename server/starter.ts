import {constants} from 'node:fs'
import {copyFile} from 'node:fs/promises'
import {join} from 'node:path'
import type {PoolClient} from 'pg'
import {findBackups,loadBackup,verifyFile} from './backupIntegrity'

// The local launcher runs from the repository root. Only the core tables exist here.
export async function installStarter(db:PoolClient,uploads:string){
 const folder=join(process.cwd(),'server','starter')
 const packs=await findBackups(folder)
 if(packs.length!==1||packs[0].kind!=='manual')throw Error('请检查 server/starter 官网数据包')
 const {id}=packs[0]
 const {data,media}=await loadBackup(folder,id)
 for(const item of media){
  const source=join(folder,id,'uploads',item.id)
  const dest=join(uploads,item.id)
  await verifyFile(source,item)
  try{await copyFile(source,dest,constants.COPYFILE_EXCL)}
  catch(error){if((error as NodeJS.ErrnoException).code!=='EEXIST')throw error}
  await verifyFile(dest,item)
  await db.query('INSERT INTO media(id,name,mime,bytes,created) VALUES ($1,$2,$3,$4,$5)',
   [item.id,item.name,item.mime,item.bytes,item.created])
 }
 return data
}
