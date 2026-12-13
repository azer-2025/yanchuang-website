import {StrictMode,lazy,Suspense,useEffect,useState} from 'react'
import {createRoot} from 'react-dom/client'
import {preload} from 'react-dom'
import {oceanMedia} from './prototype/oceanMedia'
import {api,type Snapshot} from './studio/api'
const Studio=lazy(()=>import('./studio/Studio'))
type PublicContent={snapshot:Snapshot;Website:typeof import('./prototype/App').PrototypeApp}
function PublicSite(){
 if((location.pathname==='/'||location.pathname==='/ocean-preview')&&!location.hash){
  preload(oceanMedia.surfacePoster,{as:'image',fetchPriority:'high'})
 }
 const [content,setContent]=useState<PublicContent>()
 const [offline,setOffline]=useState(false)
 useEffect(()=>{
  const website=import('./prototype/App')
  let alive=true
  async function refresh(){
   try{
    const [snapshot,{PrototypeApp}]=await Promise.all([api<Snapshot>('projects'),website])
    if(!alive)return
    setContent(last=>last?.snapshot.revision===snapshot.revision?last:{snapshot,Website:PrototypeApp})
    setOffline(false)
   }catch{if(alive)setOffline(true)}
  }
  const channel=new BroadcastChannel('yc-content')
  channel.onmessage=refresh
  window.addEventListener('focus',refresh)
  refresh()
  return ()=>{alive=false;channel.close();window.removeEventListener('focus',refresh)}
 },[])
 if(!content)return offline?<main style={{padding:'12vh 10vw'}}><h2>服务暂时不可用</h2><p>请稍后重试。</p><button onClick={()=>location.reload()}>重新连接</button></main>:null
 const {Website,snapshot}=content
 return <Website db={snapshot.data}/>
}
createRoot(document.getElementById('root')!).render(<StrictMode><Suspense fallback={null}>
 {/^\/admin(?:\/|$)/.test(location.pathname)?<Studio/>:<PublicSite/>}
</Suspense></StrictMode>)
