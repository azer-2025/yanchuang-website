import {execFile} from 'node:child_process'
import {promisify} from 'node:util'
import {join} from 'node:path'
import {access,mkdir,rename,rm,stat} from 'node:fs/promises'
import {randomUUID} from 'node:crypto'
import {BadRequestException,ServiceUnavailableException} from '@nestjs/common'
import {files,config} from './store'

const cache=join(files,'previews')
const format:Record<string,string>={'image/jpeg':'jpeg_pipe','image/png':'png_pipe','image/webp':'webp_pipe','video/mp4':'mov','video/webm':'matroska'}
const paths=(id:string)=>join(cache,id+'.webp')
const jobs=new Map<string,Promise<string>>()
const run=promisify(execFile)
let tail=Promise.resolve()
let pending=0
const busy=()=>new ServiceUnavailableException('图片处理暂不可用，请稍后重试')

// One shared FFmpeg slot. Never run a decoder in a database transaction.
function enqueue<T>(job:()=>Promise<T>,limit:number){
 if(pending>=limit)return Promise.reject<T>(busy())
 pending++
 const task=tail.then(job).finally(()=>{pending--})
 tail=task.then(()=>{},()=>{})
 return task
}
async function generate(id:string,mime:string,input:string){
 if(!Object.hasOwn(format,mime))throw new BadRequestException()
 const image=mime.startsWith('image/')
 await mkdir(cache,{recursive:true})
 const tmp=join(cache,randomUUID()+'.webp')
 try{
  const {stderr}=await run(config.ffmpeg,[
   '-nostdin','-hide_banner','-v',image?'info':'error','-protocol_whitelist','file',
   '-f',format[mime],'-threads','2','-max_pixels','25000000',
   ...(image?['-xerror']:[]),'-i',input,'-map','0:v:0','-map_metadata','-1',
   '-an','-frames:v','1','-filter_threads','1','-vf',
   (image?'showinfo=checksum=0,':'')+"scale='min(640,iw)':'min(480,ih)':force_original_aspect_ratio=decrease",
   '-threads','2','-c:v','libwebp','-quality','80',tmp
  ],{windowsHide:true,timeout:15000,maxBuffer:256*1024})
  // Read the first displayed frame (after automatic orientation, before scaling).
  const match=stderr.match(/Parsed_showinfo_[^\r\n]*?\bs:(\d+)x(\d+)/)
  const width=Number(match?.[1]),height=Number(match?.[2])
  if(image&&(!width||!height||width*height>25000000))throw new BadRequestException('无法读取图片尺寸')
  if(!(await stat(tmp)).size)throw new BadRequestException('图片无法解码')
  await access(input)
  await rename(tmp,paths(id))
  return {width,height}
 }finally{await rm(tmp,{force:true})}
}
export async function prepareImage(id:string,mime:string,input:string){
 try{return await enqueue(()=>generate(id,mime,input),8)}
 catch(error){
  if(error instanceof BadRequestException)throw error
  const err=error as NodeJS.ErrnoException & {killed?:boolean;stderr?:string}
  // Only a failed executable lookup or an explicit encoder diagnostic can
  // degrade to original-only. Never confuse a missing input or output with ENOENT on spawn.
  if(err.code==='ENOENT'&&err.syscall==='spawn '+config.ffmpeg)return undefined
  if(!err.killed&&typeof err.code==='number'&&/^(?:\[vost#.*?\] )?Unknown encoder ['"]libwebp['"]\s*$/m.test(err.stderr??''))return undefined
  if(!err.killed&&typeof err.code==='number'&&!/Unknown encoder|Unrecognized option|No such filter|No space left|Permission denied|No such file or directory/i.test(err.message))
   throw new BadRequestException('图片无法解码或超过 2500 万像素')
  throw busy()
 }
}
export async function cachedPreview(id:string){
 try{await access(paths(id));return paths(id)}catch{return undefined}
}
export async function preview(id:string,mime:string){
 const hit=await cachedPreview(id)
 if(hit)return hit
 if(!jobs.has(id)){
  const task=enqueue(async()=>{
   await generate(id,mime,join(files,id))
   return paths(id)
  },48).finally(()=>jobs.delete(id))
  jobs.set(id,task)
 }
 return jobs.get(id)!
}
export async function removePreview(id:string){
 await rm(paths(id),{force:true})
}
