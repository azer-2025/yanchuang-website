import {PageSkeleton} from './PageSkeleton'
import {StrictMode,lazy,Suspense,useEffect,useRef,useState} from 'react'
import {createRoot} from 'react-dom/client'
import {preload} from 'react-dom'
import {oceanMedia} from './prototype/oceanMedia'
import type {Snapshot} from './studio/api'
import {loadPublicSnapshot} from './publicApi'
import {publicRoute} from './publicHead'
import {SiteBoundary,SiteFallbackNotice,SiteStatus} from './siteStatus'

import {SystemSkeleton} from './prototype/systems/Skeleton'
const DirectExperience=lazy(()=>import('./prototype/systems/DirectExperience'))
const Studio=lazy(()=>import('./studio/Studio'))
const isStudio=publicRoute(location.pathname).admin
type PublicContent={snapshot:Snapshot;Website:typeof import('./prototype/App').PrototypeApp;stale:boolean}
const reload=()=>location.reload()

if(!isStudio&&(location.pathname==='/'||location.pathname==='/ocean-preview')&&(!location.hash||location.hash==='#home-intro')){
 preload(oceanMedia.surfacePoster,{as:'image',fetchPriority:'high'})
}

function PublicSite(){
 const [content,setContent]=useState<PublicContent>()
 const [problem,setProblem]=useState<'data'|'application'|null>(null)
 const [busy,setBusy]=useState(true)
 const refreshRef=useRef<()=>void>(()=>{})
 useEffect(()=>{
  let active:AbortController|undefined
  const website=import('./prototype/App')
  async function refresh(){
   active?.abort()
   const request=new AbortController()
   active=request
   setBusy(true)
   setProblem(null)
   try{
    const [{snapshot,stale},{PrototypeApp}]=await Promise.all([
     loadPublicSnapshot(request.signal),
     website.catch(()=>{throw new Error('public-app-load')}),
    ])
    if(!request.signal.aborted)setContent(previous=>({snapshot:previous?.snapshot.revision===snapshot.revision?previous.snapshot:snapshot,Website:PrototypeApp,stale}))
   }catch(error){
    if(!request.signal.aborted){
     setProblem(error instanceof Error&&error.message==='public-app-load'?'application':'data')
    }
   }finally{
    if(!request.signal.aborted)setBusy(false)
   }
  }
  let settled:AbortController|undefined
  const runTracked=()=>{
   const promise=refresh()
   const request=active
   void promise.finally(()=>{if(active===request)settled=request})
  }
  const requestOnEvent=()=>{if(active===settled||!active)runTracked()}
  let channel:BroadcastChannel|undefined
  try{if(typeof BroadcastChannel!=='undefined')channel=new BroadcastChannel('yc-content')}catch{/* focus and online still refresh */}
  refreshRef.current=runTracked
  if(channel)channel.onmessage=runTracked
  window.addEventListener('focus',requestOnEvent)
  window.addEventListener('online',requestOnEvent)
  runTracked()
  return ()=>{
   active?.abort()
   channel?.close()
   window.removeEventListener('focus',requestOnEvent)
   window.removeEventListener('online',requestOnEvent)
  }
 },[])
 if(!content){
  if(!problem)return <PageSkeleton/>
  return <SiteStatus kind="error" onRetry={problem==='application'?reload:()=>refreshRef.current()}/>
 }
 const {Website,snapshot,stale}=content
 return <>
  {(stale||problem)&&<SiteFallbackNotice busy={busy} onRetry={()=>refreshRef.current()} />}
  <Website db={snapshot.data} showDetailNotice={!stale&&!problem}/>
 </>
}

// A refreshed experience has no gallery behind it. Defer the public site and its data until exit.
function PublicEntry(){
 const [direct,setDirect]=useState(()=>location.pathname==='/cases'&&new URLSearchParams(location.search).has('system'))
 if(!direct)return <PublicSite/>
 const id=new URLSearchParams(location.search).get('system')||''
 return <Suspense fallback={<SystemSkeleton id={id}/>}>
  <DirectExperience leave={()=>setDirect(false)}/>
 </Suspense>
}

createRoot(document.getElementById('root')!).render(<StrictMode>
 <SiteBoundary fallback={()=><SiteStatus kind="error" onRetry={reload} retryLabel="刷新页面"/>}>
  <Suspense fallback={<PageSkeleton/>}>
   {isStudio?<Studio/>:<PublicEntry/>}
  </Suspense>
 </SiteBoundary>
</StrictMode>)
