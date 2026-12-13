import {useEffect,useState,type FormEvent} from 'react'
import {wechatId} from './WechatContact'
import {ApiError,requestJson} from '../request'
import './inquiry.css'

export function InquiryForm(){
 const [enabled,setEnabled]=useState(false)
 const [busy,setBusy]=useState(false)
 const [received,setReceived]=useState(false)
 const [error,setError]=useState('')
 useEffect(()=>{
  const controller=new AbortController()
  requestJson('inquiries/availability',{signal:controller.signal,credentials:'omit'},{
   timeout:6000,message:()=>'留言暂不可用。',
   valid:(x):x is {enabled:boolean}=>typeof (x as {enabled?:unknown}|null)?.enabled==='boolean'
  }).then(data=>setEnabled(data.enabled)).catch(()=>{})
  return ()=>controller.abort()
 },[])
 async function send(event:FormEvent<HTMLFormElement>){
  event.preventDefault()
  if(busy)return
  const form=new FormData(event.currentTarget)
  const wechat=wechatId(String(form.get('wechat')))
  if(!wechat){setError('微信号需以字母开头，限 6 至 20 位字母、数字、下划线或短横线。');return}
  setBusy(true);setError('')
  try{
   await requestJson('inquiries',{
    method:'POST',credentials:'omit',cache:'no-store',referrerPolicy:'no-referrer',
    headers:{'Content-Type':'application/json','X-YC-Client':'studio'},
    body:JSON.stringify({wechat,topic:form.get('topic'),consent:form.has('consent')})
   },{
    timeout:15000,valid:(x):x is {received:true}=>(x as {received?:unknown}|null)?.received===true,
    message:status=>status===429?'提交过于频繁，请 10 分钟后再试。':
     status===400?'请检查微信号、咨询方向和联系授权。':'暂时无法确认是否收到。请勿重复提交，可直接通过微信咨询。'
   })
   setReceived(true)
  }catch(e){setError(e instanceof ApiError?e.message:'留言暂不可用，可直接通过微信咨询。')}
  finally{setBusy(false)}
 }
 if(!enabled)return null
 return <details className="yc-inquiry">
  <summary>留言，让我们联系你</summary>
  {received?<div role="status">已收到留言。工作人员还未与你联系，请留意微信好友申请。</div>:
   <form onSubmit={send} autoComplete="off">
    <label>咨询方向<select name="topic" required defaultValue="">
     <option disabled value="">请选择</option>
     <option>选题咨询</option><option>项目进度</option><option>其他问题</option>
    </select></label>
    <label>你的微信号<input name="wechat" required minLength={6} maxLength={20} autoCapitalize="none" spellCheck={false} placeholder="请输入微信号，不是昵称或密码"/></label>
    <label><input type="checkbox" name="consent" required/> 同意武汉研创亦行科技有限公司使用上述信息，仅通过微信跟进本次咨询。留言保留 30 天，关闭时提前清除微信号。</label>
    {error&&<div role="alert">{error}</div>}
    <button disabled={busy} type="submit">{busy?'正在提交…':'提交咨询'}</button>
   </form>}
 </details>
}
