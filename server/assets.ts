import {BadRequestException,ConflictException,NotFoundException} from '@nestjs/common'
import {randomUUID} from 'node:crypto'
import {rm,statfs} from 'node:fs/promises'
import {join} from 'node:path'
import {z} from 'zod'
import {parse} from './content'
import {detect} from './detect'
import {pool,transaction,storage,files} from './store'
import {CommitOutcomeUnknown} from './database'
import {hashFile} from './storage'
import {audit,type Actor} from './audit'
import {prepareImage,removePreview} from './previews'

const query=z.object({
 q:z.string().trim().max(200).default(''),kind:z.enum(['all','image','video']).default('all'),
 view:z.enum(['all','used','unused','trash']).default('all'),
 page:z.coerce.number().int().positive().max(1000000).default(1),
 limit:z.coerce.number().int().positive().max(48).default(12)
})
const missing=()=>new NotFoundException('素材不存在，请刷新列表')
const linked='EXISTS(SELECT 1 FROM media_links r WHERE r.media_id=m.id)'
const fields='id,name,mime,bytes,created,trashed_at,width,height'
export async function library(raw:unknown){
 const {q,kind,view,page,limit}=parse(query,raw)
 const disk=await statfs(files)
 return transaction(async db=>{
  await db.query('SET TRANSACTION ISOLATION LEVEL REPEATABLE READ READ ONLY')
  const filters=[view==='trash'?'trashed_at IS NOT NULL':'trashed_at IS NULL',
   "strpos(lower(name),lower($1::text))>0","($2::text='all' OR split_part(mime,'/',1)=$2)"]
  if(view==='used')filters.push(linked)
  if(view==='unused')filters.push('NOT '+linked)
  const where=filters.join(' AND ')
  const {rows:[stats]}=await db.query(`SELECT
   count(*) FILTER(WHERE trashed_at IS NULL)::int AS active,
   count(*) FILTER(WHERE trashed_at IS NOT NULL)::int AS trash,
   count(*) FILTER(WHERE trashed_at IS NULL AND NOT ${linked})::int AS unused,
   COALESCE(sum(bytes),0)::float8 AS bytes,
   COALESCE(sum(bytes) FILTER(WHERE trashed_at IS NOT NULL),0)::float8 AS recycled,
   count(*) FILTER(WHERE ${where})::int AS total FROM media m`,[q,kind])
  const pages=Math.max(1,Math.ceil(stats.total/limit))
  const current=Math.min(page,pages)
  const {rows}=await db.query(`SELECT ${fields},
   (SELECT count(*)::int FROM media_links r WHERE r.media_id=m.id) AS uses
   FROM media m WHERE ${where}
   ORDER BY ${view==='trash'?'trashed_at':'created'} DESC,id LIMIT $3 OFFSET $4`,[q,kind,limit,(current-1)*limit])
  return {items:rows,stats:{...stats,available:disk.bavail*disk.bsize},page:current,pages}
 })
}

export async function references(id:string){
 parse(z.uuid(),id)
 if(!(await pool.query('SELECT 1 FROM media WHERE id=$1',[id])).rowCount)throw missing()
 return (await pool.query('SELECT title,status FROM media_links WHERE media_id=$1 ORDER BY title',[id])).rows
}

export async function upload(file:Express.Multer.File|undefined,who:Actor){
 if(!file)throw new BadRequestException('请选择文件')
 const id=randomUUID()
 let stored=false,prepared=false
 try{
  const mime=await detect(file.path)
  if(mime!==file.mimetype)throw new BadRequestException('文件格式与内容不符')
  const kind=mime.split('/')[0]
  if(kind==='image'&&file.size>12*1024*1024)throw new BadRequestException('图片不能超过 12 MB')
  const name=Buffer.from(file.originalname,'latin1').toString('utf8').trim().slice(0,220)||kind
  const hash=await hashFile(file.path)
  const dimensions=kind==='image'?await prepareImage(id,mime,file.path):undefined
  prepared=!!dimensions
  return await transaction(async db=>{
   // Two simultaneous uploads of identical bytes must return the same UUID.
   await db.query('SELECT pg_advisory_xact_lock(763212,hashtext($1))',[hash])
   const {rows}=await db.query(`SELECT id,name,trashed_at FROM media WHERE sha256=$1
    ORDER BY trashed_at NULLS FIRST,created,id FOR UPDATE`,[hash])
   for(const item of rows){
    if(!await storage.exists(item.id))continue
    if(await hashFile(join(files,item.id))!==hash)continue
    if(item.trashed_at)await db.query('UPDATE media SET trashed_at=NULL WHERE id=$1',[item.id])
    await audit(db,who,'media',item.trashed_at?'恢复重复素材':'复用素材',item.name)
    return {id:item.id,name:item.name,kind,src:'/api/files/'+item.id,reused:true,restored:!!item.trashed_at}
   }
   await storage.put(id,file.path)
   stored=true
   await db.query('INSERT INTO media(id,name,mime,bytes,sha256,width,height) VALUES ($1,$2,$3,$4,$5,$6,$7)',[id,name,mime,file.size,hash,dimensions?.width,dimensions?.height])
   await audit(db,who,'media','上传素材',name)
   return {id,name,kind,src:'/api/files/'+id,...(kind==='image'&&!prepared?{processingUnavailable:true}:{})}
  })
 }catch(error){
  // The media row may already exist. Keep its original and preview together.
  // A deduplicated upload never moved our temporary bytes; finally clears them.
  if(error instanceof CommitOutcomeUnknown)throw error
  if(stored)await storage.remove(id)
  stored=false
  throw error
 }finally{
  if(!stored)await Promise.all([rm(file.path,{force:true}),prepared&&removePreview(id)])
 }
}

// Committed removals are retried after restart if the filesystem was busy.
export async function cleanRemoved(){
 await transaction(async db=>{
  await db.query('SELECT pg_advisory_xact_lock(763211,1)')
  const {rows}=await db.query('SELECT id FROM media_cleanup')
  for(const {id} of rows){
   if(!(await db.query('SELECT 1 FROM media WHERE id=$1',[id])).rowCount){
    await storage.remove(id)
    await removePreview(id)
   }
   await db.query('DELETE FROM media_cleanup WHERE id=$1',[id])
  }
 })
}
export async function changeMedia(id:string,body:unknown,who:Actor){
 parse(z.uuid(),id)
 const {action}=parse(z.object({action:z.enum(['trash','restore','purge'])}),body)
 await transaction(async db=>{
  if(!(await db.query('SELECT pg_try_advisory_xact_lock(763211,1) AS locked')).rows[0].locked)
   throw new ConflictException('备份或恢复正在运行，请稍后重试')
  // Project changes and QR updates also take the site lock before verifying files.
  await db.query('SELECT id FROM site WHERE id=1 FOR UPDATE')
  const item=(await db.query('SELECT name,trashed_at FROM media WHERE id=$1 FOR UPDATE',[id])).rows[0]
  if(!item)throw missing()
  if((action==='trash')===!!item.trashed_at)throw new ConflictException('素材状态已变化，请刷新')
  if(action!=='restore'&&(await db.query('SELECT 1 FROM media_links WHERE media_id=$1 LIMIT 1',[id])).rowCount)
   throw new ConflictException('素材仍在使用，请先移除项目或官网中的引用')
  if(action==='purge'){
   if((await db.query('SELECT 1 FROM history WHERE strpos(content::text,$1)>0 LIMIT 1',['/api/files/'+id])).rowCount)
    throw new ConflictException('保存历史仍需此文件，暂时不能永久删除')
   await db.query('DELETE FROM media WHERE id=$1',[id])
   await db.query('INSERT INTO media_cleanup VALUES($1) ON CONFLICT DO NOTHING',[id])
  }else{
   if(action==='restore'&&!await storage.exists(id))throw new ConflictException('文件缺失，请从完整备份恢复')
   await db.query('UPDATE media SET trashed_at=$2 WHERE id=$1',[id,action==='trash'?new Date():null])
  }
  await audit(db,who,'media',{trash:'移入回收站',restore:'恢复素材',purge:'永久删除素材'}[action],item.name)
 })
 if(action==='purge'){
  try{await cleanRemoved()}catch{return {pending:true}}
 }
 return {pending:false}
}
