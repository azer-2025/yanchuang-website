import {GraduationCap} from 'lucide-react'
import {type Case,type Database,split} from './model'
import {visitPage} from './navigation'
import {Artwork} from './ProjectArtwork'
import {caseTransition} from './caseTransition'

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
