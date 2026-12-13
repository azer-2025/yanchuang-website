import {useEffect,useState} from 'react'
import {api,readable} from './api'

const labels={new:'待联系',contacted:'已联系',closed:'已关闭'}
type Inquiry={id:string;created:string;topic:string;wechat:string;status:keyof typeof labels}
type Page={items:Inquiry[];more:boolean;enabled:boolean}

export function InquiryInbox(){
 const [page,setPage]=useState<Page>()
 const [history,setHistory]=useState<string[]>([])
 const [busy,setBusy]=useState(false)
 const [error,setError]=useState('')
 const [reload,refresh]=useState(0)
 const before=history.at(-1)
 useEffect(()=>{
  let current=true
  setBusy(true);setPage(undefined);setError('')
  api<Page>('admin/inquiries'+(before?'?before='+before:''))
   .then(data=>{if(current)setPage(data)})
   .catch(e=>{if(current)setError(readable(e))})
   .finally(()=>{if(current)setBusy(false)})
  return ()=>{current=false}
 },[before,reload])
 async function follow(item:Inquiry,status:'contacted'|'closed'){
  if(busy)return
  if(status==='closed'&&!window.confirm('关闭后将立即清除这条留言中的微信号，无法恢复。确定关闭？'))return
  setBusy(true);setError('')
  try{
   await api('admin/inquiries/'+item.id,{from:item.status,status},'PATCH')
   refresh(n=>n+1)
  }catch(e){setError(readable(e));setBusy(false)}
 }
 return <section aria-label="咨询跟进" aria-busy={busy}>
  <h2>咨询跟进</h2>
  <p>仅显示近 30 天的留言。请手动联系，确认沟通后再标记。状态变更不会发送消息。</p>
  {page&&!page.enabled&&<p role="status">前台留言已关闭。</p>}
  <button disabled={busy} onClick={()=>refresh(n=>n+1)}>刷新</button>
  {error&&<p role="alert">{error}</p>}
  {page&&!page.items.length&&<p>暂无留言</p>}
  {page?.items.map(item=><article key={item.id} style={{paddingBlock:16,borderBottom:'1px solid #cbd5e1'}}>
   <strong>{item.topic} · {labels[item.status]}</strong>　<time dateTime={item.created}>{new Date(item.created).toLocaleString('zh-CN')}</time>
   {item.wechat&&<p>微信号：{item.wechat}</p>}
   {item.status==='new'&&<button disabled={busy} onClick={()=>follow(item,'contacted')}>标为已联系</button>}
   {item.status!=='closed'&&<button disabled={busy} onClick={()=>follow(item,'closed')}>关闭并清除微信号</button>}
  </article>)}
  {before&&<button disabled={busy} onClick={()=>setHistory(history.slice(0,-1))}>上一页</button>}
  {page?.more&&<button disabled={busy} onClick={()=>setHistory([...history,page.items[page.items.length-1].id])}>下一页</button>}
 </section>
}
