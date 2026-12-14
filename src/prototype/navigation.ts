// Only verified entries created by this SPA are eligible for browser-history return.
const storageKey='yanchuang-navigation-v2';
const markerKey='yanchuangNavigation';
type Entry={id:string;url:string;scrollTop?:number};
type Trail={token:string;entries:Entry[];cursor:number};
let memory:Trail|undefined;
export const currentLocation=()=>location.pathname+location.search+location.hash;
const normalized=(path:string)=>path.replace(/\/+$/,'')||'/';
export function pageNavigation(path:string){
 const clean=normalized(path),parts=clean.split('/').filter(Boolean);
 const roots=['/','/cases','/other','/admin'];
 if(roots.includes(clean))return {level:1,parent:'/',showBack:false};
 if(clean==='/computer')return {level:2,parent:'/#directions',showBack:true};
 if(parts[0]==='directions'&&parts.length===2)return {level:2,parent:'/#directions',showBack:true};
 const parent=parts.length>1?'/'+parts.slice(0,-1).join('/'):'/';
 return {level:Math.max(1,parts.length),parent,showBack:parts.length>1};
}
function read():Trail|undefined{
 if(memory)return memory;
 try{const parsed=JSON.parse(sessionStorage.getItem(storageKey)||'null');if(parsed&&typeof parsed.token==='string'&&Array.isArray(parsed.entries)&&Number.isInteger(parsed.cursor))memory=parsed;}catch{}
 return memory;
}
function persist(trail:Trail){memory=trail;try{sessionStorage.setItem(storageKey,JSON.stringify(trail));}catch{/* In-memory navigation still works when storage is unavailable. */}}
function marker(trail:Trail){return {token:trail.token,index:trail.cursor,id:trail.entries[trail.cursor].id};}
function state(trail:Trail){return {...(history.state&&typeof history.state==='object'?history.state:{}),[markerKey]:marker(trail)};}
function verified():Trail|undefined{
 const trail=read(),mark=history.state?.[markerKey];
 if(!trail||!mark||mark.token!==trail.token||!Number.isInteger(mark.index))return;
 const entry=trail.entries[mark.index];
 if(!entry||entry.id!==mark.id||entry.url!==currentLocation())return;
 trail.cursor=mark.index;return trail;
}
export function savedScrollTop(){
 const trail=verified();
 const top=trail?.entries[trail.cursor].scrollTop;
 return typeof top==='number'&&Number.isFinite(top)?top:undefined;
}
export function initializeNavigation(){
 const existing=verified();if(existing){persist(existing);return;}
 const trail:Trail={token:crypto.randomUUID(),entries:[{id:crypto.randomUUID(),url:currentLocation()}],cursor:0};
 persist(trail);history.replaceState(state(trail),'',location.href);
}
export function syncNavigation(){initializeNavigation();}
export function visitPage(target:string,replace=false){
 const url=new URL(target,location.href);if(url.origin!==location.origin||url.pathname.startsWith('//'))return;
 initializeNavigation();const trail=verified()!;
 const next=url.pathname+url.search+url.hash;
 if(replace||url.pathname===location.pathname&&url.search===location.search){
  // Section anchors update the current page rather than becoming false back targets.
  trail.entries[trail.cursor]={id:trail.entries[trail.cursor].id,url:next};persist(trail);history.replaceState(state(trail),'',next);
 }else{
  trail.entries[trail.cursor].scrollTop=window.scrollY;
  trail.entries=trail.entries.slice(0,trail.cursor+1);trail.entries.push({id:crypto.randomUUID(),url:next});trail.cursor++;
  persist(trail);history.pushState(state(trail),'',next);
 }
 window.dispatchEvent(new Event('prototype-location-change'));
}
export function returnToPreviousPage():boolean{
 const trail=verified();if(!trail||trail.cursor<1||history.length<2)return false;
 const previous=trail.entries[trail.cursor-1];
 try{const url=new URL(previous.url,location.origin);if(url.origin!==location.origin||url.pathname===location.pathname&&url.search===location.search)return false;}catch{return false;}
 history.go(-1);return true;
}
