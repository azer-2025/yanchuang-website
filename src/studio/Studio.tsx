import {PageSkeleton,ListSkeleton} from '../PageSkeleton'
import {ProjectSheet} from './ProjectSheet'
import {BulkProjects} from './BulkProjects'
import {InquiryInbox} from './InquiryInbox'
import {Analytics} from './Analytics'
import {Security} from './Security'
import {Backups} from './Backups'
import {Select} from './Select'
import {useEffect,useState} from 'react'
import {ChartColumn,LayoutDashboard,Layers3,FolderTree,Images,SlidersHorizontal,KeyRound,ShieldCheck,LogOut,
 ArrowUpRight,Plus,Search,Star,ChevronLeft,ChevronRight,Trash2,ArrowRight,LockKeyhole,Eye,EyeOff,FolderOpen,Check,Mail} from 'lucide-react'
import type {Case,Database} from '../prototype/model'
import {businessZones} from '../prototype/business'
import {api,ApiError,notify,readable,type Snapshot} from './api'
import {Account,Configuration} from './Forms'
import {MediaGrid} from './Media'
import {clearEditorDrafts,endKey} from './editorDraft'
import {Editor} from './Editor'
import {useIndicator,usePageMotion} from './motion'
import {useConfirmation} from './Confirm'
import './studio.css'

const pages=[
 ['overview','工作台',LayoutDashboard],['analytics','经营统计',ChartColumn],['cases','项目管理',Layers3],['zones','方向与分类',FolderTree],
 ['inquiries','咨询留言',Mail],['media','素材库',Images],['settings','官网设置',SlidersHorizontal],['account','账号与数据',KeyRound],['security','安全与日志',ShieldCheck]
] as const
const route=()=>location.pathname.split('/')[2]||'overview'
function Brand(){return <div className="yc-brand"><svg viewBox="0 0 34 34" fill="none"><rect width="34" height="34" rx="10" fill="var(--accent)"/><path d="M5 18C16 5 16 25 29 13M5 22C16 9 16 29 29 17" stroke="white" strokeWidth="1.6" strokeLinecap="round"/></svg>研创亦行</div>}
function Login({done}:{done:()=>Promise<void>}){
 const [msg,tell]=useState(''),[busy,wait]=useState(false),[show,reveal]=useState(false)
 return <div className="yc-auth"><form onSubmit={async e=>{
  e.preventDefault();wait(true)
  try{await api('login',Object.fromEntries(new FormData(e.currentTarget)));await done()}
  catch(err){tell(readable(err))}finally{wait(false)}
 }}>
  <Brand/><h1>登录管理中心</h1><p>管理项目案例、素材和官网内容。</p>
  <label>管理员账号<input name="username" required autoComplete="username" defaultValue="admin"/></label>
  <label>密码<div className="yc-password"><input type={show?'text':'password'} name="password" required autoComplete="current-password" placeholder="输入登录密码"/>
  <button type="button" aria-label={show?'隐藏密码':'显示密码'} onClick={()=>reveal(!show)}>{show?<EyeOff/>:<Eye/>}</button></div></label>
  {msg&&<p role="alert">{msg}</p>}
  <button disabled={busy} className="blue">{busy?'正在验证…':'登录'}<ArrowRight/></button>
  <small><LockKeyhole/>仅本机访问</small>
 </form></div>
}
function FullAccount({revision,save}:{revision:number;save:(d:Database)=>void}){
 const [all,set]=useState<Snapshot>()
 const [err,error]=useState('')
 useEffect(()=>{
  let active=true
  api<Snapshot>('admin/content').then(result=>{
   if(active)set(result)
  }).catch(e=>{if(active)error(readable(e))})
  return ()=>{active=false}
 },[revision])
 if(!all)return <p>{err||'正在读取导出数据…'}</p>
 if(all.revision!==revision)return <p>数据已更新，请刷新后再导出或合并。</p>
 return <Account db={all.data} save={save}/>
}
const statuses={'全部':'all','已发布':'published','草稿':'draft','推荐':'featured'} as const
type Mode=keyof typeof statuses
type ProjectPage=Snapshot&{
 listKey:string;page:number;pages:number;total:number
 counts:{total:number;published:number;draft:number;featured:number}
 byZone:Record<string,number>;byCategory:Record<string,number>
}
function projectPath(page=1,mode:Mode='全部',zone='',q=''){
 return 'admin/projects?'+new URLSearchParams({page:String(page),limit:'8',status:statuses[mode],zone,q:q.trim()})
}
async function readPage(listKey:string,signal?:AbortSignal){
 const result=await api<Omit<ProjectPage,'listKey'>>(listKey,undefined,'GET',signal)
 return {...result,listKey}
}
function Workspace({snap,refresh,logout}:{snap:ProjectPage;refresh:(s:ProjectPage)=>void;logout:()=>void}){
 const db=snap.data, zones=db.zones||businessZones
 const [tab,tabTo]=useState(route),[editing,edit]=useState<Case|'new'>()
 const [q,search]=useState(''),[mode,filter]=useState<Mode>('全部'),[zone,select]=useState('')
 const [page,go]=useState(1),[notice,tell]=useState(''),[err,error]=useState(''),[saving,busy]=useState(false)
 const cases=db.cases
 const {total,published,draft,featured}=snap.counts
 const counts=[['全部',total],['已发布',published],['草稿',draft],['推荐',featured]] as const
 const current=pages.find(([key])=>key===tab)||pages[0]
 const {ask,modal}=useConfirmation()
 const signOut=async()=>{
  if(!saving&&await ask('退出登录？','所有标签页中尚未提交的本地草稿都将清除。请先手动保存需要保留的项目。','退出登录'))logout()
 }
 const discard=()=>ask('退出编辑？','未提交到服务器的内容仅在本地自动保存成功后可恢复。','退出编辑')
 const {target,view,move}=usePageMotion(tab,pages.map(p=>p[0]))
 const nav=useIndicator(target)
 const segments=useIndicator<HTMLDivElement>(tab+'-'+mode+'-'+!!editing)
 const overview=current[0]==='overview'
 const listKey=projectPath(page,mode,zone,q)
 const pending=snap.listKey!==listKey
 const [failed,fail]=useState<{key:string;message:string}>()
 const [retry,reload]=useState(0)
 const listError=pending&&failed?.key===listKey?failed.message:''
 useEffect(()=>{
  fail(undefined)
  if(!pending||editing||(!overview&&tab!=='cases'))return
  const request=new AbortController()
  const timer=setTimeout(async()=>{
   try{
    const next=await readPage(listKey,request.signal)
    if(request.signal.aborted)return
    // A delete may have removed the last page. Keep the request and view in sync.
    go(next.page)
    refresh({...next,listKey:projectPath(next.page,mode,zone,q)})
   }catch(e){if(!request.signal.aborted)fail({key:listKey,message:readable(e)})}
  },q.trim()?250:0)
  return ()=>{clearTimeout(timer);request.abort()}
 },[pending,editing,overview,tab,listKey,mode,zone,q,retry,refresh])
 const {page:at,pages:last}=snap
 const rows=pending?[]:overview?cases.slice(0,5):cases
 // Full restores/imports have no page metadata. Never treat those arrays as a list page.
 function restored(next:Snapshot){
  const byCategory:Record<string,number>=Object.create(null)
  for(const c of next.data.cases)byCategory[c.category]=(byCategory[c.category]??0)+1
  refresh({...snap,...next,data:{...next.data,cases:[]},byCategory,listKey:''})
 }
 function reset(){
  edit(undefined);filter('全部');search('');select('');go(1);error('')
 }
 async function open(key:string,selection:Mode='全部',direction=''){
  if(saving||editing&&!await discard())return
  move(key,editing?-1:0,()=>{
   reset();filter(selection);select(direction);tabTo(key)
   if(key!==tab)history.pushState({},'',key==='overview'?'/admin':'/admin/'+key)
  })
 }
 useEffect(()=>{
  const pop=()=>{
   const key=route()
   move(key,editing?-1:0,()=>{reset();tabTo(key)})
  }
  window.addEventListener('popstate',pop)
  return ()=>window.removeEventListener('popstate',pop)
 },[tab,editing])
 useEffect(()=>{
  if(!notice)return
  const timer=setTimeout(()=>tell(''),2600)
  return ()=>clearTimeout(timer)
 },[notice])
 async function commit(write:()=>Promise<Snapshot>){
  if(document.querySelector('.yc-picker input:disabled')){error('请等待文件上传完成再保存');return}
  busy(true);error('')
  try{
   const next=await write()
   if(tab==='account')restored(next)
   else refresh({...snap,...next,listKey:''})
   notify()
   if(editing)await move('cases',-1,()=>edit(undefined))
   tell('已保存到数据库')
  }catch(e){error(readable(e))}finally{busy(false)}
 }
 function saveSettings({cases:_,...settings}:Database){
  return commit(async()=>{
   const result=await api<{revision:number,settings:typeof settings}>('admin/settings',{revision:snap.revision,settings},'PUT')
   return {...snap,revision:result.revision,data:{...result.settings,cases}}
  })
 }
 function saveProject(item:Case,remove=false,onSaved?:()=>void,baseVersion?:number){
  return commit(async()=>{
   const create=editing==='new'
   const path='admin/projects'+(create?'':'/'+encodeURIComponent(item.id))
   const version=onSaved?baseVersion:snap.versions?.[item.id]
   const body=remove?{version}:create?{project:item}:{version,project:item}
   const result=await api<{revision:number,project:Case|null,version:number}>(path,body,remove?'DELETE':create?'POST':'PUT')
   onSaved?.()
   return {...snap,revision:result.revision}
  })
 }
 async function start(item:Case|'new'){
  if(saving)return
  busy(true);error('')
  try{
   if(item!=='new'){
    const id=item.id
    const result=await api<{project:Case,version:number}>('admin/projects/'+encodeURIComponent(id))
    if(result.version!==snap.versions?.[id]){error('这个项目已更新，请刷新后编辑。');return}
    item=result.project
   }
   await move('cases',1,()=>{
    if(tab!=='cases'){reset();tabTo('cases');history.pushState({},'','/admin/cases')}
    edit(item)
   })
  }catch(e){error(readable(e))}finally{busy(false)}
 }
 const list=<section className="yc-list">
  {overview?<div className="yc-head"><h2>最近更新</h2><button onClick={()=>open('cases')}>全部项目<ChevronRight/></button></div>:
  <>
   <div className="yc-inline yc-filters"><div className="yc-search"><Search/><input placeholder="搜索项目、专业或技术" maxLength={240} value={q} onChange={e=>{search(e.target.value);go(1)}}/></div>
   <Select label="筛选专业方向" value={zone} options={[{id:'',name:'全部方向'},...zones]} onChange={id=>{select(id);go(1)}}/></div>
   <ProjectSheet key={listKey+':'+snap.revision} snap={snap} commit={commit} pending={pending}/>
   <div ref={segments} className="yc-segments">{counts.map(([key,total])=><button aria-pressed={mode===key} key={key} onClick={()=>{filter(key);go(1)}}>{key} {pending?'…':total}</button>)}</div>
  </>}
  <BulkProjects key={listKey+':'+snap.revision} rows={rows} snap={snap} commit={commit} overview={overview}>{(c,checkbox)=><div className="yc-row" key={c.id}>{checkbox}
   <button className="yc-item" onClick={()=>start(c)}>
    {c.cover?.src?<img alt="" src={c.cover.src}/>:<i data-zone={c.zone}><FolderOpen/></i>}
    <span><b>{c.title}{c.featured&&<Star/>}</b><small>{c.major} · {db.categories.find(k=>k.id===c.category)?.name||'未分类'}</small></span>
   </button>
   <small className="yc-date">{c.updated.slice(0,10)}</small>
   <small className={'yc-status '+c.status}>{c.status==='published'?'已发布':'草稿'}</small>
   {c.status==='published'&&<a className="yc-link" target="_blank" rel="noreferrer" href={'/cases/'+encodeURIComponent(c.id)} aria-label={'预览'+c.title}><ArrowUpRight/></a>}
   {!overview&&<button aria-label={'删除'+c.title} onClick={async()=>{if(await ask('删除项目？','「'+c.title+'」将从官网和项目库移除，已上传的素材会保留。','删除项目'))saveProject(c,true)}}><Trash2/></button>}
  </div>}</BulkProjects>
  {listError?<p role="alert">{listError} <button onClick={()=>reload(n=>n+1)}>重试</button></p>:pending?<ListSkeleton rows={overview?5:8}/>:!rows.length&&<p className="yc-empty">没有匹配的项目</p>}
  {!overview&&!pending&&<footer><small>共 {snap.total} 个项目</small><button aria-label="上一页" disabled={at<=1} onClick={()=>go(at-1)}><ChevronLeft/></button>{at} / {last}<button aria-label="下一页" disabled={at>=last} onClick={()=>go(at+1)}><ChevronRight/></button></footer>}
 </section>
 return <div className="yc-shell">
  <aside className="yc-side"><Brand/><small>内容管理</small>
   <nav ref={nav}>{pages.map(([key,name,Icon])=><button key={key} data-tab={key} aria-current={target===key?'page':undefined} onClick={()=>open(key)}><i><Icon/></i>{name}</button>)}</nav>
   <div className="yc-user"><i>A</i><div>管理员<small>admin</small></div><button aria-label="退出登录" onClick={signOut}><LogOut/></button></div>
  </aside>
  <main><header><span><i/>管理工作区</span><a href="/" target="_blank" rel="noreferrer">查看官网<ArrowUpRight/></a><button aria-label="退出登录" onClick={signOut}><LogOut/></button></header>
   <div ref={view} className="yc-view">
   <div className="yc-head"><h1>{editing?(editing==='new'?'新建项目':'编辑项目'):current[1]}</h1>
    {!editing&&(overview||tab==='cases')&&<button className="blue" disabled={saving||pending} onClick={()=>start('new')}><Plus/>新建项目</button>}
   </div>
   {err&&<p role="alert">{err}</p>}
   <fieldset key={tab} disabled={saving}>
   {editing?<Editor version={editing==='new'?undefined:snap.versions?.[editing.id]} item={editing==='new'?undefined:editing} db={db} close={async()=>{if(await discard())move('cases',-1,()=>edit(undefined))}} submit={(c,onSaved,baseVersion)=>saveProject(c,false,onSaved,baseVersion)}/>:
    overview?<>
     <section className="yc-stats">{counts.map(([label,n])=><button key={label} onClick={()=>open('cases',label)}><span>{label==='全部'?'全部项目':label==='推荐'?'首页推荐':label}<ChevronRight/></span><strong>{pending?'…':n}</strong></button>)}</section>
     <div className="yc-board">{list}<section className="yc-dist"><h2>专业分布</h2><p>按已发布项目统计</p>{zones.map(z=>{
      const n=pending?0:snap.byZone[z.id]??0
      return <button key={z.id} data-zone={z.id} onClick={()=>{open('cases','已发布',z.id)}}><span>{z.name.replace('方向','')}<b>{pending?'…':n}</b></span><i><em style={{width:n*100/(published||1)+'%'}}/></i></button>
     })}</section></div>
    </>:tab==='cases'?list:tab==='media'?<section><MediaGrid/></section>:
    tab==='analytics'?<Analytics/>:tab==='inquiries'?<InquiryInbox/>:tab==='security'?<Security/>:tab==='account'?<><div className="yc-form"><Backups revision={snap.revision} lock={busy} restored={next=>{restored(next);notify()}}/></div><FullAccount key={snap.revision} revision={snap.revision} save={data=>commit(()=>api<Snapshot>('admin/content',{data,revision:snap.revision},'PUT'))}/></>:<Configuration key={snap.revision} tab={tab} db={db} byCategory={snap.byCategory} save={saveSettings}/>}
   </fieldset></div>
  </main>
  {modal}
  {notice&&<div role="status" className="yc-toast"><Check/>{notice}</div>}
 </div>
}
export default function Studio(){
 const [snap,set]=useState<ProjectPage|null>(),[problem,report]=useState('')
 const [analyst,identify]=useState('')
 async function load(){
  try{
   const user=await api<{role:string,name:string}>('admin/session')
   if(user.role==='analyst'){identify(user.name);set(null);report('');return}
   identify('')
   set(await readPage(projectPath()))
  }
  catch(e){if(e instanceof ApiError&&e.status===401)set(null);else report(readable(e))}
 }
 useEffect(()=>{
  document.title='研创亦行 · 管理中心'
  const expired=(e:Event)=>{clearEditorDrafts(e instanceof CustomEvent&&e.detail==='remote');identify('');set(null)}
  const remote=(e:StorageEvent)=>{
   if(e.key===endKey&&e.newValue)window.dispatchEvent(new CustomEvent('yc-expired',{detail:'remote'}))
  }
  window.addEventListener('storage',remote)
  window.addEventListener('yc-expired',expired)
  load()
  return ()=>{window.removeEventListener('yc-expired',expired);window.removeEventListener('storage',remote)}
 },[])
 useEffect(()=>{
  if(!snap&&!analyst)return
  const check=()=>{if(!document.hidden)void api<{name:string}>('admin/session').then(user=>{if(user.name!==(analyst||'admin'))location.reload()}).catch(()=>{})}
  const timer=setInterval(check,60000)
  window.addEventListener('focus',check)
  return ()=>{clearInterval(timer);window.removeEventListener('focus',check)}
 },[snap,analyst])
 if(analyst)return <div className="yc"><main className="yc-view">
  <div className="yc-head"><h1>经营统计</h1><span>{analyst} · 只读</span>
   <button onClick={async()=>{try{await api('logout',{});window.dispatchEvent(new Event('yc-expired'));report('')}catch(e){report(readable(e))}}}>退出登录</button>
  </div>
  {problem&&<p role="alert">{problem}</p>}<Analytics/>
 </main></div>
 return <div className="yc">{problem?<div className="yc-empty">{problem}<button onClick={()=>location.reload()}>重试</button></div>:snap===undefined?<PageSkeleton/>:
  snap?<Workspace snap={snap} refresh={set} logout={async()=>{try{await api('logout',{});window.dispatchEvent(new Event('yc-expired'))}catch(e){report(readable(e))}}}/>:<Login done={load}/>}</div>
}
