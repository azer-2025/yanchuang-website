import {businessZones} from '../src/prototype/business'
import {escapeMarkup as esc,type pageHead,type PublishedSummary,type publicRoute} from '../src/publicHead'

export type PublicDetail=PublishedSummary & {paragraphs?:string[]}
export type PublicList=(zone?:string)=>Promise<PublishedSummary[]>

const link=(path:string,label:string)=>'<a href="'+esc(path)+'">'+esc(label)+'</a>'
const navigation='<nav aria-label="网站导航">'+[
 link('/','研创亦行'),link('/cases','项目案例'),link('/cases?view=all','全部项目库'),
 ...businessZones.map(zone=>link('/directions/'+zone.id,zone.name)),link('/other','其他专业方向')
].join(' · ')+'</nav>'

// Visible to all clients until React's createRoot replaces the static reading view.
export async function publicBody(route:ReturnType<typeof publicRoute>,head:ReturnType<typeof pageHead>,
 project:PublicDetail|undefined,list:PublicList){
 if(route.admin)return ''
 if(head.status!==200)return '<main><h1>页面未找到</h1>'+link('/','返回首页')+'</main>'
 const content=[navigation,'<h1>'+esc(head.name)+'</h1>']
 if(route.detail&&project){
  content.push('<p>'+esc(project.summary)+'</p>')
  for(const text of project.paragraphs??[])content.push('<p>'+esc(text)+'</p>')
 }else{
  content.push('<p>'+esc(head.description)+'</p>')
  if(route.path==='/'){
   for(const zone of businessZones)content.push('<h2>'+link('/directions/'+zone.id,zone.name)+'</h2><p>'+esc(zone.intro)+'</p>')
  }
  for(const row of await list(route.zone?.id)){
   if(!/^[\w-]{1,120}$/.test(row.id))continue
   content.push('<article><h2>'+link('/cases/'+row.id,row.title)+'</h2><p>'+esc(row.summary)+'</p></article>')
  }
 }
 return '<main>'+content.join('\n')+'</main>'
}