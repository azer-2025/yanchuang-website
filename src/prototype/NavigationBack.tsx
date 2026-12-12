import {pageNavigation,returnToPreviousPage,visitPage} from './navigation';
export const backParent=(path:string)=>pageNavigation(path).parent;
export function NavigationBack({path}:{path:string}){
 if(!pageNavigation(path).showBack)return null;
 const fallback=backParent(path);
 return <a className="navigation-back" href={fallback} aria-label="返回上一页" onClick={e=>{
  if(e.button!==0||e.ctrlKey||e.metaKey||e.shiftKey||e.altKey)return;
  e.preventDefault();
  if(!window.dispatchEvent(new Event('prototype-navigate',{cancelable:true})))return;
  if(!returnToPreviousPage())visitPage(fallback,true);
 }}><span aria-hidden="true">←</span><span className="navigation-back-text">返回</span></a>;
}
