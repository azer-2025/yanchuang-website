import {useEffect,useState,type ReactNode} from 'react'
import {RefreshCw} from 'lucide-react'
import {pageNames,type Report} from '../analyticsSchema'
import {api} from './api'
import './analytics.css'

function Table({title,columns,rows}:{title:string;columns:string[];rows:ReactNode[][]}){
 return <section>
  <h2>{title}</h2>
  {rows.length?<div className="yc-report-scroll" role="region" aria-label={title} tabIndex={0}>
   <table><thead><tr>{columns.map(label=><th scope="col" key={label}>{label}</th>)}</tr></thead>
    <tbody>{rows.map((cells,i)=><tr key={i}>{cells.map((value,j)=><td key={j}>{value}</td>)}</tr>)}</tbody>
   </table>
  </div>:<p>所选时段暂无记录。</p>}
 </section>
}

function ReportView({report}:{report:Report}){
 const {daily,pages,terms}=report
 const metrics={visitors:'每日访客合计',views:'页面浏览',details:'案例浏览',searches:'搜索次数',empty:'无结果搜索',clicks:'咨询点击',qr:'微信二维码展示'}
 const directions=pages.filter(p=>['software','embedded','mechanical','management'].includes(p.page))
 const label=(row:Report['pages'][number])=>row.page==='detail'?('案例 · '+(row.title||'已移除 '+row.project)):pageNames[row.page]
 return <>
  <div className="yc-report-stats">
   {(Object.keys(metrics) as (keyof typeof metrics)[]).map(key=><div key={key}><small>{metrics[key]}</small>
    <strong>{daily.reduce((sum,item)=>sum+item[key],0).toLocaleString('zh-CN')}</strong></div>)}
  </div>
  <p>按北京时间统计。同一浏览器当日去重，跨日累加；禁用存储时仅在当前页面内去重。仅统计已上报的访问。</p>
  <Table title="每日趋势" columns={['日期','访客','浏览','案例浏览','搜索','无结果','咨询点击','二维码展示']}
   rows={daily.map(d=>[d.day,d.visitors,d.views,d.details,d.searches,d.empty,d.clicks,d.qr])}/>
  <div className="yc-report-pair">
   <Table title="方向页浏览排行" columns={['专业方向','浏览','咨询点击']} rows={directions.map(p=>[label(p),p.views,p.clicks])}/>
   <Table title="案例浏览排行" columns={['案例名称','浏览','咨询点击']} rows={pages.filter(p=>p.page==='detail').map(p=>[p.title||'已移除 '+p.project,p.views,p.clicks])}/>
  </div>
  <Table title="搜索词与无结果搜索" columns={['关键词','搜索','无结果']} rows={terms.map(t=>[t.topic,t.searches,t.empty])}/>
  <p>仅统计预设技术词，其他输入统一归为“其他”，不保存原始搜索内容。</p>
  <Table title="各页面咨询入口点击" columns={['页面','浏览','访客人日','咨询点击','点击人日','入口点击率','二维码展示']}
   rows={pages.map(p=>[label(p),p.views,p.visitors,p.clicks,p.converted,p.visitors?(100*p.converted/p.visitors).toFixed(1)+'%':'—',p.qr])}/>
  <p>入口点击率 = 当天浏览并点击该页咨询入口的访客人日 ÷ 该页访客人日。重复点击只增加点击数。复制微信号仅在本机完成，不上报。点击和展示均不代表实际添加好友、咨询或成交。微信二维码加载成功且至少一半进入可视区，每次浏览最多计一次，不代表扫码。</p>
 </>
}

export function Analytics(){
 const [days,setDays]=useState(7),[refresh,reload]=useState(0)
 const [report,setReport]=useState<Report>(),[failed,setFailed]=useState(false)
 useEffect(()=>{
  let active=true
  setFailed(false)
  setReport(undefined)
  const timer=setTimeout(()=>{active=false;setFailed(true)},12000)
  api<Report>('admin/analytics?days='+days).then(result=>{
   if(active)setReport(result)
  }).catch(()=>{if(active)setFailed(true)}).finally(()=>clearTimeout(timer))
  return ()=>{active=false;clearTimeout(timer)}
 },[days,refresh])
 return <div className="yc-report">
  <div className="yc-report-tools">
   {[1,7,30].map(n=><button key={n} aria-pressed={n===days} onClick={()=>setDays(n)}>{n===1?'今天':'近 '+n+' 天'}</button>)}
   <button onClick={()=>reload(refresh+1)}><RefreshCw/>刷新</button>
  </div>
  {failed?<p role="alert">统计暂时无法加载，请点击刷新重试。</p>:report?<ReportView report={report}/>:<p role="status">正在加载统计…</p>}
 </div>
}