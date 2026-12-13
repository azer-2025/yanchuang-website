import {z} from 'zod'
import {BadRequestException} from '@nestjs/common'
import {seed} from '../src/prototype/demoSeed'
import type {Database,Media} from '../src/prototype/model'
import {businessZones} from '../src/prototype/business'

const text=z.string().max(60000)
const label=z.string().trim().min(1).max(240)
const key=z.string().regex(/^[a-zA-Z0-9_-]{1,120}$/)
const zone=z.enum(['software','embedded','mechanical','management','pending'])
const media=z.object({
 id:key,name:label,kind:z.enum(['image','video']),
 src:z.string().regex(/^\/(?:demo\/(?:project-demo\.webm|project-screen\.svg)|api\/files\/[a-f0-9-]{36})$/).optional()
})
const block=z.object({
 id:key,type:z.enum(['heading','text','list','image','video']),text,
 presentation:z.enum(['caption','quote','result','divider']).optional(),media:media.optional()
})
export const project=z.object({
 id:key,title:label,major:text,zone:zone.optional(),category:text,summary:text,
 stack:text,tags:text,features:text,visual:text,updated:text,
 featured:z.boolean(),status:z.enum(['draft','published']),blocks:z.array(block).max(500),
 cover:media.optional(),showcaseMode:z.enum(['video','gallery']).optional(),
 story:z.object({title:text,projectType:text,problem:text,support:text,outcome:text,summary:text,
  demo:z.boolean(),visible:z.boolean(),order:z.number(),publishedAt:text.optional()}).optional()
})
export const settings=z.object({
 version:z.literal(1),partitionsV2:z.literal(true),
 zones:z.array(z.object({id:z.enum(['software','embedded','mechanical','management']),name:label,
  code:text,visual:text,keywords:z.array(text),slogan:text,intro:text})).length(4),
 categories:z.array(z.object({id:key,name:label,zone})),
 home:z.object({heroTitle:text.optional(),heroSubtitle:text.optional(),title:text,subtitle:text,services:text,advantages:text,noteIntro:text.optional(),noteBody:text.optional()}),
 company:z.object({intro:text,process:text,timeline:text,contact:text}),
 contact:z.object({wechat:text,note:text,qr:media.optional()})
})
export const snapshot=settings.extend({cases:z.array(project)})
// Called only when the site has no settings row. Keep initial() as the demo
// reference for development and content checks, never to rewrite a saved site.
export function initial({production=false}={}){
 const data=snapshot.parse(seed())
 if(production){
  data.cases=[]
  data.contact={wechat:'',note:''}
  data.company={...data.company,intro:'',timeline:'',contact:''}
 }
 return data
}
export type Snapshot=z.infer<typeof snapshot>
export function parse<T>(schema:z.ZodType<T>,input:unknown){
 const result=schema.safeParse(input)
 if(!result.success)throw new BadRequestException('请检查字段 '+result.error.issues[0].path.join('.'))
 return result.data
}
export function check(data:Snapshot){
 const unique=(list:{id:string}[])=>new Set(list.map(i=>i.id)).size===list.length
 if(!unique(data.cases)||!unique(data.categories)||!businessZones.every(z=>data.zones.some(item=>z.id===item.id)))
  throw new BadRequestException('案例、分类或方向标识重复')
 if(data.contact.qr&&data.contact.qr.kind!=='image')throw new BadRequestException('二维码必须是图片')
 for(const item of data.cases){
  const category=data.categories.find(c=>c.id===item.category)
  if(item.category&&(!category||category.zone!==item.zone))throw new BadRequestException(item.title+' 的方向和分类不匹配')
  if(item.cover&&item.cover.kind!=='image'||item.blocks.some(b=>b.media&&b.media.kind!==b.type))
   throw new BadRequestException('素材类型不匹配')
 }
}
export function referenced(data:Database){
 const files=[data.contact.qr,...data.cases.flatMap(c=>[c.cover,...c.blocks.map(b=>b.media)])]
 return files.filter((m):m is Media=>!!m?.src?.startsWith('/api/files/'))
}
