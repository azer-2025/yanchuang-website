import {flushSync} from 'react-dom'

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
