import {Accounts} from './Accounts'
import {useEffect,useState} from 'react'
import {ChevronLeft,ChevronRight,Monitor,Smartphone,RefreshCw,ShieldCheck,ShieldAlert} from 'lucide-react'
import {api,readable} from './api'
import {useConfirmation} from './Confirm'
import {Select} from './Select'

type Client={id:string,ip:string,device:string}
type Session=Client&{current:boolean,started:string,expires:string}
type Event=Client&{account:string,created:string,ok:boolean,action:string,detail:string}
type Events={total:number,failures:number,rows:Event[]}
const filters=[
 {id:'all',name:'全部操作'},{id:'auth',name:'账号与登录'},{id:'content',name:'内容管理'},
 {id:'media',name:'素材上传'},{id:'backup',name:'备份与恢复'},{id:'failed',name:'仅看失败'}
]
const date=(time:string)=>new Date(time).toLocaleString('zh-CN',{hour12:false})

export function Security(){
 const [sessions,setSessions]=useState<Session[]>([])
 const [events,setEvents]=useState<Events>()
 const [filter,select]=useState('all')
 const [page,go]=useState(1)
 const [version,reload]=useState(0)
 const [busy,wait]=useState(false)
 const [message,tell]=useState('')
 const {ask,modal}=useConfirmation()
 const refresh=()=>reload(v=>v+1)
 useEffect(()=>{
  let active=true
  setEvents(undefined)
  Promise.all([api<Session[]>('admin/sessions'),api<Events>('admin/events?page='+page+'&filter='+filter)])
   .then(([clients,logs])=>{
    if(!active)return
    setSessions(clients)
    const last=Math.max(1,Math.ceil(logs.total/10))
    if(page>last)go(last)
    else setEvents(logs)
   }).catch(e=>{if(active)tell(readable(e))})
  return ()=>{active=false}
 },[version,page,filter])
 async function revoke(item?:Session){
  if(!await ask(item?'退出这次登录？':'退出其他所有登录？',
   (item?item.device+' · '+date(item.started):'其他设备')+' 将需要重新登录。当前会话不受影响。','确认退出'))return
  wait(true)
  try{
   await api('admin/revoke',{id:item?.id??'others'})
   tell('已退出所选会话。')
   go(1)
  }catch(e){tell(readable(e))}
  finally{wait(false);refresh()}
 }
 return <div className="yc-security">
  {modal}
  <Accounts refresh={refresh}/>
  <section>
   <div className="yc-inline"><h2>登录会话</h2>
    <button aria-label="刷新会话和日志" onClick={()=>{tell('');refresh()}}><RefreshCw/>刷新</button>
    {sessions.some(s=>!s.current)&&<button disabled={busy} onClick={()=>revoke()}>退出其他会话</button>}
   </div>
   <p>登录有效期为 12 小时。若发现陌生登录，请退出该会话并修改密码。</p>
   {!!events?.failures&&<p className="yc-security-note">过去 24 小时内有 {events.failures} 条账号安全异常记录。可在下方选择「仅看失败」核对。</p>}
   <div role="status">{message}</div>
   {sessions.map(s=><div key={s.id} className="yc-session">
    <i>{/Android|iOS/.test(s.device)?<Smartphone/>:<Monitor/>}</i>
    <div><strong>{s.device}</strong> <small>{s.ip}</small>
     <small>登录于 {date(s.started)} · 到期于 {date(s.expires)}</small></div>
    {s.current?<b>当前会话</b>:<button disabled={busy} onClick={()=>revoke(s)}>退出会话</button>}
   </div>)}
  </section>
  <section className="yc-list">
   <div className="yc-inline"><h2>操作日志</h2>
    <Select options={filters} kind="category" label="筛选操作日志" value={filter} onChange={id=>{select(id);go(1);tell('')}}/>
   </div>
   <p>保留最近 90 天的记录，每页 10 条。</p>
   {!events&&!message&&<p>正在读取日志…</p>}
   {events?.rows.map(e=><div className="yc-event" key={e.id} data-ok={e.ok}>
    <i>{e.ok?<ShieldCheck/>:<ShieldAlert/>}</i>
    <div><strong>{e.action}</strong>{e.detail&&<small>{e.detail}</small>}</div>
    <div><span>{e.account} · {e.device}</span><small>{e.ip}</small></div>
    <time dateTime={e.created}>{date(e.created)}</time>
   </div>)}
   {events&&!events.total&&<p>没有符合条件的操作记录。</p>}
   {events&&events.total>0&&<footer><small>共 {events.total} 条</small>
    <button disabled={page===1} aria-label="上一页" onClick={()=>go(page-1)}><ChevronLeft/></button>
    {page} / {Math.ceil(events.total/10)}
    <button disabled={page*10>=events.total} aria-label="下一页" onClick={()=>go(page+1)}><ChevronRight/></button>
   </footer>}
  </section>
 </div>
}
