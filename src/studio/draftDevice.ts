import {devicePrefix,draftKey,endKey,readDraft,type Recovery} from './editorDraft.ts'
import type {Case} from '../prototype/model'

export type DraftSession={draftScope:string;secret:string;expires:number}
type Slot={area:Storage;key:string}
export type Copy=Slot&{recovery:Recovery;durable:boolean}
const utf8=new TextEncoder()
const bytes=(s:string)=>Uint8Array.from(atob(s),c=>c.charCodeAt(0))
function base64(b:Uint8Array){
 let text=''
 for(let i=0;i<b.length;i+=8192)text+=String.fromCharCode(...b.subarray(i,i+8192))
 return btoa(text)
}

export async function openDraftStore(session:DraftSession,version:number,id?:string){
 const legacy=draftKey(session.draftScope,id)
 const expires=session.expires
 if(!Number.isSafeInteger(expires)||expires<=Date.now())throw Error('Expired session')
 let tab:Storage|undefined,device:Storage|undefined,epoch:string|null=null
 try{tab=sessionStorage}catch{/* browser storage disabled */}
 const tabTag=devicePrefix+expires+':'+encodeURIComponent(legacy)+':'
 let tag=tabTag
 let cipher:CryptoKey|undefined
 try{
  const area=localStorage
  epoch=area.getItem(endKey)
  const hash=await crypto.subtle.digest('SHA-256',utf8.encode(legacy))
  cipher=await crypto.subtle.importKey('raw',bytes(session.secret),'AES-GCM',false,['encrypt','decrypt'])
  tag=devicePrefix+expires+':'+base64(new Uint8Array(hash))+':'
  device=area
 }catch{/* Only the original per-tab fallback is permitted without encryption. */}
 if(!device&&!tab)throw Error('Storage unavailable')
 let stopped=false
 function active(){
  return !stopped&&Date.now()<expires&&(!device||epoch===device.getItem(endKey))
 }
 const copies:Copy[]=[]
 for(const area of [device,tab]){
  if(!area)continue
  for(let n=area.length-1;n>=0;n--){
   const key=area.key(n)
   if(!key)continue
   if(key.startsWith(devicePrefix)&&Number(key.split(':')[3])<=Date.now()){
    area.removeItem(key);continue
   }
   if(area===tab?key!==legacy&&!key.startsWith(tabTag):!key.startsWith(tag))continue
   const raw=area.getItem(key)
   if(raw===null)continue
   let recovery:Recovery|null=null
   try{
    let text=raw
    if(area===device){
     const sealed=bytes(raw)
     const clear=await crypto.subtle.decrypt({name:'AES-GCM',iv:sealed.subarray(0,12),additionalData:utf8.encode(key)},cipher!,sealed.subarray(12))
     text=new TextDecoder().decode(clear)
    }
    recovery=readDraft(text,version,id)
   }catch{/* Keep undecryptable drafts until the owner decides what to do. */}
   copies.push({key,area,durable:area===device,recovery:recovery||{kind:'invalid'}})
  }
 }
 if(!active())throw Error('Session changed')
 const when=({recovery}:Copy)=>recovery.kind==='invalid'?0:recovery.saved.when
 copies.sort((a,b)=>when(b)-when(a))

 // Each write has a fresh immutable key. No tab can overwrite a different tab's
 // version, even if both started from the same recovery or finished out of order.
 let lastDevice:Slot|undefined,lastTab:Slot|undefined
 let generation=0
 function stage(data:Case){
  const current=++generation
  const raw=JSON.stringify({version,when:Date.now(),data})
  const uid=crypto.randomUUID()
  const key=tag+uid
  let sealed:string|undefined
  const ready=(async()=>{
   if(!cipher)return
   const iv=crypto.getRandomValues(new Uint8Array(12))
   const encrypted=await crypto.subtle.encrypt({name:'AES-GCM',iv,additionalData:utf8.encode(key)},cipher,utf8.encode(raw))
   const combined=new Uint8Array(12+encrypted.byteLength)
   combined.set(iv);combined.set(new Uint8Array(encrypted),12)
   sealed=base64(combined)
  })().catch(()=>{/* Never fall back to plaintext in persistent storage. */})
  function flush(){
   if(current!==generation||!active())return 'stopped'
   let target:Storage|undefined
   if(device&&sealed){
    try{device.setItem(key,sealed);target=device}catch{/* quota, blocked storage */}
   }
   const slot=target?key:tabTag+uid
   if(!target&&tab){tab.setItem(slot,raw);target=tab}
   if(!target)throw Error('Storage unavailable')
   // Keep the last durable copy when the replacement only fits in this tab.
   if(lastTab&&lastTab.key!==slot)lastTab.area.removeItem(lastTab.key)
   if(target===device){
    lastTab=undefined
    if(lastDevice&&lastDevice.key!==slot)lastDevice.area.removeItem(lastDevice.key)
    lastDevice={area:target,key:slot}
   }else lastTab={area:target,key:slot}
   return target===device?'device':'tab'
  }
  return {ready,flush}
 }
 function stop(){stopped=true}
 function saved(source?:Copy){
  stop()
  if(lastDevice)lastDevice.area.removeItem(lastDevice.key)
  if(lastTab)lastTab.area.removeItem(lastTab.key)
  if(source)source.area.removeItem(source.key)
 }
 return {copies,tag,stage,stop,saved,durable:!!device}
}
export type DraftStore=Awaited<ReturnType<typeof openDraftStore>>
