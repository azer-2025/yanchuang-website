import {readFile,stat} from 'node:fs/promises'
import {join} from 'node:path'
import {promisify} from 'node:util'
import {brotliCompress,constants,gzip} from 'node:zlib'
import type {Request,Response} from 'express'

// Match the fingerprint format enforced by scripts/check-release-assets.mjs.
const bundle=/^\/assets\/[\w.-]+-[\w-]{8}\.(js|css|svg|webp)$/
const brotli=promisify(brotliCompress),gzipAsync=promisify(gzip)
const variants=new Map<string,Promise<Buffer>>()
function encode(file:string,key:string,coding:string){
 const cached=variants.get(key)
 if(cached)return cached
 const pending=readFile(file).then(data=>coding==='br'
  ?brotli(data,{params:{[constants.BROTLI_PARAM_QUALITY]:4}})
  :gzipAsync(data))
 if(variants.size>=16)variants.delete(variants.keys().next().value!)
 variants.set(key,pending)
 pending.catch(()=>{if(variants.get(key)===pending)variants.delete(key)})
 return pending
}

// Called only after renderSite's public file allowlist and path checks.
export async function serveAsset(req:Request,res:Response,root:string,path:string){
 const name=path.slice(1),file=join(root,name)
 const policy=bundle.test(path)?'public, max-age=31536000, immutable':'public, no-cache'
 const text=/\.(js|css|svg|txt)$/.test(path)
 if(text)res.vary('Accept-Encoding')
 const info=await stat(file).catch(()=>undefined)
 if(!info?.isFile()){res.status(404).end();return}
 // Serve byte ranges from the original file; never encode partial bytes.
 const eligible=text&&info.size<=2*1024*1024
 const identity=req.acceptsEncodings('identity')
 const coding=eligible&&(!req.headers.range||!identity)
  ?req.acceptsEncodings('br','gzip','identity'):identity
 if(!coding){res.status(406).end();return}
 if(coding!=='identity'){
  const data=await encode(file,JSON.stringify([file,info.size,info.mtimeMs,coding]),coding)
  res.type(name.slice(name.lastIndexOf('.'))).set({
   'Content-Encoding':coding,'Cache-Control':policy,'Last-Modified':info.mtime.toUTCString()
  }).send(data)
  return
 }
 res.sendFile(name,{root,dotfiles:'deny',headers:{'Cache-Control':policy}},error=>{
  if(!error||res.headersSent)return
  const range='status' in error&&error.status===416
  res.set('Cache-Control','private, no-store')
  if(range)res.set('Content-Range','bytes */'+info.size)
  res.status(range?416:404).end()
 })
}
