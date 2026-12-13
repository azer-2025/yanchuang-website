import type {Case} from './prototype/model'
import {ApiError,type Snapshot} from './studio/api'

const unavailable='服务暂时不可用，请稍后重试。'
const maxAge=30*60*1000
const listKey='yc:public:v2:showcase'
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
  const response=await fetch('/api/'+path,{signal:controller.signal,cache:'no-store'})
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
async function load<T>(path:string,key:string|null,valid:Guard<T>,signal?:AbortSignal,id?:string){
 for(let attemptIndex=0;;attemptIndex++){
  signal?.throwIfAborted()
  try{
   const value=await attempt(path,valid,signal)
   signal?.throwIfAborted()
   if(key)write(key,value)
   return {value,stale:false}
  }catch(error){
   signal?.throwIfAborted()
   if(!(error instanceof ApiError))throw error
   if(error.status!==0&&error.status!==408&&error.status<500){
    if(key&&(!id||read(key,valid)))write(key)
    if(id&&error.status===404&&read(listKey,isSnapshot)?.data.cases.some(item=>item.id===id))write(listKey)
    throw error
   }
   if(attemptIndex===0){
    await new Promise(resolve=>setTimeout(resolve,350))
    continue
   }
   const cached=key?read(key,valid):undefined
   if(cached!==undefined)return {value:cached,stale:true}
   throw error
  }
 }
}

export async function loadPublicSnapshot(signal?:AbortSignal){
 const priorRevision=read(listKey,isSnapshot)?.revision
 const {value:snapshot,stale}=await load('showcase',listKey,isSnapshot,signal)
 if(!stale){
  const previous=read(detailKey,isDetail)?.project
  // A project outside the bounded showcase is not necessarily unpublished.
  const preview=snapshot.data.cases.find(item=>item.id===previous?.id)
  if(previous&&(preview?previous.updated!==preview.updated:priorRevision!==snapshot.revision))write(detailKey)
 }
 return {snapshot,stale}
}

export async function loadPublicProject(id:string,signal?:AbortSignal){
 if(!id||id==='.'||id==='..')throw new ApiError('项目不存在或尚未发布。',404)
 const valid=(value:unknown):value is Detail=>isDetail(value)&&value.project.id===id
 const {value,stale}=await load('projects/'+encodeURIComponent(id),detailKey,valid,signal,id)
 return {project:value.project,stale}
}

export type ProjectPage=Snapshot&{
 page:number;pages:number;total:number;limit:number;categories:string[];tags:string[]
}
const strings=(items:unknown)=>Array.isArray(items)&&items.every(item=>typeof item==='string')
const pageSize=6
export function pageQuery({zone,category,tech,q,page}:{
 zone:string;category:string;tech:string;q:string;page:number
}){
 const current=Number.isSafeInteger(page)&&page>0?Math.min(page,10000000):1
 const params=new URLSearchParams({page:String(current),limit:String(pageSize)})
 for(const [key,value] of Object.entries({zone,category,tech,q:q.trim()}))if(value)params.set(key,value)
 return params.toString()
}

export async function loadProjectPage(query:string,signal?:AbortSignal){
 const requested=Number(new URLSearchParams(query).get('page'))
 const valid=(value:unknown):value is ProjectPage=>{
  const result=value as ProjectPage
  return isSnapshot(value)&&result.limit===pageSize&&Number.isSafeInteger(result.total)&&result.total>=0&&
   result.pages===Math.max(1,Math.ceil(result.total/pageSize))&&result.page===Math.min(result.pages,requested)&&
   result.data.cases.length===Math.min(pageSize,result.total-(result.page-1)*pageSize)&&
   strings(result.categories)&&strings(result.tags)
 }
 // Do not persist search queries or reuse a page after its filters change.
 return (await load('projects?'+query,null,valid,signal)).value
}
