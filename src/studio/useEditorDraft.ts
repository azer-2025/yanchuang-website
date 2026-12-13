import {useEffect,useLayoutEffect,useRef,useState} from 'react'
import type {Case} from '../prototype/model'
import {api} from './api'
import {scheduleDraft} from './editorDraft'
import {openDraftStore,type Copy,type DraftSession,type DraftStore} from './draftDevice'

const unavailable='自动保存不可用，离开前请手动保存。'
const sessionOnly='仅存当前标签页，关闭后将丢失。请手动保存。'
export function useEditorDraft(value:Case,id?:string,version?:number){
 // A project list refresh is not a rebase.
 const [base]=useState(()=>({value,id,version:id?version:0}))
 const [loading,setLoading]=useState(true)
 const [store,setStore]=useState<DraftStore>()
 const [copies,offer]=useState<Copy[]>([])
 const [status,tell]=useState('正在检查本地草稿…')
 const [concurrent,flag]=useState(false)
 const selected=useRef<Copy|undefined>(undefined)
 const recovered=useRef<Case|undefined>(undefined)
 const pending=useRef<ReturnType<typeof scheduleDraft>|null>(null)
 const stopped=useRef(false)
 const unsafe=useRef(false)
 useEffect(()=>{
  let live=true,current:DraftStore|undefined,timer:number|undefined
  async function load(){
   try{
    if(base.version===undefined)throw new Error('Missing version')
    const session=await api<DraftSession>('admin/draft-key')
    if(!live||stopped.current)return
    current=await openDraftStore(session,base.version,base.id)
    if(!live||stopped.current)return
    timer=window.setTimeout(()=>window.dispatchEvent(new Event('yc-expired')),Math.max(0,session.expires-Date.now()))
    offer(current.copies)
    setStore(current)
    tell(current.durable?'草稿加密保存在本机，登录有效期内可恢复。退出登录后清除。':sessionOnly)
   }catch{if(live)tell(unavailable)}
   finally{if(live)setLoading(false)}
  }
  void load()
  function flush(){pending.current?.flush()}
  function leave(event:BeforeUnloadEvent){
   flush()
   if(unsafe.current){event.preventDefault();event.returnValue=true}
  }
  function hide(){if(document.hidden)flush()}
  function stop(){stopped.current=true;unsafe.current=false;pending.current?.cancel();current?.stop()}
  function changed(event:StorageEvent){
   if(current&&event.newValue&&event.key?.startsWith(current.tag))flag(true)
  }
  window.addEventListener('yc-expired',stop)
  window.addEventListener('beforeunload',leave)
  window.addEventListener('pagehide',flush)
  window.addEventListener('storage',changed)
  document.addEventListener('visibilitychange',hide)
  return ()=>{
   live=false
   clearTimeout(timer)
   flush()
   window.removeEventListener('yc-expired',stop)
   window.removeEventListener('beforeunload',leave)
   window.removeEventListener('pagehide',flush)
   window.removeEventListener('storage',changed)
   document.removeEventListener('visibilitychange',hide)
  }
 },[base])

 useLayoutEffect(()=>{
  if(copies.length||stopped.current||value===base.value||value===recovered.current)return
  unsafe.current=true
  if(!store)return
  pending.current?.cancel()
  tell('正在保存到本地…')
  try{
   // Encrypt before the debounce expires, so pagehide can usually flush synchronously.
   const staged=store.stage(value)
   let flushed=false,finished=false
   function write(){
    flushed=true
    try{
     const result=staged.flush()
     if(result==='stopped')return
     finished=result==='device'
     unsafe.current=!finished
     tell(finished?'已加密保存到本机 '+new Date().toLocaleTimeString()+'，登录有效期内可恢复，尚未提交。':sessionOnly)
    }catch{tell(unavailable)}
   }
   pending.current=scheduleDraft(write)
   void staged.ready.then(()=>{if(flushed&&!finished)write()})
  }catch{tell(unavailable)}
 },[store,value,base,copies])

 function remove(copy:Copy){
  if(!window.confirm('确定丢弃这份草稿？删除后无法恢复。'))return
  try{copy.area.removeItem(copy.key);offer(items=>items.filter(item=>item!==copy))}
  catch{tell('无法清除本地草稿。')}
 }
 function saved(){
  stopped.current=true;unsafe.current=false
  pending.current?.cancel()
  try{store?.saved(selected.current)}catch{tell('服务器已保存，但本地副本清理失败。')}
 }

 return {version:base.version,loading,status,copies,concurrent,remove,saved,accept:(copy?:Copy,restored?:Case)=>{
  unsafe.current=!!copy&&!copy.durable
  recovered.current=restored
  if(copy)tell(!copy.durable?sessionOnly:'已恢复到编辑器，尚未提交。登录有效期内可再次恢复。')
  selected.current=copy
  offer([])
 }}
}
