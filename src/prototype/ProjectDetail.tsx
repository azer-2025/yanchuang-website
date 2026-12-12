import {useEffect,useState} from 'react'
import {flushSync} from 'react-dom'
import {ArrowUpRight,ChevronLeft,GraduationCap,X} from 'lucide-react'
import {Case,Database,lines,mediaSource,rows,split} from './model'
import {isZone,zonePath} from './business'
import {returnToPreviousPage,visitPage} from './navigation'
import {Artwork} from './ProjectArtwork'
import {projectImages,projectShowcaseMode} from './projectShowcase'
import './project-library.css'

const library='/cases?view=all'
// Capture before the route unmounts. The browser keeps the outgoing pixels
// while React lays out the incoming page at its final scroll position.
export function caseTransition(direction:'open'|'close',update:()=>void,top=0){
 const commit=()=>{
  flushSync(update)
  window.scrollTo({top,behavior:'instant'})
 }
 const root=document.documentElement
 if(!document.startViewTransition||matchMedia('(prefers-reduced-motion: reduce)').matches){
  commit()
  return
 }
 root.dataset.caseTransition=direction
 const transition=document.startViewTransition(()=>{
  commit()
  const stage=document.querySelector('.sea-route-stage')
  if(direction==='open'){
   stage?.querySelector('.kr-main')?.setAttribute('data-flight','')
   stage?.querySelector('.kr-preview')?.setAttribute('data-reveal','')
  }else{
   stage?.setAttribute('data-restored','')
   stage?.querySelectorAll('.kr-grid,.kr form').forEach(el=>el.setAttribute('data-restored',''))
  }
 })
 transition.finished.finally(()=>{
  if(root.dataset.caseTransition===direction){
   delete root.dataset.caseTransition
   document.querySelectorAll('[data-flight]').forEach(el=>el.removeAttribute('data-flight'))
  }
 })
}

export function ProjectCard({c,db}:{c:Case;db:Database}){
 const href='/cases/'+encodeURIComponent(c.id)
 return <article className="kr-card">
  <a href={href} onClick={e=>{
   if(e.button!==0||e.metaKey||e.ctrlKey||e.shiftKey||e.altKey)return
   e.preventDefault()
   const link=e.currentTarget
   const dark=!!link.closest('[data-dark=true]')
   const fromList=location.pathname==='/cases'
   const source=fromList?location.pathname+location.search:history.state?.caseLibrary
   const listY=fromList?scrollY:history.state?.caseListY
   link.firstElementChild?.setAttribute('data-flight','')
   caseTransition('open',()=>{
    history.replaceState({...history.state,caseReturnY:scrollY},'')
    history.scrollRestoration='manual'
    visitPage(href)
    history.scrollRestoration='auto'
    history.replaceState({...history.state,caseLibrary:source,caseFromList:fromList,caseListY:listY,caseReturnY:null,caseDark:dark},'')
   })
  }}>
   <Artwork c={c}/>
   <small>{db.categories.find(k=>k.id===c.category)?.name||c.major}</small>
   <section><strong>{c.title}</strong><p>{c.summary}</p><span><GraduationCap size={16}/>{c.major}</span><span>{split(c.stack).join(' · ')}</span></section>
  </a>
 </article>
}

function ProjectContent({c}:{c:Case}){
 const images=projectImages(c)
 const player=c.blocks.filter(b=>b.type==='video'&&b.media&&mediaSource(b.media)).map(b=>{
  const video={media:b.media!,title:b.text||'项目运行演示',demo:b.media?.src?.startsWith('/demo/')}
  return <figure key={b.id}><video controls playsInline preload="metadata" src={mediaSource(video.media)} poster={mediaSource(images[0])}/><figcaption>{video.demo?'示例视频 · 非实际交付记录':video.title}</figcaption></figure>
 })
 const gallery=images.map(m=><img key={m.id} src={mediaSource(m)} alt={m.name} loading="lazy"/>)
 return <div className="kr-material">
  {projectShowcaseMode(c)==='video'?<>{player}{gallery}</>:<>{gallery}{player}</>}
  {c.features.trim()&&<><h3>核心功能</h3><ul>{rows(c.features).map(({title,desc},i)=><li key={i}>{title}{desc&&'：'+desc}</li>)}</ul></>}
  {c.blocks.map((block,i)=>{
   if(block.type==='image'||block.type==='video'||!block.text.trim())return null
   if(block.type==='heading'){
    const next=c.blocks[i+1]
    return next&&!['image','video','heading'].includes(next.type)?<h3 key={block.id}>{block.text}</h3>:null
   }
   if(block.type==='list')return <ul key={block.id}>{lines(block.text).map((text,j)=><li key={j}>{text}</li>)}</ul>
   return <p key={block.id}>{block.text}</p>
  })}
 </div>
}

export function CaseDetail({c,db,preview=false}:{c:Case;db:Database;preview?:boolean}){
 const [expanded,setExpanded]=useState(false)
 const related=db.cases.filter(item=>item.status==='published'&&item.id!==c.id&&item.zone===c.zone).slice(0,3)
 const hasContent=!!(c.features.trim()||c.blocks.length||mediaSource(c.cover))
 const target=history.state?.caseLibrary
 const list=typeof target==='string'&&target.startsWith('/cases?')?target:library
 function toList(){
  const top=history.state?.caseListY??0
  caseTransition('close',()=>{
   visitPage(list,true)
  },top)
 }
 function back(){
  if(!returnToPreviousPage())toList()
 }
 useEffect(()=>{
  if(preview)return
  function escape(e:KeyboardEvent){if(e.key==='Escape'&&!document.fullscreenElement)back()}
  document.addEventListener('keydown',escape)
  return ()=>document.removeEventListener('keydown',escape)
 },[preview,list])
 return <div className="home-experience" data-dark={!preview&&!!history.state?.caseDark}>
  <div className="kr"><article className="kr-preview" data-editor={preview}>
   {!preview&&<div className="kr-row"><a href={list} onClick={e=>{
    if(e.metaKey||e.ctrlKey||e.shiftKey||e.altKey)return
    e.preventDefault()
    if(history.state?.caseLibrary&&history.state?.caseFromList)back()
    else toList()
   }}><ChevronLeft size={18}/>全部案例</a><button aria-label="关闭项目详情" onClick={back}><X/></button></div>}
   <div className="kr-columns">
    <div className="kr-main"><Artwork c={c}/></div>
    <section><span>{c.major&&c.major+' · '}{preview?'编辑预览 · 未保存':c.story?.demo===false?'项目案例':'示例项目'}</span>
     <h1>{c.title||'未命名项目'}</h1><p>{c.summary}</p>
     <aside>
      {c.stack.trim()&&<><h3>技术与工具</h3><p>{split(c.stack).join(' / ')}</p></>}
      {hasContent&&<button className="home-action" aria-expanded={expanded} aria-controls="case-content"
       onClick={()=>setExpanded(!expanded)}>{expanded?'收起项目资料':'查看完整项目'}<ArrowUpRight size={18}/></button>}
      {!preview&&isZone(c.zone)&&<a href={zonePath(c.zone)}>了解专业方向</a>}
     </aside>
     <div id="case-content">{expanded&&<ProjectContent c={c}/>}</div>
    </section>
   </div>
   {!preview&&related.length>0&&<><h2>同方向案例</h2><div className="kr-grid">{related.map(item=><ProjectCard key={item.id} c={item} db={db}/>)}</div></>}
  </article></div>
 </div>
}
