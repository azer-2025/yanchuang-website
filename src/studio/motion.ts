import {useLayoutEffect,useRef,useState} from 'react'
import {flushSync} from 'react-dom'

const reduced=()=>matchMedia('(prefers-reduced-motion: reduce)').matches

// Keep one moving highlight; a new selection can redirect an unfinished slide.
export function useIndicator<T extends HTMLElement=HTMLElement>(value:string){
 const ref=useRef<T>(null)
 useLayoutEffect(()=>{
  const host=ref.current
  const selected=host?.querySelector<HTMLElement>('[aria-current=page],[aria-pressed=true]')
  if(!host||!selected)return
  function position(){
   if(!host||!selected)return
   host.style.setProperty('--offset',`translate3d(${selected.offsetLeft}px,${selected.offsetTop}px,0)`)
   host.style.setProperty('--indicator-w',selected.offsetWidth+'px')
   host.style.setProperty('--indicator-h',selected.offsetHeight+'px')
  }
  position()
  if(host.scrollWidth>host.clientWidth){
   host.scrollTo({left:selected.offsetLeft+(selected.offsetWidth-host.clientWidth)/2,behavior:reduced()?'instant':'smooth'})
  }
  const frame=requestAnimationFrame(()=>host.dataset.ready='true')
  const observer=new ResizeObserver(position)
  observer.observe(host)
  observer.observe(selected)
  return ()=>{cancelAnimationFrame(frame);observer.disconnect()}
 },[value])
 return ref
}

export function usePageMotion(tab:string,order:string[]){
 const view=useRef<HTMLDivElement>(null)
 const pending=useRef<Animation|null>(null)
 const [target,select]=useState(tab)
 useLayoutEffect(()=>()=>{pending.current?.cancel()},[])
 async function move(next:string,depth:number,commit:()=>void){
  const el=view.current
  select(next)
  pending.current?.cancel()
  pending.current=null
  if(el)el.inert=false
  if(!el||reduced()||(!depth&&next===tab)){
   commit()
   window.scrollTo({top:0,behavior:'instant'})
   return
  }
  const dy=depth?0:order.indexOf(next)<order.indexOf(tab)?-1:1
  const out=el.animate([{},{
   opacity:0,transform:`translate(${-depth*18}px,${-dy*10}px) scale(.99)`,filter:'blur(2px)'
  }],{duration:160,easing:'cubic-bezier(.4,0,1,1)',fill:'forwards'})
  pending.current=out
  el.inert=true
  try{await out.finished}catch{return}
  if(out!==pending.current)return
  pending.current=null
  flushSync(commit)
  el.inert=false
  out.cancel()
  window.scrollTo({top:0,behavior:'instant'})
  const blocks=el.querySelectorAll<HTMLElement>(':scope > .yc-head, fieldset > .yc-head, fieldset section')
  let i=0
  for(const block of blocks){
   const rect=block.getBoundingClientRect()
   if(!rect.height||rect.top>=innerHeight||rect.bottom<=0)continue
   block.animate([
    {opacity:0,transform:`translate(${depth*28}px,${dy*22}px)`,filter:'blur(3px)'},
    {opacity:1,transform:'none',filter:'none'}
   ],{duration:520,delay:Math.min(i++,14)*38,easing:'cubic-bezier(.22,1,.36,1)',fill:'backwards'})
  }
 }
 return {view,target,move}
}
