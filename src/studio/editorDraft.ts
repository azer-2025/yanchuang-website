import type {Case,Media} from '../prototype/model'

const prefix='yc:editor:v1:'
type Saved={version:number;when:number;data:Case}
export type Recovery={kind:'ready'|'conflict';saved:Saved}|{kind:'invalid'}

export function draftKey(scope:string,id?:string){
 if(!/^[a-f0-9]{64}$/.test(scope))throw new Error('Missing draft scope')
 return prefix+scope+':'+(id?'project:'+id:'new')
}

export function clearEditorDrafts(){
 try{
  for(let i=sessionStorage.length-1;i>=0;i--){
   const key=sessionStorage.key(i)
   if(key?.startsWith(prefix))sessionStorage.removeItem(key)
  }
 }catch{/* Storage may be disabled; the next login also has a distinct namespace. */}
}

function validMedia(m?:Media){
 return m===undefined||!!m&&typeof m.name==='string'&&typeof m.id==='string'&&
  (m.kind==='image'||m.kind==='video')&&
  (m.src===undefined||typeof m.src==='string'&&/^\/(demo\/project-(demo\.webm|screen\.svg)|api\/files\/[a-f0-9-]{36})$/.test(m.src))
}

export function readDraft(raw:string|null,version:number,id?:string):Recovery|null{
 if(!raw)return null
 try{
  const saved:Saved=JSON.parse(raw),c=saved.data
  if(Number.isSafeInteger(saved.version)&&Number.isFinite(saved.when)&&
   typeof c.id==='string'&&c.id&&(id===undefined||c.id===id)&&
   [c.title,c.major,c.category,c.summary,c.stack,c.features,c.tags,c.visual,c.updated].every(v=>typeof v==='string')&&
   typeof c.featured==='boolean'&&validMedia(c.cover)&&
   Array.isArray(c.blocks)&&c.blocks.every(b=>typeof b.id==='string'&&typeof b.text==='string'&&
    ['image','video','text','heading','list'].includes(b.type)&&validMedia(b.media))){
   return {kind:saved.version===version?'ready':'conflict',saved}
  }
 }catch{/* Never apply malformed local data. */}
 return {kind:'invalid'}
}

export function scheduleDraft(write:()=>void){
 let pending=true
 function flush(){
  if(!pending)return
  pending=false
  clearTimeout(timer)
  write()
 }
 const timer=setTimeout(flush,600)
 return {flush,cancel(){pending=false;clearTimeout(timer)}}
}
