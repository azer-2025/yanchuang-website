import {ChevronLeft,ChevronRight} from 'lucide-react'
import './project-library.css'

export function Pager({page,total,go}:{page:number;total:number;go:(n:number)=>void}){
 const first=Math.max(1,Math.min(page-2,total-4))
 const pages=Array.from({length:Math.min(5,total)},(_,i)=>first+i)
 return <nav className="kr-pages" aria-label="案例分页">
  <button aria-label="上一页" disabled={page===1} onClick={()=>go(page-1)}><ChevronLeft/></button>
  <div className="kr-segments" style={{'--index':page-first} as React.CSSProperties}>
   {pages.map(n=><button key={n} aria-label={'第 '+n+' 页'} aria-current={page===n?'page':undefined} onClick={()=>go(n)}>{n}</button>)}
  </div>
  <button aria-label="下一页" disabled={page===total} onClick={()=>go(page+1)}><ChevronRight/></button>
  {total>5&&<label>跳至<input key={page} aria-label="跳转页码" type="number" inputMode="numeric" min={1} max={total} defaultValue={page}
   onKeyDown={e=>{if(e.key==='Enter')e.currentTarget.blur()}}
   onBlur={e=>{const n=e.currentTarget.valueAsNumber;if(Number.isInteger(n)&&n>=1&&n<=total)go(n);else e.currentTarget.value=String(page)}}/> / {total} 页</label>}
 </nav>
}
