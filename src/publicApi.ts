import type {Case} from './prototype/model'
import {ApiError,type Snapshot} from './studio/api'

const unavailable='服务暂时不可用，请稍后重试。'
const maxAge=30*60*1000
const listKey='yc:public:v1:list'
const detailKey='yc:public:v1:detail'
type Detail={project:Case}
type Guard<T>=(value:unknown)=>value is T

function isProject(value:unknown):value is Case{
 const item=value as Case|null
 return !!item&&item.status==='published'&&typeof item.id==='string'&&typeof item.title==='string'&&Array.isArray(item.blocks)
}
function isSnapshot(value:unknown):value is Snapshot{
 const snapshot=value as Snapshot|null
 const data=snapshot?.data
 return !!data&&Number.isInteger(snapshot?.revision)&&!!data.home&&!!data.company&&!!data.contact&&
  Array.isArray(data.categories)&&Array.isArray(data.cases)&&data.cases.every(isProject)
}
const isDetail=(value:unknown):value is Detail=>isProject((value as Detail|null)?.project)

// Only the last public list and full detail, scoped to this tab. Preview blocks are not a full detail.
function read<T>(key:string,valid:Guard<T>):T|undefined{
 try{
  const entry=JSON.parse(sessionStorage.getItem(key)??'null')
  const age=Date.now()-entry?.saved
  if(age>=0&&age<maxAge&&valid(entry.value))return entry.value
 }catch{/* Private browsing, blocked storage or invalid cache. */}
}
function write(key:string,value?:unknown){
 try{
  sessionStorage.removeItem(key)
  if(value!==undefined)sessionStorage.setItem(key,JSON.stringify({saved:Date.now(),value}))
 }catch{/* Quota or storage restrictions must not block a successful response. */}
}

async function attempt<T>(path:string,valid:Guard<T>,signal?:AbortSignal):Promise<T>{
 const controller=new AbortController()
 const abort=()=>controller.abort()
 signal?.addEventListener('abort',abort,{once:true})
 const timer=setTimeout(abort,6000)
 try{
  const response=await fetch('/api/projects'+path,{signal:controller.signal,cache:'no-store'})
  if(!response.ok)throw new ApiError(response.status===404?'项目不存在或尚未发布。':unavailable,response.status)
  const value:unknown=await response.json()
  if(!valid(value))throw new ApiError(unavailable,502)
  return value
 }catch(error){
  signal?.throwIfAborted()
  if(error instanceof ApiError)throw error
  throw controller.signal.aborted?new ApiError('请求超时，请稍后重试。',408):new ApiError(unavailable,0)
 }finally{
  clearTimeout(timer)
  signal?.removeEventListener('abort',abort)
 }
}

// Network first. Retry transient failures once, never writes or authoritative client errors.
async function load<T>(id:string,key:string,valid:Guard<T>,signal?:AbortSignal){
 for(let attemptIndex=0;;attemptIndex++){
  signal?.throwIfAborted()
  try{
   const value=await attempt(id?'/'+encodeURIComponent(id):'',valid,signal)
   signal?.throwIfAborted()
   write(key,value)
   return {value,stale:false}
  }catch(error){
   signal?.throwIfAborted()
   if(!(error instanceof ApiError))throw error
   if(error.status!==0&&error.status!==408&&error.status<500){
    if(!id||read(key,valid))write(key)
    if(id&&error.status===404&&read(listKey,isSnapshot)?.data.cases.some(item=>item.id===id))write(listKey)
    throw error
   }
   if(attemptIndex===0){
    await new Promise(resolve=>setTimeout(resolve,350))
    continue
   }
   const cached=read(key,valid)
   if(cached!==undefined)return {value:cached,stale:true}
   throw error
  }
 }
}

export async function loadPublicSnapshot(signal?:AbortSignal){
 const {value:snapshot,stale}=await load('',listKey,isSnapshot,signal)
 if(!stale){
  const previous=read(detailKey,isDetail)?.project
  if(previous&&!snapshot.data.cases.some(item=>item.id===previous.id&&item.updated===previous.updated))write(detailKey)
 }
 return {snapshot,stale}
}

export async function loadPublicProject(id:string,signal?:AbortSignal){
 if(!id||id==='.'||id==='..')throw new ApiError('项目不存在或尚未发布。',404)
 const valid=(value:unknown):value is Detail=>isDetail(value)&&value.project.id===id
 const {value,stale}=await load(id,detailKey,valid,signal)
 return {project:value.project,stale}
}
