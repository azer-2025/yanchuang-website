import {useState} from 'react'
import {ArrowDown,ArrowUpRight,ChevronDown,ChevronRight,Cpu,Code2,Boxes,Palette,
  Radio,Network,SlidersHorizontal,Database,ChartColumn,BrainCircuit,PanelsTopLeft,
  Workflow,Plug,Cog,Settings2,BriefcaseBusiness,Activity,Lightbulb,Layers,BookOpen} from 'lucide-react'
import {BusinessZone,zonePath} from './business'
import {Database as SiteData} from './model'
import {guideContent} from './guideContent'
import {DesignAnatomy} from './DesignAnatomy'
import {OceanStickyNav} from './OceanStickyNav'
import {HomeHeading} from './HomeHeading'
import {Artwork} from './ProjectArtwork'
import {visitPage} from './navigation'
import './professional-guide.css'

const fields={
 embedded:{icon:Cpu,label:'嵌入式',topics:[Cpu,Radio,Network,SlidersHorizontal]},
 software:{icon:Code2,label:'软件开发',topics:[Database,ChartColumn,BrainCircuit,PanelsTopLeft]},
 mechanical:{icon:Boxes,label:'机械机电',topics:[Workflow,Plug,Cog,Settings2]},
 management:{icon:Palette,label:'经管艺术体育',topics:[BriefcaseBusiness,ChartColumn,Palette,Activity]}
}

function Topics({zone}:{zone:BusinessZone}){
 const {directions}=guideContent[zone.id]
 const [index,select]=useState(0)
 const topic=directions[index]
 return <section className="pg-block" id="design-directions">
  <HomeHeading id="topics-heading" label="选题指南" title="选择你的研究方向"/>
  <div className="pg-explorer">
   <div className="pg-options" role="group" aria-label="选题方向">
    {directions.map((item,i)=>{
     const Icon=fields[zone.id].topics[i]
     return <button key={item.name} aria-pressed={index===i} aria-controls="topic-panel" onClick={()=>select(i)}>
      <i><Icon/></i>{item.name}<ChevronRight/>
     </button>
    })}
   </div>
   <div className="pg-panel" id="topic-panel" aria-live="polite">
    <div key={index} className="pg-enter">
     <h3>{topic.name}</h3><p>{topic.intro}</p>
     <div className="pg-tech">{topic.tech.map(t=><span key={t}>{t}</span>)}</div>
     <div className="pg-notes">
      <div><b><Layers/>设计内容</b><p>{topic.contents}</p></div>
      <div><b><Lightbulb/>选题建议</b><p>{topic.insight}</p></div>
     </div>
    </div>
   </div>
  </div>
 </section>
}

export function ProfessionalGuide({zone,db,zones}:{zone:BusinessZone;db:SiteData;zones:BusinessZone[]}){
 const [dark,setDark]=useState(false)
 const data=guideContent[zone.id]
 const projects=db.cases.filter(c=>c.status==='published'&&c.zone===zone.id)
 const library='/cases?view=all&zone='+zone.id
 return <div className="home-experience pg" data-dark={dark}>
  <OceanStickyNav homePath="/" dark={dark} toggleTheme={()=>setDark(!dark)}/>
  <div className="pg-wrap">
   <nav className="pg-switch" aria-label="切换专业专区" style={{'--current':zones.indexOf(zone)} as React.CSSProperties}>
    {zones.map(z=>{
     const {icon:Icon,label}=fields[z.id]
     return <a key={z.id} href={zonePath(z.id)} aria-current={z.id===zone.id?'page':undefined}
      onClick={e=>{
       if(e.ctrlKey||e.metaKey||e.altKey||e.shiftKey||e.button!==0)return
       e.preventDefault()
       if(z.id!==zone.id)visitPage(zonePath(z.id))
      }}><Icon/>{label}</a>
    })}
   </nav>
   <div key={zone.id} className="pg-enter">
    <header className="pg-hero">
     <div><span className="home-label"><BookOpen size={19}/>专业专区</span>
      <h1>{zone.name}</h1>
      <p>{zone.intro}</p>
      <div className="pg-links"><a className="home-action" href="#design-directions">探索选题 <ArrowDown/></a>
       {projects.length>0&&<a className="home-action home-action-secondary" href="#case-results">相关案例 <span>{db.publishedByZone?.[zone.id]??projects.length}</span></a>}
      </div>
     </div>
     <figure><img src={'/media/guides/'+zone.id+'.jpg'} alt={data.caption}/>
      <figcaption>{data.lead}</figcaption>
     </figure>
    </header>
    <Topics zone={zone}/>
    <section id="case-results" className="pg-block">
     <div className="pg-heading"><HomeHeading id="projects-heading" label="项目案例" title="看看这个方向的项目"/>
      <a className="home-action home-action-secondary" href={projects.length?library:'/cases?view=all'}>{projects.length?'查看本专业全部案例':'全部项目案例'} <ArrowUpRight/></a>
     </div>
     <div className="pg-projects">{projects.slice(0,3).map(c=>
      <a key={c.id} href={'/cases/'+encodeURIComponent(c.id)}>
       <Artwork c={c}/><div><h3>{c.title}<ArrowUpRight/></h3><p>{c.summary}</p></div>
      </a>)}</div>
     {!projects.length&&<p>该专业暂无已发布的项目，可以先查看其他方向。</p>}
    </section>
    <section className="pg-block">
     <HomeHeading id="guide-steps" label="实践指南" title="从选题到验证"/>
     <div className="pg-steps">{data.insights.map(([label,text],i)=>
      <article key={label}><span>0{i+1}</span><h3>{label.split('：').pop()}</h3><p>{text}</p></article>)}</div>
     <details className="pg-diagram"><summary><Workflow/>查看{fields[zone.id].label}设计拆解图<ChevronDown/></summary>
      <DesignAnatomy zone={zone.id}/>
     </details>
    </section>
    <footer id="contact"><div><h2>已有题目，想聊聊下一步？</h2><p>带上任务书和目前的进度，一起梳理具体问题。</p></div>
     <a href="/#contact" className="home-action">联系咨询 <ArrowUpRight/></a>
    </footer>
   </div>
  </div>
 </div>
}
