import {useEffect,useRef,useState} from 'react'
import {createPortal} from 'react-dom'

type Prompt={title:string;message:string;action:string;resolve:(ok:boolean)=>void}
export function useConfirmation(){
 const [pending,set]=useState<Prompt>()
 const dialog=useRef<HTMLDialogElement>(null)
 useEffect(()=>{
  if(!pending)return
  const el=dialog.current!
  el.showModal()
  return ()=>{pending.resolve(false);el.close()}
 },[pending])
 function ask(title:string,message:string,action:string){
  return new Promise<boolean>(resolve=>set({title,message,action,resolve}))
 }
 const modal=pending&&createPortal(
  <dialog ref={dialog} className="yc-confirm" aria-labelledby="yc-question" aria-describedby="yc-reason"
   onCancel={()=>set(undefined)}>
   <h2 id="yc-question">{pending.title}</h2>
   <p id="yc-reason">{pending.message}</p>
   <div>
    <button autoFocus onClick={()=>set(undefined)}>取消</button>
    <button onClick={()=>{pending.resolve(true);set(undefined)}}>{pending.action}</button>
   </div>
  </dialog>,document.querySelector('.yc-shell')!)
 return {ask,modal}
}
