// Offline integrity checks must not open the store, read secrets or initialize a database.
import {BadRequestException} from '@nestjs/common'
import {createHash} from 'node:crypto'
import {readFile,readdir,lstat} from 'node:fs/promises'
import {isAbsolute,join} from 'node:path'
import {z} from 'zod'
import {hashFile} from './storage'
import {check,snapshot,referenced} from './content'
import {detect} from './detect'

const valid=/^(?:(auto|manual|before)-)?(\d{4}-\d\d-\d\dT\d\d-\d\d-\d\d-\d{3}Z)$/
const media=z.object({
 id:z.uuid(),name:z.string().max(220),mime:z.enum(['image/png','image/jpeg','image/webp','video/mp4','video/webm']),
 bytes:z.number().int().positive().max(200*1024*1024),created:z.coerce.date(),
 width:z.number().int().positive().nullish(),height:z.number().int().positive().nullish(),
 trashed_at:z.coerce.date().nullish(),sha256:z.string().regex(/^[a-f0-9]{64}$/).optional()
})
const backup=z.object({revision:z.number().int().positive(),data:snapshot,media:z.array(media)})
export type Entry=z.infer<typeof media>
export const digest=(data:Buffer|string)=>createHash('sha256').update(data).digest('hex')
export function invalid():never{throw new BadRequestException('备份不完整或未通过校验，请检查文件后再试。')}
export async function verifySize(path:string,item:Entry){
 const info=await lstat(path)
 if(!info.isFile()||info.size!==item.bytes)invalid()
}
export async function verifyFile(path:string,item:Entry){
 await verifySize(path,item)
 if(await detect(path)!==item.mime)invalid()
 const hash=await hashFile(path)
 if(item.sha256&&item.sha256!==hash)invalid()
 return hash
}
export async function findBackups(folder:string){
 return (await readdir(folder,{withFileTypes:true})).flatMap(f=>{
  const match=valid.exec(f.name)
  if(!match||!f.isDirectory())return []
  const at=Date.parse(match[2].replace(/T(\d\d)-(\d\d)-(\d\d)-/,'T$1:$2:$3.'))
  return Number.isFinite(at)?[{id:f.name,kind:match[1]||'legacy',at}]:[]
 }).sort((a,b)=>b.at-a.at)
}
export async function loadBackup(folder:string,id:string){
 if(!valid.test(id))invalid()
 const dir=join(folder,id)
 if(!(await lstat(dir)).isDirectory()||!(await lstat(join(dir,'uploads'))).isDirectory())invalid()
 const manifest=join(dir,'content.json')
 if(!(await lstat(manifest)).isFile())invalid()
 const raw=await readFile(manifest)
 if(valid.exec(id)?.[1]){
  const checksum=join(dir,'sha256')
  const info=await lstat(checksum)
  if(!info.isFile()||info.size!==64||digest(raw)!==await readFile(checksum,'utf8'))invalid()
 }
 const record=backup.parse(JSON.parse(raw.toString()))
 check(record.data)
 const byId=new Map(record.media.map(m=>[m.id,m]))
 if(byId.size!==record.media.length)invalid()
 if(valid.exec(id)?.[1]&&record.media.some(m=>!m.sha256))invalid()
 for(const ref of referenced(record.data)){
  if(ref.src!=='/api/files/'+ref.id||!byId.get(ref.id)?.mime.startsWith(ref.kind+'/'))invalid()
 }
 return record
}

// Verify exactly the latest completed, non-future auto snapshot. A broken
// newest snapshot is a failure, not a reason to report an older one as good.
async function inspect(folder:string){
 if(!folder||!isAbsolute(folder)||!(await lstat(folder)).isDirectory())invalid()
 const now=Date.now()
 const recent=(await findBackups(folder)).find(e=>e.kind==='auto'&&e.at<=now)
 if(!recent)invalid()
 const {media,revision}=await loadBackup(folder,recent.id)
 for(const item of media)await verifyFile(join(folder,recent.id,'uploads',item.id),item)
 return {ok:true,id:recent.id,revision,files:media.length}
}
if(require.main===module){
 void inspect(process.argv.length===3?process.argv[2]:'').then(
  result=>console.log(JSON.stringify(result)),
  ()=>{console.error('自动备份自检失败：请检查备份目录绝对路径、最新自动快照、清单和素材。');process.exitCode=1}
 )
}
