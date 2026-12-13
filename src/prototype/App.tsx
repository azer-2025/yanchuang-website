import {currentLocation,initializeNavigation,syncNavigation,visitPage} from './navigation';
import {ObolHome,ObolNav} from './ObolHome';
import {OceanHome} from './OceanHome';
import {CasesPage} from './CaseBrowser';
import {CaseArchive} from './CaseArchive';
import {ProjectLibrary} from './ProjectLibrary';
import {isZone} from './business';
import {useState,useEffect,useRef} from 'react';
import type {Database,Case} from './model';
import {api,ApiError} from '../studio/api';

import {CaseDetail,caseTransition} from './ProjectDetail';
import {SiteNav,Contact} from './Public';
import {fragmentTarget,glideToHomeAnchor} from './home-anchor';
import './prototype.css';

function PublishedDetail({id,db}:{id:string;db:Database}){
 const [project,set]=useState<Case>()
 const [message,error]=useState('')
 const [attempt,retry]=useState(0)
 useEffect(()=>{
  let active=true
  api<{project:Case}>('projects/'+id).then(result=>{
   if(active){set(result.project);error('')}
  }).catch(e=>{
   if(active){set(undefined);error(e instanceof ApiError&&e.status===404?'项目已下架或不存在':'项目加载失败')}
  })
  return ()=>{active=false}
 },[id,db,attempt])
 if(project)return <CaseDetail c={project} db={db}/>
 return <section className="p-section p-wrap p-empty" role="status">
  {message?<><h1>{message}</h1><button className="p-btn" onClick={()=>{error('');retry(n=>n+1)}}>重试</button> <a href="/cases">浏览项目案例</a></>:'正在加载项目…'}
 </section>
}
function scrollToAnchor(hash: string) {
 fragmentTarget(hash)?.scrollIntoView({behavior:'instant'});
}

export function PrototypeApp({db}:{db:Database}){
 const [href,setHref]=useState(currentLocation),[transitioning,setTransitioning]=useState(false);
 const handledAnchor=useRef<string|null>(null);
 const transitionTimer=useRef<ReturnType<typeof setTimeout>|undefined>(undefined);
 const route=new URL(href,location.origin);
 const path=route.pathname.replace(/\/$/,'')||'/';
 const legacyAbout=path==='/about'||path==='/about/our-words';
 const oceanHome=path==='/'||path==='/ocean-preview'||legacyAbout;
 const library=path==='/cases'&&(route.searchParams.get('view')==='all'||route.hash==='#case-results');
 const archive=path==='/cases'&&!library;
 useEffect(()=>{
  initializeNavigation();
  let stopGlide:(()=>void)|undefined;
  const changed=()=>{stopGlide?.();stopGlide=undefined;setHref(currentLocation())};
  const pop=()=>{
   handledAnchor.current=null;
   syncNavigation();
   const top=history.state?.caseReturnY;
   if(document.querySelector('.kr-preview[data-editor=false]')&&typeof top==='number'){
    caseTransition('close',()=>{
     changed();
     history.scrollRestoration='auto';
    },top);
   }else changed();
  };
  const click=(e:MouseEvent)=>{
   if(e.defaultPrevented||e.button!==0||e.ctrlKey||e.metaKey||e.shiftKey||e.altKey)return;
   const a=e.target instanceof Element?e.target.closest('a'):null;if(!a||a.target||a.hasAttribute('download'))return;
   const url=new URL(a.href);if(url.origin!==location.origin||!['http:','https:'].includes(url.protocol))return;
   e.preventDefault();if(!window.dispatchEvent(new Event('prototype-navigate',{cancelable:true})))return;
   const next=url.pathname+url.search+url.hash;
   const sameAnchor=next===currentLocation();
   const canGlide=url.pathname==='/'||url.pathname==='/ocean-preview';
   const homeAnchor=canGlide&&url.pathname===location.pathname&&url.search===location.search?fragmentTarget(url.hash):null;
   handledAnchor.current=homeAnchor&&!sameAnchor?next:null;
   if(homeAnchor){
    visitPage(next);
    stopGlide=glideToHomeAnchor(homeAnchor,e.detail===0);
    return;
   }
   const isRouteSwitch=url.pathname!==location.pathname||url.search!==location.search;
   const reducedMotion=window.matchMedia('(prefers-reduced-motion: reduce)').matches;
   if(isRouteSwitch&&!reducedMotion&&!url.pathname.startsWith('/admin')){
    clearTimeout(transitionTimer.current);
    setTransitioning(true);
    transitionTimer.current=setTimeout(()=>{
     visitPage(next);
     if(!url.hash)window.scrollTo({top:0,behavior:'instant'});
     requestAnimationFrame(()=>setTransitioning(false));
    },180);
    return;
   }
   visitPage(next);
   if(!url.hash)window.scrollTo({top:0,behavior:'instant'});
   else if(sameAnchor)scrollToAnchor(url.hash);
  };
  window.addEventListener('popstate',pop);window.addEventListener('prototype-location-change',changed);document.addEventListener('click',click);
  return()=>{clearTimeout(transitionTimer.current);stopGlide?.();window.removeEventListener('popstate',pop);window.removeEventListener('prototype-location-change',changed);document.removeEventListener('click',click)};
 },[]);
 useEffect(()=>{
  if(handledAnchor.current===href){handledAnchor.current=null;return;}
  if(!location.hash)return;
  // Resolve home deep links before the hero starts fetching clips for the wrong viewport.
  if(oceanHome && fragmentTarget(location.hash)){scrollToAnchor(location.hash);return;}
  let timer:ReturnType<typeof setTimeout>;
  const locate=()=>{timer=setTimeout(()=>scrollToAnchor(location.hash),100)};
  if(document.readyState==='complete')locate();else window.addEventListener('load',locate,{once:true});
  return()=>{clearTimeout(timer);window.removeEventListener('load',locate)};
 },[href,oceanHome]);
 useEffect(()=>{if(legacyAbout)visitPage('/#about',true);},[legacyAbout]);
 const detail=/^\/cases\/[\w-]+$/.test(path)?db.cases.find(c=>'/cases/'+c.id===path&&c.status==='published'):undefined;
 const zoneId=path.split('/')[2];let page;
 const guide=path==='/computer'||(path.startsWith('/directions/')&&isZone(zoneId));
 if(oceanHome)page=<OceanHome db={db}/>;
 else if(path==='/obol-preview')page=<ObolHome db={db}/>;
 else if(library)page=<ProjectLibrary db={db}/>;
 else if(archive)page=<CaseArchive db={db}/>;
 else if(path==='/cases'||path==='/other'||path==='/computer'||path.startsWith('/directions/')&&isZone(zoneId))page=<CasesPage key={guide?"guide":path} db={db} zone={path==='/computer'?'software':path.startsWith('/directions/')&&isZone(zoneId)?zoneId:undefined}/>;
 else if(detail)page=<PublishedDetail key={detail.id} id={detail.id} db={db}/>;
 else page=<section className="p-section p-wrap p-empty"><h1>没有找到这个页面</h1><p>案例可能尚未发布或已被删除。</p><a className="p-btn" href="/cases">浏览项目案例</a></section>;
 const pageClass=path==='/obol-preview'?' obol-site':oceanHome?' home-v05 ocean-preview ocean-site':'';
 return <div className={'prototype-app'+pageClass}>{!detail&&!guide&&!library&&!archive&&!oceanHome&&(path==='/obol-preview'?<ObolNav/>:<SiteNav path={path} db={db}/>)}<main key={guide?"guide":path+(archive?'-archive':library?'-library':'')} className="sea-route-stage">{page}</main>{!detail&&!guide&&!library&&!archive&&path!=='/obol-preview'&&!oceanHome&&<Contact db={db}/>}<div className="sea-page-curtain" data-active={transitioning} aria-hidden="true"/></div>
}


import './business.css';

import './home-v03.css';

import './ocean.css';




import './dive.css';


import './home-v2.css';

import './home-v21.css';

import './direction-explorer.css';
import './home-surfaces.css';
import './guide-v2.css';
import './ocean-preview.css';
