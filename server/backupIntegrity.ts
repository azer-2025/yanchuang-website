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
const backup=z.object({revision:z.number().int().positive(),data:snapshot,media:z.array(media),snapshotId:z.string().optional()})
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
export async function findBackups(folder:string,strictAuto=false){
 return (await readdir(folder,{withFileTypes:true})).flatMap(f=>{
  const match=valid.exec(f.name)
  const iso=match?.[2].replace(/T(\d\d)-(\d\d)-(\d\d)-/,'T$1:$2:$3.')
  const at=iso?Date.parse(iso):NaN
  // Date.parse normalizes some impossible dates, e.g. February 30.
  if(!match||!f.isDirectory()||!Number.isFinite(at)||new Date(at).toISOString()!==iso){
   if(strictAuto&&f.name.startsWith('auto-'))invalid()
   return []
  }
  return [{id:f.name,kind:match[1]||'legacy',at}]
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
 if(record.snapshotId!==undefined&&record.snapshotId!==id)invalid()
 check(record.data)
 const byId=new Map(record.media.map(m=>[m.id,m]))
 if(byId.size!==record.media.length)invalid()
 if(valid.exec(id)?.[1]&&record.media.some(m=>!m.sha256))invalid()
 for(const ref of referenced(record.data)){
  if(ref.src!=='/api/files/'+ref.id||!byId.get(ref.id)?.mime.startsWith(ref.kind+'/'))invalid()
 }
 return record
}

// 24 h cadence plus one scheduler interval and one transfer window. This is
// a default inspection budget, not an assertion about production RPO.
const defaultMaxAgeHours=26
class InspectionError extends Error{}
export async function inspectBackup(args:string[]){
 const [folder,flag,value]=args
 let hours=defaultMaxAgeHours
 if(args.length!==1){
  if(args.length!==3||flag!=='--max-age-hours'||!/^[1-9]\d{0,2}$/.test(value)||Number(value)>168)
   throw new InspectionError('请提供备份目录绝对路径，可选参数 --max-age-hours 为 1 至 168 的整数。')
  hours=Number(value)
 }
 if(!folder||!isAbsolute(folder)||!(await lstat(folder)).isDirectory())invalid()
 // Never let a good older copy hide a broken or future-dated newest one.
 const recent=(await findBackups(folder,true)).find(e=>e.kind==='auto')
 if(!recent)invalid()
 const checkAge=()=>{
  const age=Date.now()-recent.at
  if(age<0)throw new InspectionError('自动快照时间在未来，请核对时钟。')
  if(age>hours*3600000)throw new InspectionError('自动快照已超过允许时限（'+hours+' 小时）。')
 }
 checkAge()
 const {media,revision,snapshotId}=await loadBackup(folder,recent.id)
 if(!snapshotId)throw new InspectionError('旧版清单未绑定自动快照时间，请等待新版自动备份。')
 for(const item of media)await verifyFile(join(folder,recent.id,'uploads',item.id),item)
 checkAge()
 return {ok:true,id:recent.id,revision,files:media.length}
}
if(require.main===module){
 void inspectBackup(process.argv.slice(2)).then(
  result=>console.log(JSON.stringify(result)),
  error=>{
   console.error('自动备份自检失败：'+(error instanceof InspectionError?error.message:'请检查备份目录绝对路径、最新自动快照、清单和素材。'))
   process.exitCode=1
  }
 )
}
