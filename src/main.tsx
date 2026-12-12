import {StrictMode,lazy,Suspense,useEffect,useState} from 'react'
import {createRoot} from 'react-dom/client'
import {api,type Snapshot} from './studio/api'
const Studio=lazy(()=>import('./studio/Studio'))
const Website=lazy(()=>import('./prototype/App').then(m=>({default:m.PrototypeApp})))
function PublicSite(){
 const [content,setContent]=useState<Snapshot>()
 const [offline,setOffline]=useState(false)
 useEffect(()=>{
  let alive=true
  async function refresh(){
   try{
    const result=await api<Snapshot>('projects')
    if(!alive)return
    setContent(last=>last?.revision===result.revision?last:result)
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
 return <Website db={content.data}/>
}
createRoot(document.getElementById('root')!).render(<StrictMode><Suspense fallback={null}>
 {/^\/admin(?:\/|$)/.test(location.pathname)?<Studio/>:<PublicSite/>}
</Suspense></StrictMode>)
