import {SiteStatus} from '../siteStatus'
import {useSearchAnalytics} from '../analytics'
import {useEffect,useLayoutEffect,useRef,useState} from 'react'
import {Search, Layers, Code2, Compass, ChevronLeft, ChevronRight, ChevronDown, Check, ArrowRight, RotateCcw, ArrowUpRight, Pause, Play} from 'lucide-react'
import {Case,Database,split} from './model'
import {getZones} from './BusinessZones'
import {visitPage} from './navigation'
import './project-library.css'

import {OceanStickyNav} from './OceanStickyNav'
import {HomeHeading} from './HomeHeading'
import {ProjectCard} from './ProjectDetail'
const ocean=['/media/ocean/wave-surface.webp','/media/ocean/wave-underwater.webp','/ocean/coast-v05.webp']
const photo=(n:number)=>ocean[n<3?n:6-n]
const slides=[
 ['探索项目案例','项目案例','从选题到实现，看看不同专业的毕业设计是怎样完成的。'],
 ['找到专业方向','专业方向','按专业和技术筛选，找到与你的课题相关的项目。'],
 ['寻找设计灵感','寻找灵感','浏览同方向案例，比较不同的设计思路和实现路径。']
]
const reduced=()=>matchMedia('(prefers-reduced-motion: reduce)').matches
function Panorama(){
 const [index,set]=useState(0),[paused,pause]=useState(reduced)
 const root=useRef<HTMLDivElement>(null),busy=useRef(false),frame=useRef(0)
 function change(next:number){
  if(next===index||busy.current)return
  const el=root.current!, panes=el.querySelectorAll<HTMLElement>('.kr-pane')
  const current=panes[index],incoming=panes[next],mist=el.querySelector<HTMLElement>('.kr-mist')!
  busy.current=true
  current.style.zIndex='1'
  incoming.style.zIndex='2'
  incoming.style.visibility='visible'
  set(next)
  const start=performance.now()
  function step(now:number){
   const t=reduced()?1:Math.min(1,Math.max(0,(now-start)/1250))
   const p=t<.5?4*t**3:1-4*(1-t)**3,x=p*135
   incoming.style.maskImage='linear-gradient(to left, black '+(x-35)+'%,rgba(0,0,0,.6) '+(x-17.5)+'%,transparent '+x+'%)'
   incoming.style.setProperty('--zoom',String(1.12-.08*p))
   current.style.setProperty('--zoom',String(1.04+.05*p))
   current.style.setProperty('--shift',-2*p+'%')
   incoming.style.setProperty('--shift',2*(1-p)+'%')
   mist.style.left=(117-x)+'%'
   mist.style.opacity=String(.95*Math.sin(Math.PI*t))
   if(t<1)frame.current=requestAnimationFrame(step)
   else{
    current.style.cssText='visibility:hidden'
    incoming.style.cssText='visibility:visible'
    busy.current=false
   }
  }
  step(start)
 }
 useEffect(()=>{
  if(paused)return
  const id=setInterval(()=>{if(!document.hidden&&scrollY<innerHeight*.7)change((index+1)%3)},5200)
  return ()=>clearInterval(id)
 },[index,paused])
 useEffect(()=>()=>cancelAnimationFrame(frame.current),[])
 return <div ref={root} className="kr-scene">
  <div className="kr-stack">{slides.map(([title],i)=><div key={title} className="kr-pane">
   <div className="kr-photo"><img src={photo(i)} alt="" fetchPriority={i===0?'high':'auto'}/></div>
   <div className="kr-title" aria-hidden="true">{title.split(' ').map((word,j)=><span key={word}><b style={{animationDelay:250+j*90+'ms'}}>{word}</b></span>)}</div>
  </div>)}<div className="kr-mist"/></div>
  <div className="kr-cloud"><i/><i/></div><div className="kr-high"/><div className="kr-fade"/>
  <div className="kr-rail" style={{'--pos':2-index} as React.CSSProperties}>
   <div className="kr-orbit"><div key={index} className="kr-caption"><strong>{slides[index][1]}</strong><p>{slides[index][2]}</p></div></div>
   {[2,1,0].map((n,i)=><div key={n} style={{animationDelay:350+140*i+'ms'}}>
    <button aria-label={slides[n][1]} aria-pressed={index===n} onClick={()=>change(n)}><img src={photo(i+4)} alt=""/></button>
   </div>)}
  </div>
  <button className="kr-play" onClick={()=>pause(!paused)} aria-label={paused?'播放轮播':'暂停轮播'}>{paused?<Play/>:<Pause/>}</button>
 </div>
}

const pageSize=6
function Pager({page,total,go}:{page:number;total:number;go:(n:number)=>void}){
 const first=Math.max(1,Math.min(page-2,total-4))
 const pages=Array.from({length:Math.min(5,total)},(_,i)=>first+i)
 return <nav className="kr-pages" aria-label="案例分页">
  <button aria-label="上一页" disabled={page===1} onClick={()=>go(page-1)}><ChevronLeft/></button>
  <div className="kr-segments" style={{'--index':page-first} as React.CSSProperties}>
   {pages.map(n=><button key={n} aria-label={'第 '+n+' 页'} aria-current={page===n?'page':undefined} onClick={()=>go(n)}>{n}</button>)}
  </div>
  <button aria-label="下一页" disabled={page===total} onClick={()=>go(page+1)}><ChevronRight/></button>
  {total>5&&<label>跳至<input key={page} aria-label="跳转页码" type="number" inputMode="numeric" min={1} max={total} defaultValue={page}
   onKeyDown={e=>{if(e.key==='Enter')e.currentTarget.blur()}}
   onBlur={e=>{const n=e.currentTarget.valueAsNumber;if(Number.isInteger(n)&&n>=1&&n<=total)go(n);else e.currentTarget.value=String(page)}}/> / {total} 页</label>}
 </nav>
}

function FilterMenu({filter:f}:{filter:{icon:typeof Compass;name:string;value:string;options:{id:string;name:string}[];change:(v:string)=>void}}){
 const [expanded,set]=useState(false)
 const trigger=useRef<HTMLButtonElement>(null)
 useLayoutEffect(()=>{
  if(!expanded||!trigger.current)return
  const rect=trigger.current.getBoundingClientRect()
  if(rect.top<92||rect.bottom+Math.min(310,innerHeight*.4)>innerHeight){
   trigger.current.scrollIntoView({block:'start',behavior:reduced()?'instant':'smooth'})
  }
 },[expanded])
 const options=[{id:'',name:'全部'+f.name.slice(2)},...f.options]
 const selected=options.find(o=>o.id===f.value)||options[0]
 const close=()=>{set(false);trigger.current?.focus({preventScroll:true})}
 return <div className="kr-filter" onBlur={e=>{if(!e.currentTarget.contains(e.relatedTarget))set(false)}}
  onKeyDown={e=>{
   if(e.key==='Escape'){e.preventDefault();close();return}
   if(!['ArrowDown','ArrowUp','Home','End'].includes(e.key))return
   e.preventDefault()
   const items=Array.from(e.currentTarget.querySelectorAll<HTMLButtonElement>('[role=menuitemradio]'))
   const i=items.indexOf(e.target as HTMLButtonElement)
   set(true)
   const next=e.key==='Home'?0:e.key==='End'?items.length-1:i<0?options.indexOf(selected):(i+(e.key==='ArrowDown'?1:-1)+items.length)%items.length
   requestAnimationFrame(()=>items[next]?.focus())
  }}>
  <button type="button" ref={trigger} className="kr-trigger" data-selected={!!selected.id} aria-label={f.name+'，'+selected.name} title={selected.name} onPointerDown={e=>e.currentTarget.focus({preventScroll:true})} aria-haspopup="menu" aria-expanded={expanded} onClick={()=>set(!expanded)}>
   <f.icon size={18} aria-hidden="true"/>
   <span key={selected.id}>{selected.id ? selected.name : <><span className="kr-prefix">{f.name.slice(0,2)}</span>{f.name.slice(2)}</>}</span>
   <ChevronDown size={15} aria-hidden="true"/>
  </button>
  <div className="kr-options" role="menu" aria-label={f.name} aria-hidden={!expanded} inert={!expanded}>
   {options.map(o=><button type="button" key={o.id} role="menuitemradio" aria-checked={o===selected}
    onClick={()=>{f.change(o.id);close()}}>{o.name}{o===selected&&<Check/>}</button>)}
  </div>
 </div>
}

export function ProjectLibrary({db}:{db:Database}){
 const params=new URLSearchParams(location.search)
 const val=(key:string)=>params.get(key)||''
 const [dark,setDark]=useState(false)
 const zones=getZones(db),all=db.cases.filter(c=>c.status==='published')
 const zone=val('zone'),category=val('category'),tech=val('tech'),q=val('q')
 const base=all.filter(c=>!zone||c.zone===zone)
 const categories=db.categories.filter(k=>base.some(c=>c.category===k.id))
 const subset=base.filter(c=>!category||c.category===category)
 const tags=[...new Set(subset.flatMap(c=>split(c.stack)))]
 const results=subset.filter(c=>(!tech||split(c.stack).includes(tech))&&
  [c.title,c.summary,c.stack,c.major,c.tags,categories.find(k=>k.id===c.category)?.name].join(' ').toLowerCase().includes(q.trim().toLowerCase()))
 useSearchAnalytics(q,results.length)
 const total=Math.ceil(results.length/pageSize)
 const page=Math.max(1,Math.min(total,Math.trunc(Number(val('page')))||1))
 const visible=results.slice((page-1)*pageSize,page*pageSize)
 function go(n:number){
  if(n===page)return
  update({page:String(n)})
  requestAnimationFrame(()=>{
   document.getElementById('case-results')?.focus({preventScroll:true})
   show()
  })
 }
 function update(values:Record<string,string>){
  const query=new URLSearchParams(location.search)
  query.set('view','all')
  query.delete('page')
  for(const [key,value] of Object.entries(values))value?query.set(key,value):query.delete(key)
  visitPage('/cases?'+query,!values.page)
 }
 function show(){
  document.getElementById('case-results')?.scrollIntoView({behavior:reduced()?'instant':'smooth'})
 }
 const filters=[
  {icon:Compass,name:'专业方向',value:zone,options:zones,change:(zone:string)=>update({zone,category:'',tech:''})},
  {icon:Layers,name:'项目分类',value:category,options:categories,change:(category:string)=>update({category,tech:''})},
  {icon:Code2,name:'技术标签',value:tech,options:tags.map(name=>({name,id:name})),change:(tech:string)=>update({tech})}
 ]
 const reset=()=>update({zone:'',category:'',tech:'',q:''})
 return <div className="home-experience" data-dark={dark}>
  <OceanStickyNav homePath="/" dark={dark} toggleTheme={()=>setDark(!dark)}/>
  <div className="kr">
  <div className="kr-hero"><Panorama/>
   <form onSubmit={e=>{e.preventDefault();show()}}>
    <label><Search size={20} aria-hidden="true"/><input type="search" aria-label="搜索案例" value={q} placeholder="搜索项目、专业或技术" onChange={e=>update({q:e.target.value})}/></label>
    {filters.map(f=><FilterMenu key={f.name} filter={f}/>)}
    <button className="kr-submit" aria-label="查看结果"><span>查看结果</span><ArrowRight size={18}/></button>
   </form>
  </div>
  <section id="case-results" tabIndex={-1} aria-labelledby="library-title">
   <div className="kr-row">
    <HomeHeading id="library-title" label="项目案例" title="全部项目案例"/>
    <div className="kr-actions"><span aria-live="polite">{results.length} 个项目</span>
     {(zone||category||tech||q)&&<button onClick={reset}><RotateCcw size={16}/>清空筛选</button>}
     <a href="/cases">精选案例 <ArrowUpRight size={16}/></a>
    </div>
   </div>
   <div className="kr-grid" key={JSON.stringify([page,zone,category,tech,q])}>{visible.map(c=><ProjectCard key={c.id} db={db} c={c}/>)}</div>
   {total>1&&<Pager page={page} total={total} go={go}/>}
   {!results.length&&<SiteStatus kind="empty" scope="section" title="没有匹配的案例" description="请更换关键词或清空筛选。"/>}
   <footer>项目示例 · 仅供选题与技术交流参考<a href="/#contact">联系咨询 ↗</a></footer>
  </section>
  </div>
 </div>
}
