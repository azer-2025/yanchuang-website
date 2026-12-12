import {useState} from 'react';
import {Database} from './model';
import {getZones} from './BusinessZones';
import {zonePath} from './business';
export const primaryLinks=[['首页','/'],['项目案例','/cases'],['专业专区','/#directions'],['服务与保障','/#service-process'],['关于我们','/#about']];
export function PrimaryLinks({db,onNavigate}:{db:Database;onNavigate?:()=>void}){const[open,setOpen]=useState(false);return <>{primaryLinks.map(([name,href])=>name==='专业专区'?<div className="primary-zone-menu" key={href}><button aria-expanded={open} onClick={()=>setOpen(!open)}>专业专区 <span>⌄</span></button>{open&&<div className="primary-zone-panel">{getZones(db).map(z=><a href={zonePath(z.id)} key={z.id} onClick={()=>{setOpen(false);onNavigate?.()}}>{z.name} <span>↗</span></a>)}<a href="/#directions" onClick={()=>{setOpen(false);onNavigate?.()}}>查看全部专业方向 →</a></div>}</div>:<a key={href} href={href} onClick={onNavigate} aria-current={location.pathname===href?'page':undefined}>{name}</a>)}</>}
