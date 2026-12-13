import {CardImage} from './CardImage'
import {InquiryForm} from './InquiryForm'
import {WechatContact, wechatId} from './WechatContact';
import {PrimaryLinks} from './PrimaryLinks';
import {zoneName} from './business';
import {NavigationBack} from './NavigationBack';
import './navigation-back.css';
import {useState,useEffect} from 'react';
import {Art} from '../ProjectArt';
import {Case,Database,Media,mediaSource,split,rows} from './model';
import {projectShowcaseMode,projectVideo} from './projectShowcase';
export function SiteNav({path,db}:{path:string;db:Database}){const[open,setOpen]=useState(false);useEffect(()=>setOpen(false),[path]);return <header className="p-nav v2-navigation"><div className="navigation-brand-group"><NavigationBack path={path}/><a className="p-brand" href="/"><span>研</span><div>研创亦行<small>YANCHUANG YIXING</small></div></a></div><button className="p-menu" onClick={()=>setOpen(!open)} aria-expanded={open}>菜单 {open?'✕':'☰'}</button><nav aria-label="主导航" className={open?'is-open':''}><PrimaryLinks key={path} db={db} onNavigate={()=>setOpen(false)}/><a className="p-btn small" href="#contact" onClick={()=>setOpen(false)}>联系咨询 ↗</a></nav></header>}
export function Title({k,title,desc}:{k:string;title:string;desc?:string}){return <div className="p-title"><small>{k}</small><h2>{title}</h2>{desc&&<p>{desc}</p>}</div>}
export function MediaView({media,fallback=false}:{media?:Media;fallback?:boolean}){const src=mediaSource(media);if(src)return media?.kind==='video'?<video className="p-media" src={src} controls preload="metadata"/>:<img className="p-media" src={src} alt={media?.name||'项目图片'}/>;return fallback||media?<div className="p-media-missing"><span>{media?.kind==='video'?'▷':'▧'}</span><p>{media?'临时文件已失效，请在后台重新选择':'未选择文件'}</p>{media&&<small>{media.name}</small>}</div>:null;}
export function Cover({c}:{c:Case}){if(c.cover?.kind==='image' && c.cover.src)return <CardImage className="p-media" src={c.cover.src} alt="" fallback={<Art type={c.visual}/>}/>;if(c.cover)return <MediaView media={c.cover}/>;return <Art type={c.visual}/>;}
export function CaseCard({c,db,home=false,project=false}:{c:Case;db:Database;home?:boolean;project?:boolean}){
 const video=project&&projectShowcaseMode(c)==='video'&&projectVideo(c);
 const href='/cases/'+c.id+(project&&c.zone&&c.zone!=='pending'?'?from='+c.zone:'');
 return <a href={href} className={'p-case'+(project?' p-project-card':'')}><div className="p-case-cover"><Cover c={c}/><span className="p-demo">演示项目</span>{video&&<span className="p-video-badge">VIDEO DEMO / 视频演示</span>}</div><div className="p-case-body"><small>{project?zoneName(c.zone,db.zones):home?zoneName(c.zone,db.zones):(db.categories.find(x=>x.id===c.category)?.name||'未分类')+' · '+c.major}</small><h3>{c.title}</h3><p>{c.summary}</p><div className="p-tags">{split(c.stack).slice(0,home?3:4).map((s,i)=><span key={i}>{s}</span>)}</div><div className="p-case-more">查看项目详情 <span>↗</span></div></div></a>
}
export function Contact({db,gentle=false,title,description}:{db:Database;gentle?:boolean;title?:string;description?:string}){
 const wechat=wechatId(db.contact.wechat);
 const source=db.contact.qr?.kind==='image' ? mediaSource(db.contact.qr) : undefined;
 const [failed,setFailed]=useState<string>();
 const image=source && source!==failed ? source : undefined;
 return <section className="p-contact" id="contact"><div className="p-wrap p-contact-inner"><div><small>从当前问题开始</small><h2>{title??(gentle?'先了解情况，再决定下一步。':'你的项目，现在卡在哪一步？')}</h2>{description?<p>{description}</p>:gentle?<p>把你的题目、已有进度或暂时的顾虑发过来，<br/>先从一次具体的沟通开始。</p>:<p>把题目、技术栈和当前进度发过来，<br/>一起梳理更清晰的下一步。</p>}<div className="p-contact-tags">问题分析 <i>／</i> 阶段梳理 <i>／</i> 下一步建议</div>
  {(wechat || image) && <p className="p-contact-note">{db.contact.note}</p>}
  {wechat && <WechatContact key={wechat} id={wechat}/>}
  <InquiryForm/>
 </div>
 <div className="p-qr">
  {image ? <><img className="p-media" src={image} alt="微信咨询二维码" onError={()=>setFailed(image)}/><b>微信扫码咨询</b></>
    : <div className="p-qr-empty" role="status">{source?'二维码加载失败':'暂无微信二维码'}
       <small>{wechat?'请在微信搜索上方微信号':source?'请稍后再试':'暂未开通微信咨询'}</small>
      </div>}
 </div></div></section>}
function InfoGrid({text}:{text:string}){return <div className="p-info-grid">{rows(text).map((r,i)=><article key={i}><span>0{i+1}</span><h3>{r.title}</h3><p>{r.desc}</p></article>)}</div>}
export function AboutPage({db}:{db:Database}){return <><section className="p-list-hero p-soft"><div className="p-wrap"><small>ABOUT YANCHUANG YIXING</small><h1>从真实沟通开始，<br/>让支持更有依据</h1><p>武汉研创亦行科技有限公司</p></div></section><section className="p-section p-wrap p-about-summary"><div><Title k="01 / ABOUT" title="关于研创亦行"/><p>{db.company.intro}</p></div><Art type="model"/></section><section className="p-section p-wrap"><Title k="02 / TIMELINE" title="持续积累，一步步完善" desc="以下发展历程为需求提供的示例内容，正式上线前需核实。"/><div className="p-timeline">{rows(db.company.timeline).map((r,i)=><div key={i}><b>{r.title}</b><p>{r.desc}</p></div>)}</div></section><section className="p-soft"><div className="p-section p-wrap"><Title k="03 / PROCESS" title="清晰的沟通与服务流程"/><InfoGrid text={db.company.process}/></div></section><section className="p-section p-wrap"><Title k="04 / CONTACT" title="联系方式"/><p className="p-preserve">{db.company.contact}</p></section></>}
