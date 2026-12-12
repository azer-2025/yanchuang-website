import {useEffect,useState} from 'react'
import {Upload,ImagePlus,X,Film,Check} from 'lucide-react'
import type {Media} from '../prototype/model'
import {api,readable} from './api'
type Asset={id:string;name:string;mime:string;bytes:number;created:string}
function asMedia(asset:Asset):Media{
 return {id:asset.id,name:asset.name,kind:asset.mime.startsWith('image')?'image':'video',src:'/api/files/'+asset.id}
}
export function MediaGrid({pick,kind}:{pick?:(m:Media)=>void;kind?:Media['kind']}){
 const [items,set]=useState<Asset[]>()
 const [error,fail]=useState('')
 useEffect(()=>{api<Asset[]>('admin/media').then(set).catch(e=>fail(readable(e)))},[])
 const list=items?.filter(m=>!kind||m.mime.startsWith(kind+'/'))
 if(!list?.length)return <p className="yc-empty">{error||(!items?'读取素材中…':'暂时没有匹配的素材，上传后即可复用。')}</p>
 return <div className="yc-media">{list.map(item=>{
  const m=asMedia(item)
  return <figure key={item.id}>
   {m.kind==='image'?<img src={m.src} loading="lazy" alt={m.name}/>:<video controls src={m.src} preload="metadata"/>}
   <figcaption>{m.name}</figcaption><small>{(item.bytes/1048576).toFixed(2)} MB · {new Date(item.created).toLocaleDateString()}</small>
   {pick&&<button type="button" onClick={()=>pick(m)}><Check/>使用</button>}
  </figure>
 })}</div>
}
export function Picker({kind,value,onChange,library=false}:{kind?:Media['kind'];value?:Media;onChange:(m?:Media)=>void;library?:boolean}){
 const [busy,setBusy]=useState(false),[error,setError]=useState(''),[show,setShow]=useState(false)
 async function upload(file:File){
  setError('')
  const max=file.type.startsWith('image')?12:200
  if(file.size>max*1048576){setError('文件不能超过 '+max+' MB');return}
  setBusy(true)
  try{
   const form=new FormData()
   form.append('file',file)
   const media=await api<Media>('admin/media',form)
   onChange(media);setShow(false)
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
  {show&&<MediaGrid kind={kind} pick={m=>{onChange(m);setShow(false)}}/>}
 </div>
}
