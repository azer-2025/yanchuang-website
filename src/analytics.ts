import {useEffect} from 'react'
import {topics,type PageCode,type Topic} from './analyticsSchema'
import {isZone} from './prototype/business'

const storageKey='yc:daily-visitor'
let memory=''
function optedOut(){
 return navigator.doNotTrack==='1'||(navigator as Navigator & {globalPrivacyControl?:boolean}).globalPrivacyControl===true
}
function dailyId(){
 const day=new Date(Date.now()+8*3600000).toISOString().slice(0,10)
 try{
  const saved=localStorage.getItem(storageKey)
  if(saved?.startsWith(day+':')&&/^[a-f0-9]{32}$/.test(saved.slice(11)))return saved.slice(11)
 }catch{/* Storage is optional. */}
 if(!memory.startsWith(day+':')){
  const bytes=crypto.getRandomValues(new Uint8Array(16))
  memory=day+':'+Array.from(bytes,b=>b.toString(16).padStart(2,'0')).join('')
  try{localStorage.setItem(storageKey,memory)}catch{/* Tab lifetime only. */}
 }
 return memory.slice(11)
}
type EventData={page:PageCode;project?:string;kind:'view'|'click'|'qr'}|
 {page:'library';kind:'search';topic:Topic;empty:boolean}

async function send(event:EventData){
 try{
  if(optedOut())return
  await fetch('/api/analytics',{method:'POST',mode:'same-origin',credentials:'omit',referrerPolicy:'no-referrer',
   headers:{'Content-Type':'application/json','X-YC-Client':'studio'},keepalive:true,
   body:JSON.stringify({...event,visitor:dailyId()})})
 }catch{/* Best effort only. No retry or interaction with public rendering. */}
}
function pageFor(path:string,library:boolean,project?:string):PageCode|undefined{
 if(path==='/')return 'home'
 if(path==='/cases')return library?'library':'archive'
 if(path==='/detail'&&project)return 'detail'
 if(path==='/other')return 'other'
 if(path==='/computer')return 'software'
 const zone=/^\/directions\/([a-z]+)$/.exec(path)?.[1]
 if(isZone(zone))return zone
}

const qrSelector='img[alt="微信咨询二维码"], .p-qr img, img[data-analytics-qr]'
export function usePublicAnalytics(path:string,library:boolean,project?:string){
 const page=pageFor(path,library,project)
 useEffect(()=>{
  if(!page||optedOut())return
  const track=(kind:'view'|'click'|'qr')=>void send({page,project,kind})
  // The first StrictMode effect is cleaned up before this task runs.
  const timer=setTimeout(()=>track('view'),0)
  function click(e:MouseEvent){
   if(!(e.target instanceof Element))return
   const target=e.target.closest('[data-analytics-consult],a[href$="#contact"]')
   if(!target||target instanceof HTMLAnchorElement&&target.origin!==location.origin)return
   track('click')
  }
  document.addEventListener('click',click,true)
  let counted=false
  const visible=new Set<HTMLImageElement>()
  function check(){
   if(!counted&&!document.hidden&&Array.from(visible).some(img=>img.isConnected&&img.matches(qrSelector)&&img.complete&&img.naturalWidth>0)){
    counted=true
    observer?.disconnect()
    track('qr')
   }
  }
  const observer=typeof IntersectionObserver==='undefined'?undefined:new IntersectionObserver(entries=>{
   for(const entry of entries){
    const img=entry.target as HTMLImageElement
    if(entry.isIntersecting&&entry.intersectionRatio>=.5)visible.add(img)
    else visible.delete(img)
   }
   check()
  },{threshold:.5})
  document.querySelectorAll(qrSelector).forEach(img=>observer?.observe(img))
  function loaded(e:Event){
   if(!counted&&e.target instanceof HTMLImageElement&&e.target.matches(qrSelector)){
    observer?.observe(e.target)
    check()
   }
  }
  document.addEventListener('load',loaded,true)
  document.addEventListener('visibilitychange',check)
  return ()=>{
   clearTimeout(timer)
   observer?.disconnect()
   document.removeEventListener('click',click,true)
   document.removeEventListener('load',loaded,true)
   document.removeEventListener('visibilitychange',check)
  }
 },[page,project])
}

export function useSearchAnalytics(query:string,count:number){
 const normalized=query.trim().toLowerCase()
 const empty=count===0
 useEffect(()=>{
  if(!normalized||optedOut())return
  const topic=topics.find(term=>term.toLowerCase()===normalized)??'其他'
  const timer=setTimeout(()=>void send({kind:'search',page:'library',topic,empty}),650)
  return ()=>clearTimeout(timer)
 },[normalized,empty])
}