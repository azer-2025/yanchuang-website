import {businessZones} from './prototype/business'

export type PublishedSummary={id:string;title:string;summary:string}
export function publicRoute(pathname:string,all=false){
 const path=pathname==='//'?pathname:pathname.replace(/\/$/,'')||'/'
 const detail=/^\/cases\/([\w-]{1,120})$/.exec(path)?.[1]
 const zone=businessZones.find(z=>path==='/directions/'+z.id||path==='/computer'&&z.id==='software')
 const legacyAbout=path==='/about'||path==='/about/our-words'
 const library=path==='/cases'&&all
 const admin=/^\/admin(?:\/(?:overview|cases|zones|media|settings|account|security|analytics|inquiries))?$/.test(path)
 const canonical=zone?'/directions/'+zone.id:legacyAbout?'/':library?'/cases?view=all':path
 return {path,detail,zone,legacyAbout,library,admin,canonical}
}
export const escapeMarkup=(value:string)=>value.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;')
const brand='研创亦行'
export function pageHead(route:ReturnType<typeof publicRoute>,origin:string,project?:PublishedSummary){
 const {path,detail,zone,library,admin,canonical,legacyAbout}=route
 let name='',description='',schema='WebPage'
 if(path==='/'||legacyAbout){
  name='毕业设计辅导与技术支持'
  description='了解研创亦行的专业方向、项目案例、技术支持流程与咨询方式。'
  schema='WebSite'
 }else if(zone){
  name=zone.name
  description=zone.intro
  schema='CollectionPage'
 }else if(path==='/cases'){
  name=library?'全部项目库':'项目案例'
  description=library?'按专业方向、分类与关键词查找已发布的项目，查看项目简介与实现细节。':'浏览精选项目展示，了解不同专业的设计思路、技术选型与应用场景。'
  schema='CollectionPage'
 }else if(path==='/other'){
  name='其他专业案例'
  description='浏览更多专业方向的项目案例，了解选题、设计与实施思路。'
  schema='CollectionPage'
 }else if(detail&&project?.id===detail){
  name=project.title
  description=project.summary.replace(/\s+/g,' ').trim().slice(0,180)||project.title
  schema='CreativeWork'
 }
 const status=name||admin?200:404
 const url=status===200&&!admin&&origin?origin+canonical:''
 const title=(name||(admin?'管理中心':'页面未找到'))+' · '+brand
 const desc=description||(admin?'官网管理中心':'页面不存在或已下架，请返回首页。')
 const tags=[
  '<title data-seo>'+escapeMarkup(title)+'</title>',
  '<meta data-seo name="description" content="'+escapeMarkup(desc)+'">',
  '<meta data-seo name="robots" content="'+(url?'index,follow':'noindex,nofollow')+'">'
 ]
 if(url){
  tags.push('<link data-seo rel="canonical" href="'+escapeMarkup(url)+'">')
  const image=origin+'/media/ocean/douyin-ocean-plate-surface-clarity.webp'
  const og={title,description:desc,url,image,locale:'zh_CN',site_name:brand,type:detail?'article':'website'}
  for(const [property,content] of Object.entries(og))
   tags.push('<meta data-seo property="og:'+property+'" content="'+escapeMarkup(content)+'">')
  const data={'@context':'https://schema.org','@type':schema,name:title,description:desc,url,image,inLanguage:'zh-CN',publisher:{'@type':'Organization',name:brand,url:origin+'/'}}
  tags.push('<script data-seo type="application/ld+json">'+JSON.stringify(data).replaceAll('<','\\u003c')+'</script>')
 }
 return {status,name,description,html:tags.join('\n')}
}
