import type {NestExpressApplication} from '@nestjs/platform-express'
import type {Request,Response,NextFunction} from 'express'
import {canonicalIp} from './config.cjs'

function localProbe(req:Request){
 if(req.url!=='/api/health'||(req.method!=='GET'&&req.method!=='HEAD'))return false
 const peer=canonicalIp(req.socket.remoteAddress)
 return (peer==='127.0.0.1'||peer==='::1')&&
  !Object.keys(req.headers).some(key=>key==='forwarded'||key==='x-real-ip'||key.startsWith('x-forwarded-'))
}

export function installProductionProxy(app:NestExpressApplication,proxy:string){
 app.set('trust proxy',proxy)
 app.use((req:Request,res:Response,next:NextFunction)=>{
  // Only the local, header-free health probe can skip the gateway, never the Host check.
  if(localProbe(req))return next()
  const client=canonicalIp(req.headers['x-forwarded-for'])
  // With one raw address, Express includes it in req.ips only for the configured TCP peer.
  if(!client||req.headers['x-forwarded-proto']!=='https'||req.ips.length!==1){
   res.set('Cache-Control','private, no-store').status(403).json({message:'请求来源不受信任'})
   return
  }
  req.headers['x-forwarded-for']=client
  next()
 })
}
