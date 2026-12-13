import type {Database} from '../prototype/model'
export type Snapshot={revision:number;data:Database;versions?:Record<string,number>}
export class ApiError extends Error{
 constructor(message:string,public status:number){super(message)}
}
export async function api<T>(path:string,body?:unknown,method=body?'POST':'GET',signal?:AbortSignal):Promise<T>{
 const file=body instanceof FormData
 const response=await fetch('/api/'+path,{
  method,signal,headers:{'X-YC-Client':'studio',...(!file&&body?{'Content-Type':'application/json'}:{})},
  cache:'no-store',body:file?body:body?JSON.stringify(body):undefined
 })
 if(response.status===401&&path.startsWith("admin/"))window.dispatchEvent(new Event("yc-expired"))
 const result=await response.json().catch(()=>null)
 if(!response.ok||!result)throw new ApiError(result?.message||'服务暂时不可用，请稍后重试。',response.status)
 return result
}
export const readable=(error:unknown)=>error instanceof Error?error.message:'请求失败，请重试'
export const notify=()=>{
 const channel=new BroadcastChannel('yc-content')
 channel.postMessage('refresh')
 channel.close()
}
