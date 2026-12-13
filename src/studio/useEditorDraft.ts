import {useEffect,useRef,useState} from 'react'
import type {Case} from '../prototype/model'
import {api} from './api'
import {draftKey,readDraft,scheduleDraft,type Recovery} from './editorDraft'

const unavailable='本地自动保存不可用，请手动保存。'
export function useEditorDraft(value:Case,id?:string,version?:number){
 // Pin the version at entry: refreshing the project list is not a rebase.
 const [base]=useState(()=>({value,id,version:id?version:0}))
 const [loading,setLoading]=useState(true)
 const [key,setKey]=useState('')
 const [recovery,offer]=useState<Recovery|null>(null)
 const [status,tell]=useState('正在检查本地草稿…')
 const pending=useRef<ReturnType<typeof scheduleDraft>|null>(null)
 const stopped=useRef(false)
 useEffect(()=>{
  let live=true
  async function load(){
   try{
    if(base.version===undefined)throw new Error('Missing version')
    const {draftScope}=await api<{draftScope:string}>('admin/session')
    if(!live||stopped.current)return
    const k=draftKey(draftScope,base.id)
    offer(readDraft(sessionStorage.getItem(k),base.version,base.id))
    setKey(k)
    tell('草稿仅保存在当前标签页，退出登录后清除。')
   }catch{if(live)tell(unavailable)}
   finally{if(live)setLoading(false)}
  }
  void load()
  function flush(){pending.current?.flush()}
  function hide(){if(document.hidden)flush()}
  function stop(){stopped.current=true;pending.current?.cancel()}
  window.addEventListener('yc-expired',stop)
  window.addEventListener('pagehide',flush)
  document.addEventListener('visibilitychange',hide)
  return ()=>{
   live=false
   flush()
   window.removeEventListener('yc-expired',stop)
   window.removeEventListener('pagehide',flush)
   document.removeEventListener('visibilitychange',hide)
  }
 },[base])

 useEffect(()=>{
  if(!key||recovery||stopped.current||value===base.value)return
  tell('正在保存到本地…')
  pending.current?.cancel()
  pending.current=scheduleDraft(()=>{
   try{
    const when=Date.now()
    sessionStorage.setItem(key,JSON.stringify({version:base.version,when,data:value}))
    tell('已自动保存到当前标签页 '+new Date(when).toLocaleTimeString()+'，尚未提交。')
   }catch{tell(unavailable)}
  })
 },[key,value,base,recovery])

 function remove(){
  try{if(key)sessionStorage.removeItem(key)}
  catch{tell(unavailable);setKey('');offer(null);return}
  offer(null)
  if(key)tell('本地草稿已清除。')
 }
 function saved(){
  stopped.current=true
  pending.current?.cancel()
  remove()
 }

 return {version:base.version,loading,status,recovery,remove,saved,accept:()=>offer(null)}
}
