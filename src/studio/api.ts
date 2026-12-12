import type {Database} from '../prototype/model'
export type Snapshot={revision:number;data:Database}
export class ApiError extends Error{
 constructor(message:string,public status:number){super(message)}
}
export async function api<T>(path:string,body?:unknown,method=body?'POST':'GET'):Promise<T>{
 const file=body instanceof FormData
 const response=await fetch('/api/'+path,{
  method,headers:{'X-YC-Client':'studio',...(!file&&body?{'Content-Type':'application/json'}:{})},
  cache:'no-store',body:file?body:body?JSON.stringify(body):undefined
 })
 const result=await response.json().catch(()=>null)
 if(!response.ok||!result)throw new ApiError(result?.message||'本地服务未连接，请运行启动预览。',response.status)
 return result
}
export const readable=(error:unknown)=>error instanceof Error?error.message:'请求失败，请重试'
export const notify=()=>{
 const channel=new BroadcastChannel('yc-content')
 channel.postMessage('refresh')
 channel.close()
}
