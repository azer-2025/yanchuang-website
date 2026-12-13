import {createHash} from 'node:crypto'
import {createReadStream} from 'node:fs'
import {join} from 'node:path'
import {access,copyFile,rename,rm} from 'node:fs/promises'
import type {Response} from 'express'

// Keep /api/files/:id stable regardless of the storage provider.
export interface MediaStorage {
 put(id:string,temporaryPath:string):Promise<void>
 send(id:string,response:Response):void
 exists(id:string):Promise<boolean>
 remove(id:string):Promise<void>
 exportTo(id:string,destination:string):Promise<void>
}

export function localStorage(directory:string):MediaStorage{
 const path=(id:string)=>join(directory,id)
 return {
  put:(id,file)=>rename(file,path(id)),
  send:(id,response)=>response.sendFile(path(id)),
  exists:id=>access(path(id)).then(()=>true,()=>false),
  remove:id=>rm(path(id),{force:true}),
  exportTo:(id,destination)=>copyFile(path(id),destination)
 }
}

export async function hashFile(path:string){
 const hash=createHash('sha256')
 for await(const chunk of createReadStream(path))hash.update(chunk)
 return hash.digest('hex')
}
