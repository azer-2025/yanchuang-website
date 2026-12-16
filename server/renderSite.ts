import {serveAsset} from './staticAssets'
import {publicBody,type PublicDetail,type PublicList} from './publicBody'
import {resolve} from 'node:path'
import type {Request,Response,NextFunction} from 'express'
import {businessZones} from '../src/prototype/business'
import {publicRoute,pageHead,escapeMarkup} from '../src/publicHead'

// Only the production Nest entry serves dist; Vite handles development.
export const root=resolve(__dirname,'../../../dist')
const marker=/<meta name="yc-seo-start"[^>]*>[\s\S]*?<meta name="yc-seo-end"[^>]*>/
const assets=/^\/(?:(?:assets|media|demo|fonts|ocean|licenses)\/[\w./-]+\.(?:css|js|woff2?|svg|webp|avif|png|jpe?g|gif|mp4|webm|txt)|favicon\.svg)$/
export function createPublicSite(origin:string,template:string,ids:()=>Promise<string[]>,find:(id:string)=>Promise<PublicDetail|undefined>,list:PublicList=async()=>[]){
 if(!marker.test(template)||!template.includes('<div id="root"></div>'))throw Error('请重新构建前端 dist/index.html')
 return async function serve(req:Request,res:Response,next:NextFunction){
  const path=req.path
  if(!['GET','HEAD'].includes(req.method)||/^\/api(?:\/|$)/.test(path))return next()
  try{
   if(path==='/robots.txt'){
    res.type('text/plain').send('User-agent: *\nDisallow: /admin\nDisallow: /api/\nSitemap: '+origin+'/sitemap.xml\n')
    return
   }
   if(path==='/sitemap.xml'){
    const paths=['/','/cases','/cases?view=all','/other',...businessZones.map(z=>'/directions/'+z.id),
     ...(await ids()).filter(id=>/^[\w-]{1,120}$/.test(id)).map(id=>'/cases/'+id)]
    res.type('application/xml').send('<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">'+paths.map(p=>'<url><loc>'+escapeMarkup(origin+p)+'</loc></url>').join('\n')+'</urlset>')
    return
   }
   if((path==='/demo/residence.glb'||assets.test(path))&&!path.includes('..')&&!path.includes('/.')){
    await serveAsset(req,res,root,path)
    return
   }
   const route=publicRoute(path,req.query.view==='all')
   if(route.legacyAbout){res.redirect(308,'/#about');return}
   const project=route.detail?await find(route.detail):undefined
   const head=pageHead(route,origin,project)
   if(head.status!==200||route.admin)res.set('X-Robots-Tag','noindex, nofollow')
   const body=await publicBody(route,head,project,list)
   const document=template.replace('<div id="root"></div>',()=>'<div id="root">'+body+'</div>')
   res.status(head.status).type('html').send(document.replace(marker,()=>'<meta name="yc-origin" content="'+escapeMarkup(origin)+'">'+head.html))
  }catch(error){next(error)}
 }
}
