import {audit,system,type Actor} from './audit'
import {BadRequestException,ConflictException} from '@nestjs/common'
import {createHash,randomUUID} from 'node:crypto'
import {hashFile} from './storage'
import {mkdir,writeFile,readFile,readdir,rename,rm,lstat,link,copyFile} from 'node:fs/promises'
import {join} from 'node:path'
import type {PoolClient} from 'pg'
import {z} from 'zod'
import {root,files,pool,storage,transaction,read,saveWithin} from './store'
import {check,snapshot,referenced} from './content'
import {detect} from './detect'

const folder=join(root,'backups')
const valid=/^(?:(auto|manual|before)-)?(\d{4}-\d\d-\d\dT\d\d-\d\d-\d\d-\d{3}Z)$/
const retention=14
const day=86400000
let failure=false
const media=z.object({
 id:z.uuid(),name:z.string().max(220),mime:z.enum(['image/png','image/jpeg','image/webp','video/mp4','video/webm']),
 bytes:z.number().int().positive().max(200*1024*1024),created:z.coerce.date(),
 width:z.number().int().positive().nullish(),height:z.number().int().positive().nullish(),
 trashed_at:z.coerce.date().nullish(),sha256:z.string().regex(/^[a-f0-9]{64}$/).optional()
})
const backup=z.object({revision:z.number().int().positive(),data:snapshot,media:z.array(media)})
type Entry=z.infer<typeof media>
const digest=(data:Buffer|string)=>createHash('sha256').update(data).digest('hex')
function invalid():never{throw new BadRequestException('备份不完整或未通过校验，请检查文件后再试。')}
async function verifyFile(path:string,item:Entry){
 const info=await lstat(path)
 if(!info.isFile()||info.size!==item.bytes||await detect(path)!==item.mime)invalid()
 const hash=await hashFile(path)
 if(item.sha256&&item.sha256!==hash)invalid()
 return hash
}
async function directories(){
 await mkdir(folder,{recursive:true,mode:0o700})
 return (await readdir(folder,{withFileTypes:true})).flatMap(f=>{
  const match=valid.exec(f.name)
  if(!match||!f.isDirectory())return []
  const at=Date.parse(match[2].replace(/T(\d\d)-(\d\d)-(\d\d)-/,'T$1:$2:$3.'))
  return Number.isFinite(at)?[{id:f.name,kind:match[1]||'legacy',at}]:[]
 }).sort((a,b)=>b.at-a.at)
}
async function load(id:string){
 if(!valid.test(id))invalid()
 const dir=join(folder,id)
 if(!(await lstat(dir)).isDirectory()||!(await lstat(join(dir,'uploads'))).isDirectory())invalid()
 const raw=await readFile(join(dir,'content.json'))
 if(valid.exec(id)?.[1]&&digest(raw)!==await readFile(join(dir,'sha256'),'utf8'))invalid()
 const record=backup.parse(JSON.parse(raw.toString()))
 check(record.data)
 if(new Set(record.media.map(m=>m.id)).size!==record.media.length)invalid()
 if(valid.exec(id)?.[1]&&record.media.some(m=>!m.sha256))invalid()
 for(const ref of referenced(record.data)){
  if(ref.src!=='/api/files/'+ref.id||!record.media.some(m=>m.id===ref.id&&m.mime.startsWith(ref.kind+'/')))invalid()
 }
 return record
}
export async function listBackups(){
 const copies=[]
 for(const entry of await directories()){
  try{
   const record=await load(entry.id)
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
  const json=JSON.stringify({...current,media:items})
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
  const previous=(await directories()).filter(e=>e.kind==='auto')
  if(previous.length&&Date.now()-previous[0].at<day){
   try{await load(previous[0].id);return null}catch{/* replace a broken manifest */}
  }
  const result=await capture(db,'auto')
  await load(result.id)
  await audit(db,who,'backup','自动备份',result.id)
  for(const old of previous.slice(retention-1)){
   await rm(join(folder,old.id),{recursive:true})
  }
  return result
 })
}
export function startBackups(){
 const run=async()=>{
  try{await createBackup('auto');failure=false}
  catch(error){failure=true;console.error('自动备份未完成',error);await audit(pool,system,'backup','自动备份失败','请检查服务日志',false).catch(()=>{})}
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
   : await load(id)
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
  if(error instanceof ConflictException)throw error
  console.error('恢复失败',error)
  throw new BadRequestException('恢复未完成，请检查备份完整性、素材和磁盘空间。网站内容未改动。')
 })
}
