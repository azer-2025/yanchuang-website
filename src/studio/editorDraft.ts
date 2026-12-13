import type {Case,Media} from '../prototype/model'

const prefix='yc:editor:v1:'
type Saved={version:number;when:number;data:Case}
export type Recovery={kind:'ready'|'conflict';saved:Saved}|{kind:'invalid'}

export function draftKey(scope:string,id?:string){
 if(!/^[a-f0-9]{64}$/.test(scope))throw new Error('Missing draft scope')
 return prefix+scope+':'+(id?'project:'+id:'new')
}

export const devicePrefix='yc:editor:v2:'
export const endKey='yc:editor:ended'
export function clearEditorDrafts(remote=false){
 // An epoch also prevents a pending encryption job from recreating a draft after logout.
 for(const area of ['sessionStorage','localStorage'] as const){
  if(remote&&area==='localStorage')continue
  try{
   const storage=globalThis[area]
   for(let i=storage.length-1;i>=0;i--){
    const key=storage.key(i)
    if(key?.startsWith(prefix)||key?.startsWith(devicePrefix))storage.removeItem(key)
   }
  }catch{/* Storage may be disabled; a new login cannot use the previous key. */}
 }
 if(!remote)try{localStorage.setItem(endKey,crypto.randomUUID())}catch{/* Disabled or full. */}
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
   (c.status==='draft'||c.status==='published')&&
   (c.zone===undefined||['pending','software','embedded','mechanical','management'].includes(c.zone))&&
   (c.showcaseMode===undefined||c.showcaseMode==='gallery'||c.showcaseMode==='video')&&
   (c.story===undefined||[c.story.title,c.story.projectType,c.story.problem,c.story.support,c.story.outcome,c.story.summary]
    .every(v=>typeof v==='string')&&typeof c.story.demo==='boolean'&&typeof c.story.visible==='boolean'&&Number.isFinite(c.story.order))&&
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
