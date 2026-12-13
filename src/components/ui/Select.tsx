import {useId,useLayoutEffect,useRef,useState} from 'react'
import {ArrowDownUp,Check,ChevronDown,Compass,Layers3} from 'lucide-react'

import './ui.css'
export type SelectProps = {
 label:string
 showLabel?:boolean
 kind?:'zone'|'category'|'order'
 options:readonly {id:string,name:string}[]
 value:string
 onChange:(id:string)=>void
}

export function Select({label,showLabel,kind='zone',options,value,onChange}:SelectProps){
 const id=useId()
 const trigger=useRef<HTMLButtonElement>(null)
 const list=useRef<HTMLDivElement>(null)
 const [open,setOpen]=useState(false)
 const [active,highlight]=useState(0)
 const selected=options.findIndex(o=>o.id===value)
 const Icon={zone:Compass,category:Layers3,order:ArrowDownUp}[kind]

 useLayoutEffect(()=>{
  if(!open)return
  const button=trigger.current!, menu=list.current!
  function position(){
   const {top,bottom}=button.getBoundingClientRect()
   const below=window.innerHeight-bottom
   menu.dataset.up=String(below<Math.min(menu.scrollHeight+20,310)&&top>below)
   menu.style.setProperty('--room',Math.max(top,below)-20+'px')
  }
  function outside(e:PointerEvent){
   if(!button.parentElement?.contains(e.target as Node))setOpen(false)
  }
  position()
  window.addEventListener('resize',position)
  document.addEventListener('pointerdown',outside)
  return ()=>{
   window.removeEventListener('resize',position)
   document.removeEventListener('pointerdown',outside)
  }
 },[open])

 useLayoutEffect(()=>{
  if(open)list.current?.children[active]?.scrollIntoView({block:'nearest'})
 },[open,active])

 function expand(){
  highlight(Math.max(selected,0))
  setOpen(true)
 }
 function choose(index:number){
  const item=options[index]
  if(item&&item.id!==value)onChange(item.id)
  setOpen(false)
  trigger.current?.focus({preventScroll:true})
 }

 return <div className="yc-select ui-select" data-labelled={showLabel}>
  {showLabel&&<span>{label}</span>}
  <div className="yc-select-box">
   <button ref={trigger} type="button" role="combobox" aria-label={label}
    disabled={!options.length} aria-expanded={open} aria-controls={id}
    aria-activedescendant={open?id+'-'+active:undefined} data-selected={!!value}
    onClick={()=>open?setOpen(false):expand()} onBlur={()=>setOpen(false)}
    onKeyDown={e=>{
     if(open&&(e.key==='Enter'||e.key===' ')){e.preventDefault();choose(active);return}
     if(e.key==='Escape'&&open){e.stopPropagation();setOpen(false);return}
     if(!['ArrowDown','ArrowUp','Home','End'].includes(e.key))return
     e.preventDefault()
     if(e.key==='Home'||e.key==='End'){
      setOpen(true);highlight(e.key==='Home'?0:options.length-1)
     }else if(!open)expand()
     else highlight(i=>Math.max(0,Math.min(options.length-1,i+(e.key==='ArrowDown'?1:-1))))
    }}>
    <Icon/><span>{options[selected]?.name||options[0]?.name||label}</span><ChevronDown/>
   </button>
   <div ref={list} role="listbox" id={id} aria-label={label} inert={!open}
    onMouseDown={e=>e.preventDefault()}>
    {options.map(({id:key,name},i)=><div key={key} id={id+'-'+i} role="option"
     aria-selected={i===selected} data-active={active===i}
     onPointerMove={()=>highlight(i)} onClick={()=>choose(i)}>
     <span>{name}</span>{i===selected&&<Check/>}
    </div>)}
   </div>
  </div>
 </div>
}
