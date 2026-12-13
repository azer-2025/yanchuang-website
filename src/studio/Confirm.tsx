import {useEffect,useState} from 'react'
import {createPortal} from 'react-dom'
import {Button,Dialog} from '../components/ui/primitives'

type Prompt={title:string;message:string;action:string;resolve:(ok:boolean)=>void}
export function useConfirmation(){
 const [pending,set]=useState<Prompt>()
 useEffect(()=>()=>pending?.resolve(false),[pending])
 function ask(title:string,message:string,action:string){
  return new Promise<boolean>(resolve=>set({title,message,action,resolve}))
 }
 const modal=pending&&createPortal(
  <Dialog className="yc-confirm" aria-labelledby="yc-question" aria-describedby="yc-reason"
   onCancel={()=>set(undefined)}>
   <h2 id="yc-question">{pending.title}</h2>
   <p id="yc-reason">{pending.message}</p>
   <div>
    <Button autoFocus onClick={()=>set(undefined)}>取消</Button>
    <Button onClick={()=>{pending.resolve(true);set(undefined)}}>{pending.action}</Button>
   </div>
  </Dialog>,document.querySelector('.yc-shell')!)
 return {ask,modal}
}
