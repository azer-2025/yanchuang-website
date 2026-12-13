export class ApiError extends Error{
 constructor(message:string,public status:number){super(message)}
 get transient(){return this.status===0||this.status===408||this.status>=500}
}

export type Guard<T>=(value:unknown)=>value is T
type Options<T>={
 valid:Guard<T>
 timeout:number
 message:(status:number,detail:unknown)=>string
}

function backoff(signal?:AbortSignal|null){
 return new Promise<void>(resolve=>{
  const timer=setTimeout(done,350)
  function done(){clearTimeout(timer);signal?.removeEventListener('abort',done);resolve()}
  signal?.addEventListener('abort',done,{once:true})
 })
}

// The same deadline covers headers and body. Only reads get one more attempt.
// A redirect must never re-post a credential, upload or inquiry to another URL.
export async function requestJson<T>(path:string,init:RequestInit,{valid,timeout,message}:Options<T>):Promise<T>{
 const {signal,method='GET'}=init
 for(let attempt=0;;attempt++){
  signal?.throwIfAborted()
  const controller=new AbortController()
  const abort=()=>controller.abort()
  signal?.addEventListener('abort',abort,{once:true})
  const timer=setTimeout(abort,timeout)
  let retryAfter=false
  try{
   const response=await fetch('/api/'+path,{
    ...init,mode:'same-origin',redirect:'error',cache:'no-store',signal:controller.signal
   })
   signal?.throwIfAborted()
   const {status}=response
   if(!response.ok){
    retryAfter=response.headers.has('Retry-After')
    // Read only validation/conflict details. Never echo arbitrary server errors.
    const detail=status===400||status===409?(await response.json().catch(()=>null))?.message:undefined
    if(!response.bodyUsed)void response.body?.cancel().catch(()=>{})
    throw new ApiError(message(status,detail),status)
   }
   const value:unknown=await response.json()
   signal?.throwIfAborted()
   if(!valid(value))throw new ApiError(message(502,undefined),502)
   return value
  }catch(error){
   signal?.throwIfAborted()
   const status=controller.signal.aborted?408:error instanceof SyntaxError?502:0
   const failure=error instanceof ApiError?error:new ApiError(message(status,undefined),status)
   if(method!=='GET'||attempt||!failure.transient||retryAfter)throw failure
  }finally{
   clearTimeout(timer)
   signal?.removeEventListener('abort',abort)
  }
  await backoff(signal)
 }
}
