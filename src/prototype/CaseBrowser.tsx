import {useProjectPage} from './useProjectPage';
import {Pager} from './ProjectLibrary';
import {SiteLoading,SiteStatus} from '../siteStatus';
import {useState} from 'react';
import {Database} from './model';
import {ZoneId} from './business';
import {getZones,ZoneHero} from './BusinessZones';
import {Title,CaseCard} from './Public';
import {ProfessionalGuide} from './ProfessionalGuide';
function CaseLibrary({db,zone}:{db:Database;zone?:ZoneId}){const[q,setQ]=useState(''),[cat,setCat]=useState(''),[tech,setTech]=useState(''),[direction,setDirection]=useState('');const current=getZones(db).find(z=>z.id===zone);
 const [page,setPage]=useState(1)
 const {result,categories:cats,tags,failed,onRetry}=useProjectPage(db,{zone:zone||direction,category:cat,tech,q,page})
 function go(next:number){
  setPage(next)
  document.getElementById('case-results')?.scrollIntoView()
 }
 return <>{current?<ZoneHero zone={current}/>:<section className="p-list-hero p-soft"><div className="p-wrap"><small>PROJECT LIBRARY / 四大业务方向</small><h1>项目案例中心</h1><p>按业务方向、案例分类或关键词，探索项目形式与技术路径。</p></div></section>}<section className="p-section p-wrap"><div className="p-filter-bar"><label className="p-search"><span>⌕</span><input aria-label="搜索案例" maxLength={240} placeholder="搜索项目名称、专业或技术栈" value={q} onChange={e=>{setPage(1);setQ(e.target.value)}}/>{q&&<button onClick={()=>{setPage(1);setQ('')}} aria-label="清除搜索">✕</button>}</label><span>示例项目 · 非真实客户成果</span></div>{!zone&&<div className="p-filters p-zone-filters" aria-label="业务方向筛选"><button className={!direction?'selected':''} aria-pressed={!direction} onClick={()=>{setPage(1);setDirection('');setCat('');setTech('')}}>全部方向</button>{getZones(db).map(z=><button key={z.id} className={direction===z.id?'selected':''} aria-pressed={direction===z.id} onClick={()=>{setPage(1);setDirection(z.id);setCat('');setTech('')}}>{z.name}</button>)}{!!db.publishedByZone?.pending&&<button className={direction==='pending'?'selected':''} onClick={()=>{setPage(1);setDirection('pending');setCat('');setTech('')}}>待分类</button>}</div>}<div className="p-filters" aria-label="案例分类">{[{id:'',name:'全部分类'},...cats].map(c=><button key={c.id} className={cat===c.id?'selected':''} aria-pressed={cat===c.id} onClick={()=>{setPage(1);setCat(c.id);setTech('')}}>{c.name}</button>)}</div>{tags.length>0&&<div className="p-tech"><small>案例技术标签</small><button onClick={()=>{setPage(1);setTech('')}} className={!tech?'selected':''} aria-pressed={!tech}>全部</button>{tags.map(t=><button key={t} onClick={()=>{setPage(1);setTech(t)}} aria-pressed={tech===t} className={tech===t?'selected':''}>{t}</button>)}</div>}<div className="p-heading-row" id="case-results"><Title k="PROJECTS / DEMO" title={current?'相关案例与项目形式':'全部项目案例'}/><span>{result?result.total+' 个结果':''}</span></div><div className="p-case-grid">{result?.data.cases.map(c=><CaseCard c={c} db={result.data} key={c.id}/>)}</div>
 {result&&result.pages>1&&<div className="kr p-catalog-pagination"><Pager page={result.page} total={result.pages} go={go}/></div>}
 {failed?<SiteStatus kind="error" scope="section" onRetry={onRetry}/>:!result?<SiteLoading scope="section"/>:!result.total&&<div className="p-empty"><h3>没有找到匹配的案例</h3><p>试试其他关键词或分类，也可咨询具体的专业方向。</p><button className="p-btn outline" onClick={()=>{setPage(1);setQ('');setCat('');setTech('');setDirection('')}}>重置筛选</button></div>}</section>{zone&&<section className="p-section p-wrap"><Title k="NEXT STEP" title="根据当前情况，选择更合适的方式"/><div className="p-paths"><div><small>EXPLORE</small><h3>项目参考</h3><p>先了解{current?.name}的项目形式、技术组合与实现路径。</p><a className="p-btn outline" href="#case-results">继续看案例 ↑</a></div><div><small>SUPPORT</small><h3>个性化辅导</h3><p>已有题目或部分成果？从当前进度与具体问题出发进行评估。</p><a className="p-btn" href="#contact">咨询当前项目 ↗</a></div></div></section>}</>}

export function CasesPage({db,zone}:{db:Database;zone?:ZoneId}) {
 const zones=getZones(db);
 const current=zones.find(z=>z.id===zone);
 return current ? <ProfessionalGuide zone={current} db={db} zones={zones}/> : <CaseLibrary db={db}/>;
}
