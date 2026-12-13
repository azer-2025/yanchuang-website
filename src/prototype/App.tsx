import {currentLocation,initializeNavigation,syncNavigation,visitPage} from './navigation';
import {pageHead,publicRoute} from '../publicHead';
import {usePublicAnalytics} from '../analytics';
import {lazy,Suspense,useState,useEffect,useRef,type ComponentType,type RefObject} from 'react';
import type {Database,Case} from './model';
import {ApiError} from '../studio/api';
import {loadPublicProject} from '../publicApi';
import {SiteBoundary,SiteFallbackNotice,SiteLoading,SiteStatus} from '../siteStatus';

import {caseTransition} from './caseTransition';
import {SiteNav,Contact} from './Public';
import {fragmentTarget,glideToHomeAnchor} from './home-anchor';
import './prototype.css';

// A rejected dynamic import is cached. Reload the document to get the current
// asset names instead of repeatedly retrying the same broken module.
function routePage<P extends object>(load:()=>Promise<ComponentType<P>>){
 return lazy(async()=>{
  try{return {default:await load()}}
  catch{return {default:()=> <SiteStatus kind="error" title="页面资源加载失败" retryLabel="刷新页面"/>}}
 })
}
const OceanHome=routePage(async()=> (await import('./OceanHome')).OceanHome)
const CasesPage=routePage(async()=> (await import('./CaseBrowser')).CasesPage)
const CaseArchive=routePage(async()=> (await import('./CaseArchive')).CaseArchive)
const ProjectLibrary=routePage(async()=> (await import('./ProjectLibrary')).ProjectLibrary)
const CaseDetail=routePage(async()=> (await import('./ProjectDetail')).CaseDetail)
const dev=(import.meta as ImportMeta & {env:{DEV:boolean}}).env.DEV
const ObolHome=dev?routePage(async()=> (await import('./ObolHome')).ObolHome):null
const ObolNav=dev?routePage(async()=> (await import('./ObolHome')).ObolNav):null

const publicOrigin=document.querySelector<HTMLMetaElement>('meta[name="yc-origin"]')?.content||''
function updateHead(route:ReturnType<typeof publicRoute>,project?:Case){
 const tags=document.createElement('template')
 tags.innerHTML=pageHead(route,publicOrigin,project).html
 document.head.querySelectorAll('[data-seo]').forEach(node=>node.remove())
 document.head.append(tags.content)
}

function PublishedDetail({id,db,showNotice}:{id:string;db:Database;showNotice:boolean}){
 const [result,setResult]=useState<{project:Case;stale:boolean}>()
 const [failure,setFailure]=useState<'not-found'|'error'>()
 const [attempt,retry]=useState(0)
 const [busy,setBusy]=useState(true)
 useEffect(()=>{
  const request=new AbortController()
  setBusy(true)
  setFailure(undefined)
  loadPublicProject(id,request.signal).then(data=>{
   if(!request.signal.aborted)setResult(data)
  }).catch(error=>{
   if(!request.signal.aborted){
    if(error instanceof ApiError&&error.status===404){setResult(undefined);setFailure('not-found')}
    else setFailure('error')
   }
  }).finally(()=>{if(!request.signal.aborted)setBusy(false)})
  return ()=>request.abort()
 },[id,db,attempt])
 usePublicAnalytics('/detail',false,result?.project.id)
 useEffect(()=>{
  if(result||failure)updateHead(publicRoute('/cases/'+id),result?.project)
 },[id,result,failure])
 const again=()=>retry(n=>n+1)
 if(result)return <>
  {showNotice&&(result.stale||failure)&&<SiteFallbackNotice busy={busy} onRetry={again}/>}
  <CaseDetail c={result.project} db={db}/>
 </>
 if(failure==='not-found')return <SiteStatus kind="not-found" scope="section" title="没有找到这个项目" description="该案例可能已下架或不存在。" homeHref="/cases"/>
 if(failure==='error')return <SiteStatus kind="error" scope="section" title="项目暂时无法加载" onRetry={again} homeHref="/cases"/>
 return <SiteLoading scope="section" label="正在加载项目…"/>
}
function scrollToAnchor(hash: string) {
 fragmentTarget(hash)?.scrollIntoView({behavior:'instant'});
}

// Run only after Suspense commits the target DOM, even on a slow first visit.
function RouteAnchor({href,oceanHome,handledAnchor}:{href:string;oceanHome:boolean;handledAnchor:RefObject<string|null>}){
 useEffect(()=>{
  if(handledAnchor.current===href){handledAnchor.current=null;return;}
  if(!location.hash)return;
  // Resolve home deep links before the hero starts fetching clips for the wrong viewport.
  if(oceanHome && fragmentTarget(location.hash)){scrollToAnchor(location.hash);return;}
  let timer:ReturnType<typeof setTimeout>;
  const locate=()=>{timer=setTimeout(()=>scrollToAnchor(location.hash),100)};
  if(document.readyState==='complete')locate();else window.addEventListener('load',locate,{once:true});
  return()=>{clearTimeout(timer);window.removeEventListener('load',locate)};
 },[href,oceanHome,handledAnchor]);
 return null
}

export function PrototypeApp({db,showDetailNotice=true}:{db:Database;showDetailNotice?:boolean}){
 const [href,setHref]=useState(currentLocation),[transitioning,setTransitioning]=useState(false);
 const handledAnchor=useRef<string|null>(null);
 const transitionTimer=useRef<ReturnType<typeof setTimeout>|undefined>(undefined);
 const route=new URL(location.origin+href);
 const {path,legacyAbout,library,detail,zone}=publicRoute(route.pathname,route.searchParams.get('view')==='all'||route.hash==='#case-results');

 const oceanHome=path==='/'||dev&&path==='/ocean-preview'||legacyAbout;
 const obol=dev&&path==='/obol-preview';
 usePublicAnalytics(path,library);
 useEffect(()=>{
  if(!detail)updateHead(publicRoute(path,library))
 },[path,library,detail]);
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
   if(/^\/admin(?:\/|$)/.test(url.pathname)||url.pathname.startsWith('//'))return;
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
 useEffect(()=>{if(legacyAbout)visitPage('/#about',true);},[legacyAbout]);
 let page;
 const guide=!!zone;
 if(oceanHome)page=<OceanHome db={db}/>;
 else if(obol&&ObolHome)page=<ObolHome db={db}/>;
 else if(library)page=<ProjectLibrary db={db}/>;
 else if(archive)page=<CaseArchive db={db}/>;
 else if(path==='/other'||zone)page=<CasesPage key={guide?"guide":path} db={db} zone={zone?.id}/>;
 else if(detail)page=<PublishedDetail key={detail} id={detail} db={db} showNotice={showDetailNotice}/>;
 else page=<SiteStatus kind="not-found" scope="section" title="没有找到这个页面"/>;
 const pageClass=obol?' obol-site':oceanHome?' home-v05 ocean-preview ocean-site':'';
 return <div className={'prototype-app'+pageClass}>{!detail&&!guide&&!library&&!archive&&!oceanHome&&(obol&&ObolNav?<Suspense fallback={null}><ObolNav/></Suspense>:<SiteNav path={path} db={db}/>)}<main key={guide?"guide":path+(archive?'-archive':library?'-library':'')} className="sea-route-stage"><SiteBoundary resetKey={path} fallback={retry=><SiteStatus kind="error" scope="section" onRetry={retry}/>}>
  <Suspense fallback={<SiteLoading scope="section"/>}>
   {page}
   <RouteAnchor href={href} oceanHome={oceanHome} handledAnchor={handledAnchor}/>
  </Suspense>
 </SiteBoundary></main>{!detail&&!guide&&!library&&!archive&&!obol&&!oceanHome&&<Contact db={db}/>}<div className="sea-page-curtain" data-active={transitioning} aria-hidden="true"/></div>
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
