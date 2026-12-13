import {execFile} from 'node:child_process'
import {promisify} from 'node:util'
import {join} from 'node:path'
import {access,mkdir,rename,rm} from 'node:fs/promises'
import {randomUUID} from 'node:crypto'
import {files,config} from './store'

const cache=join(files,'previews')
const format:Record<string,string>={'image/jpeg':'jpeg_pipe','image/png':'png_pipe','image/webp':'webp_pipe','video/mp4':'mov','video/webm':'matroska'}
const paths=(id:string)=>join(cache,id+'.webp')
const jobs=new Map<string,Promise<string>>()
const run=promisify(execFile)
let tail=Promise.resolve()

async function generate(id:string,mime:string){
 await mkdir(cache,{recursive:true})
 const tmp=join(cache,randomUUID()+'.webp')
 try{
  await run(config.ffmpeg,[
   '-nostdin','-v','error','-protocol_whitelist','file','-f',format[mime],'-threads','2','-i',join(files,id),
   '-an','-frames:v','1','-vf',"scale='min(640,iw)':'min(480,ih)':force_original_aspect_ratio=decrease",
   '-threads','2','-c:v','libwebp','-quality','80',tmp
  ],{windowsHide:true,timeout:15000})
  await access(join(files,id))
  await rename(tmp,paths(id))
  return paths(id)
 }finally{await rm(tmp,{force:true})}
}
export async function preview(id:string,mime:string){
 try{await access(paths(id));return paths(id)}catch{/* cache miss */}
 if(!jobs.has(id)){
  const task=tail.then(()=>generate(id,mime)).finally(()=>jobs.delete(id))
  jobs.set(id,task)
  tail=task.then(()=>{},()=>{})
 }
 return jobs.get(id)!
}
export async function removePreview(id:string){
 await rm(paths(id),{force:true})
}
