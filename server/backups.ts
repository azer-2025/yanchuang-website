import {audit,system,type Actor} from './audit'
import {BadRequestException,ConflictException} from '@nestjs/common'
import {randomUUID} from 'node:crypto'
import {mkdir,writeFile,rename,rm,link,copyFile} from 'node:fs/promises'
import {join} from 'node:path'
import type {PoolClient} from 'pg'
import {z} from 'zod'
import {root,files,pool,storage,transaction,read,saveWithin} from './store'
import {CommitOutcomeUnknown} from './database'
import {check,snapshot,referenced} from './content'
import {digest,findBackups,invalid,loadBackup,verifyFile,verifySize,type Entry} from './backupIntegrity'

const folder=join(root,'backups')
const retention=14
const day=86400000
let failure=false
// Advisory, per-process negative cache for the list only. Never trust it on restore.
const incomplete=new Set<string>()
async function directories(){
 await mkdir(folder,{recursive:true,mode:0o700})
 return findBackups(folder)
}
// Only in the automatic job. Check one snapshot serially, without streaming
// potentially 200 MiB per file every hour. Capture and restore still hash bytes.
async function checkAuto(id:string){
 const deadline=performance.now()+30000
 const {media}=await loadBackup(folder,id)
 for(const item of media){
  if(performance.now()>deadline)throw Error('自动备份检查超时')
  await verifySize(join(folder,id,'uploads',item.id),item)
 }
 incomplete.delete(id)
}
export async function listBackups(){
 const copies=[]
 for(const entry of await directories()){
  try{
   if(incomplete.has(entry.id))invalid()
   const record=await loadBackup(folder,entry.id)
   copies.push({...entry,revision:record.revision,projects:record.data.cases.length,files:record.media.length})
  }catch{copies.push({...entry,invalid:true})}
 }
 const history=(await pool.query(`SELECT revision, saved, coalesce(jsonb_array_length(content->'cases'),(content->>'count')::int) AS projects
  FROM history ORDER BY revision DESC LIMIT 50`)).rows
 return {copies,history,retention,failure}
}

// One writer per database, including command-line exports and other server instances.
function exclusive<T>(work:(db:PoolClient)=>Promise<T>){
 return transaction(async db=>{
  if(!(await db.query('SELECT pg_try_advisory_xact_lock(763211,1) AS locked')).rows[0].locked)
   throw new ConflictException('正在备份或恢复，请稍后重试。')
  return work(db)
 })
}
type Kind='auto'|'manual'|'before'
async function capture(db:PoolClient,kind:Kind){
 const current=await read(true,db)
 const items:Entry[]=(await db.query('SELECT * FROM media ORDER BY created')).rows
 const id=kind+'-'+new Date().toISOString().replace(/[:.]/g,'-')
 const staging=join(folder,'.pending-'+randomUUID())
 await mkdir(join(staging,'uploads'),{recursive:true,mode:0o700})
 try{
  for(const item of items){
   const path=join(staging,'uploads',item.id)
   await storage.exportTo(item.id,path)
   item.sha256=await verifyFile(path,item)
  }
  // Bind the automatic recovery point to the checksummed manifest, not copy dates.
  const json=JSON.stringify({...current,media:items,...(kind==='auto'?{snapshotId:id}:{})})
  await writeFile(join(staging,'content.json'),json,{flush:true})
  await writeFile(join(staging,'sha256'),digest(json),{flush:true})
  await rename(staging,join(folder,id))
  return {id,projects:current.data.cases.length,files:items.length}
 }finally{await rm(staging,{recursive:true,force:true})}
}
export function createBackup(kind:'auto'|'manual',who:Actor=system){
 return exclusive(async db=>{
  if(kind==='manual'){
   const result=await capture(db,kind)
   await audit(db,who,'backup','手动备份',result.id)
   return result
  }
  const now=Date.now()
  const previous=(await directories()).filter(e=>e.kind==='auto'&&e.at<=now)
  const recent=previous[0]&&now-previous[0].at<day
  if(recent){
   const id=previous[0].id
   try{await checkAuto(id);return null}catch(error){
    // Access errors and timeouts are not proof of damage: report and retry,
    // rather than generating another full copy every hour.
    if(!(error instanceof BadRequestException||error instanceof SyntaxError||error instanceof z.ZodError||
      ['ENOENT','ENOTDIR','EISDIR'].includes((error as NodeJS.ErrnoException)?.code??'')))throw error
    incomplete.add(id)
    if(incomplete.size>retention)incomplete.delete(incomplete.values().next().value!)
    console.warn('最近的自动备份不完整，正在重新备份')
    await audit(db,who,'backup','自动备份校验失败',id,false)
   }
  }
  const result=await capture(db,'auto')
  await checkAuto(result.id)
  await audit(db,who,'backup','自动备份',result.id)
  // Preserve older recovery points on a repair run. Normal daily retention
  // resumes only after a successful, newly verified daily snapshot.
  if(recent)return result
  for(const old of previous.slice(retention-1)){
   await rm(join(folder,old.id),{recursive:true})
  }
  return result
 })
}
export function startBackups(){
 const run=async()=>{
  try{await createBackup('auto');failure=false}
  catch{
   failure=true
   const message='自动备份未完成，请检查存储空间、文件权限和数据库状态'
   console.error(message)
   await audit(pool,system,'backup','自动备份失败',message,false).catch(()=>{})
  }
 }
 void run()
 setInterval(run,60*60*1000).unref()
}

// UUID media are immutable. Repair missing files without replacing any existing bytes.
// A rollback can leave an unindexed file, never a public reference to a partial copy.
async function repair(id:string,items:Entry[]){
 const dir=join(folder,id,'uploads')
 const missing:Entry[]=[]
 for(const item of items){
  const hash=await verifyFile(join(dir,item.id),item)
  item.sha256=hash
  if(await storage.exists(item.id)){
   await verifyFile(join(files,item.id),item)
  }else missing.push(item)
 }
 for(const item of missing){
  const temp=join(files,'.restore-'+randomUUID())
  try{
   await copyFile(join(dir,item.id),temp)
   await verifyFile(temp,item)
   await link(temp,join(files,item.id))
  }finally{await rm(temp,{force:true})}
 }
}
// New edits store inverse changes; old full snapshots remain valid checkpoints.
async function historyAt(db:PoolClient,revision:number,current:number){
 const rows=(await db.query('SELECT revision,content FROM history WHERE revision>=$1 ORDER BY revision DESC',[revision])).rows
 let data=(await read(true,db)).data
 for(const row of rows){
  if(row.revision!==--current)invalid()
  const entry=row.content
  if(entry.delta==='project'){
   data.cases=data.cases.filter(c=>c.id!==entry.id)
   if(entry.previous)data.cases.splice(entry.index,0,entry.previous)
  }else if(entry.delta==='inserted'){
   const added=new Set<string>(entry.ids)
   data.cases=data.cases.filter(item=>!added.has(item.id))
  }else if(entry.delta==='statuses'){
   const old=new Map<string,{id:string;status:'draft'|'published';updated:string}>()
   for(const item of entry.previous)old.set(item.id,item)
   data.cases=data.cases.map(item=>old.has(item.id)?{...item,...old.get(item.id)}:item)
  }else if(entry.delta==='settings')data={...entry.previous,cases:data.cases}
  else data=entry
  if(row.revision===revision)return snapshot.parse(data)
 }
 return invalid()
}
export function restore(id:string,revision:number,who:Actor=system){
 return exclusive(async db=>{
  const current=await db.query('SELECT revision FROM site WHERE id=1 FOR UPDATE')
  if(current.rows[0].revision!==revision)throw new ConflictException('内容已更新，请刷新后重新选择恢复点。')
  const version=/^history-([1-9]\d{0,9})$/.exec(id)
  const target=version
   ? {data:await historyAt(db,Number(version[1]),revision),media:[]}
   : await loadBackup(folder,id)
  check(target.data)
  if(!version)await repair(id,target.media)
  await capture(db,'before')
  for(const m of target.media){
   await db.query(`INSERT INTO media(id,name,mime,bytes,created,sha256,trashed_at,width,height) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)
    ON CONFLICT(id) DO UPDATE SET sha256=excluded.sha256,trashed_at=excluded.trashed_at`,[m.id,m.name,m.mime,m.bytes,m.created,m.sha256,m.trashed_at??null,m.width??null,m.height??null])
  }
  // A history entry can reference a file which has since been moved to trash.
  const needed=referenced(target.data).map(m=>m.id)
  if(needed.length)await db.query('UPDATE media SET trashed_at=NULL WHERE id=ANY($1::uuid[])',[needed])
  const result=await saveWithin(db,target.data,revision)
  await audit(db,who,'backup','恢复数据',id+' → 版本 '+result.revision)
  return result
 }).catch(error=>{
  if(error instanceof ConflictException||error instanceof CommitOutcomeUnknown)throw error
  console.error('恢复失败',error)
  throw new BadRequestException('恢复未完成，请检查备份完整性、素材和磁盘空间。网站内容未改动。')
 })
}
