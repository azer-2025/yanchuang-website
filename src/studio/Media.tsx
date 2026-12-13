import {useEffect,useRef,useState} from 'react'
import {createPortal} from 'react-dom'
import {Upload,ImagePlus,X,Film,Check,Search,Trash2,Undo2,Download,ChevronLeft,ChevronRight,HardDrive,Play,FolderOpen} from 'lucide-react'
import type {Media} from '../prototype/model'
import {api,readable} from './api'
import {useConfirmation} from './Confirm'
import {useIndicator} from './motion'
import {Select} from './Select'
import './media.css'

type Asset={id:string;width?:number|null;height?:number|null;name:string;mime:string;bytes:number;created:string;uses:number;trashed_at:string|null}
type Stats={active:number;unused:number;trash:number;total:number;bytes:number;recycled:number;available:number}
type Page={items:Asset[];stats:Stats;page:number;pages:number}
type Usage={title:string;status:string}
type Uploaded=Media&{reused?:boolean;restored?:boolean;processingUnavailable?:boolean}
const originalOnly='原图已上传，图片处理暂不可用，未生成缩略图'
const formats=[{id:'all',name:'全部类型'},{id:'image',name:'图片'},{id:'video',name:'视频'}]
const views=[['all','全部'],['used','使用中'],['unused','未使用'],['trash','回收站']]
function size(value:number){
 const levels=['B','KB','MB','GB','TB']
 let i=0
 while(value>=1024&&i<levels.length-1){value/=1024;i++}
 return Number(value.toFixed(value<10?2:1))+' '+levels[i]
}
function asMedia(asset:Asset):Media{
 return {id:asset.id,name:asset.name,kind:asset.mime.startsWith('image')?'image':'video',src:'/api/files/'+asset.id}
}
function Preview({item,close}:{item:Asset;close:()=>void}){
 const ref=useRef<HTMLDialogElement>(null)
 const [links,set]=useState<Usage[]>()
 const [error,fail]=useState('')
 const media=asMedia(item)
 useEffect(()=>{
  const el=ref.current!
  el.showModal()
  api<Usage[]>('admin/media/'+item.id+'/links').then(set).catch(e=>fail(readable(e)))
  return ()=>el.close()
 },[item.id])
 return createPortal(<dialog className="yc-preview" aria-label="素材详情" ref={ref} onCancel={close}
  onClick={e=>{if(e.target===ref.current)close()}}>
  <div>
   <div className="yc-inline"><h2>{item.name}</h2><button type="button" aria-label="关闭预览" onClick={close}><X/></button></div>
   {media.kind==='image'?<img alt={item.name} src={media.src}/>:<video src={media.src} controls playsInline preload="metadata"/>}
   <div className="yc-inline"><small>{item.mime.split('/')[1].toUpperCase()} · {item.width&&item.height?item.width+' × '+item.height+' · ':''}{size(item.bytes)} · {new Date(item.created).toLocaleDateString()}</small>
    <a href={media.src} download={item.name}><Download/>下载原件</a></div>
   <h3>引用位置</h3>
   {links?.length?links.map((link,i)=><p key={i}>{link.title} · {link.status==='draft'?'草稿':'已发布'}</p>):
    <p>{error||(links?'当前没有引用':'正在检查引用…')}</p>}
  </div>
 </dialog>,document.querySelector('.yc-shell')!)
}

export function MediaGrid({pick,kind}:{pick?:(m:Media)=>void;kind?:Media['kind']}){
 const [page,go]=useState(1),[q,search]=useState(''),[view,show]=useState('all'),[type,filter]=useState('all')
 const [data,set]=useState<Page>(),[error,fail]=useState(''),[message,tell]=useState('')
 const [version,refresh]=useState(0),[busy,work]=useState(false),[loading,wait]=useState(true)
 const [selected,preview]=useState<Asset>()
 const choosing=!!pick
 const tabs=useIndicator<HTMLDivElement>(view)
 const {ask,modal}=useConfirmation()
 useEffect(()=>{
  let active=true
  wait(true);fail('')
  const query=new URLSearchParams({q,view,kind:kind||type,page:String(page),limit:choosing?'6':'12'})
  const timer=setTimeout(()=>{
   api<Page>('admin/media?'+query).then(result=>{
    if(active){set(result);if(page!==result.page)go(result.page)}
   }).catch(e=>{if(active)fail(readable(e))}).finally(()=>{if(active)wait(false)})
  },q?240:0)
  return ()=>{active=false;clearTimeout(timer)}
 },[kind,type,page,q,version,view,choosing])
 function reset(){
  go(1);search('');filter('all');show('all')
 }
 async function change(item:Asset,action:'trash'|'restore'|'purge'){
  if(action==='trash'&&!await ask('移入回收站？',item.name+' 将从素材选择器中隐藏，可在回收站恢复。','移入回收站'))return
  if(action==='purge'&&!await ask('永久删除素材？','将从本机移除「'+item.name+'」及其预览文件，无法通过回收站撤销。已有完整备份不受影响。','永久删除'))return
  work(true);tell('')
  try{
   const result=await api<{pending:boolean}>('admin/media/'+item.id,{action},'PATCH')
   tell(result.pending?'素材已移除，磁盘文件将在服务重启时重试清理。':{trash:'已移入回收站',restore:'已恢复到素材库',purge:'已永久删除'}[action])
  }catch(e){tell(readable(e))}finally{refresh(v=>v+1);work(false)}
 }
 const stats=data?.stats
 return <div className="yc-assets">
  {modal}
  {selected&&<Preview item={selected} close={()=>preview(undefined)}/>}
  {!pick&&<>
   <div className="yc-storage">
    <i><HardDrive/></i>
    <div><strong>{stats?size(stats.bytes):'—'} <small>素材占用</small></strong>
     <small>{stats?stats.active+' 个素材 · '+stats.unused+' 个未使用 · 本地可用 '+size(stats.available):'正在读取本地空间…'}</small></div>
    <Picker library onChange={m=>{
     const item=m as Uploaded
     tell(item.processingUnavailable?originalOnly:item.restored?'相同文件已从回收站恢复':item.reused?'已复用相同文件，没有重复占用空间':'素材已上传')
     reset();refresh(n=>n+1)
    }}/>
   </div>
   <small>PNG、JPEG、WebP 最大 12 MB，MP4、WebM 最大 200 MB</small>
   <div className="yc-asset-tabs"><div ref={tabs} className="yc-segments">
    {views.map(([key,label])=><button key={key} type="button" aria-pressed={view===key} onClick={()=>{show(key);go(1);tell('')}}>{label}{key==='trash'&&stats?.trash?' '+stats.trash:''}</button>)}
   </div></div>
  </>}
  <div className="yc-inline yc-filters">
   <div className="yc-search"><Search/><input type="search" aria-label="搜索素材" placeholder="搜索文件名" maxLength={200} value={q} onChange={e=>{search(e.target.value);go(1)}}/></div>
   {!kind&&<Select kind="category" label="素材类型" options={formats} value={type} onChange={v=>{filter(v);go(1)}}/>}
  </div>
  {view==='trash'&&stats&&<p>回收站占用 {size(stats.recycled)}，不会自动清空。保存历史仍需使用的文件不可永久删除。</p>}
  <div role="status">{message}</div>
  {error?<p>{error} <button type="button" onClick={()=>refresh(v=>v+1)}>重试</button></p>:
   !data?<p>正在读取素材…</p>:<>
   <div className="yc-media" aria-busy={loading}>
    {data.items.map(item=><figure key={item.id}>
     <button type="button" className="yc-thumb" aria-label={'预览 '+item.name} onClick={()=>preview(item)}>
      <img src={'/api/admin/media/'+item.id+'/preview'} loading="lazy" alt="" onError={e=>e.currentTarget.hidden=true}/>
      {item.mime.startsWith('video/')&&<i><Play/></i>}
      <small>{item.mime.split('/')[1].toUpperCase()}</small>
     </button>
     <figcaption title={item.name}>{item.name}</figcaption>
     <small>{item.width&&item.height?item.width+' × '+item.height+' · ':''}{size(item.bytes)} · {new Date(item.created).toLocaleDateString()}</small>
     <div className="yc-inline">
      {pick?<button type="button" onClick={()=>pick(asMedia(item))}><Check/>使用</button>:
       item.trashed_at?<><button type="button" disabled={busy} onClick={()=>change(item,'restore')}><Undo2/>恢复</button>
        <button type="button" className="yc-bin" disabled={busy} onClick={()=>change(item,'purge')}>永久删除</button></>:
       <><button type="button" className="yc-usage" onClick={()=>preview(item)}>{item.uses?item.uses+' 处引用':'未使用'}</button>
        <button type="button" className="yc-bin" title={item.uses?'请先移除所有引用':'移入回收站'} aria-label={'移入回收站 '+item.name} disabled={busy||!!item.uses} onClick={()=>change(item,'trash')}><Trash2/></button></>}
     </div>
    </figure>)}
   </div>
   {!loading&&!data.items.length&&<div className="yc-assets-empty"><FolderOpen/><p>{q||type!=='all'?'没有匹配的素材':view==='trash'?'回收站为空':'暂无符合条件的素材'}</p></div>}
   <footer><small>共 {data.stats.total} 个</small>
    <button type="button" aria-label="上一页素材" disabled={loading||data.page<=1} onClick={()=>go(data.page-1)}><ChevronLeft/></button>
    {data.page} / {data.pages}
    <button type="button" aria-label="下一页素材" disabled={loading||data.page>=data.pages} onClick={()=>go(data.page+1)}><ChevronRight/></button>
   </footer>
  </>}
 </div>
}

export function Picker({kind,value,onChange,library=false}:{kind?:Media['kind'];value?:Media;onChange:(m?:Media)=>void;library?:boolean}){
 const [busy,setBusy]=useState(false),[error,setError]=useState(''),[show,setShow]=useState(false)
 const [notice,setNotice]=useState('')
 async function upload(file:File){
  setNotice('')
  setError('')
  if(kind&&!file.type.startsWith(kind+'/')){setError(kind==='video'?'请选择视频文件':'请选择图片文件');return}
  const max=file.type.startsWith('image')?12:200
  if(file.size>max*1048576){setError('文件不能超过 '+max+' MB');return}
  setBusy(true)
  try{
   const form=new FormData()
   form.append('file',file)
   const media=await api<Uploaded>('admin/media',form)
   if(kind&&kind!==media.kind){setError('请选择匹配的素材类型');return}
   const {id,name,src,kind:mediaKind}=media
   if(!library&&media.processingUnavailable)setNotice(originalOnly)
   onChange(library?media:{id,name,src,kind:mediaKind});setShow(false)
  }catch(e){setError(readable(e))}finally{setBusy(false)}
 }
 const image='image/jpeg,image/png,image/webp',video='video/mp4,video/webm'
 return <div className="yc-picker">
  {value&&<div className="yc-file">
   {value.kind==='image'&&value.src?<img src={value.src} alt=""/>:<Film/>}
   <span title={value.name}>{value.name}{!value.src&&' · 需重新上传'}</span>
   <button type="button" aria-label="移除素材" disabled={busy} onClick={()=>onChange()}><X/></button>
  </div>}
  <div className="yc-pick-actions">
   <label className="yc-upload"><Upload aria-hidden="true"/>{busy?'正在上传…':library?'上传素材':kind==='video'?'上传视频':'上传图片'}
    <input type="file" disabled={busy} accept={!kind?image+','+video:kind==='image'?image:video} onChange={e=>{const f=e.target.files?.[0];if(f)upload(f);e.target.value=''}}/>
   </label>
   {!library&&<button type="button" aria-expanded={show} disabled={busy} onClick={()=>setShow(!show)}><ImagePlus/>{show?'收起':'素材库'}</button>}
  </div>
  {error&&<p role="alert">{error}</p>}
  {notice&&value&&<p role="status">{notice}</p>}
  {show&&<MediaGrid kind={kind} pick={m=>{onChange(m);setShow(false)}}/>}
 </div>
}
