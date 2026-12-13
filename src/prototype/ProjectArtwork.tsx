import {CardImage} from './CardImage'
import {TrendingUp, CalendarCheck, Cpu} from 'lucide-react'
import {Case,mediaSource} from './model'
import {Cover} from './Public'
import './case-demo.css'
import './project-library.css'

export function Artwork({c,fullSize=false}:{c:Case;fullSize?:boolean}){
 const uploaded=mediaSource(c.cover)
 if(uploaded&&c.cover?.kind==='image'&&!uploaded.startsWith('/demo/'))return <div className="kr-art">{fullSize ? <img src={uploaded} alt={c.cover.name || c.title}/> :
  <CardImage src={uploaded} alt="" fallback={<Cover c={{...c,cover:undefined}}/>}/>}</div>
 const charts:Record<string,number[]>={jobs:[34,57,42,74,55,85,96],finance:[68,45,73,54,83,75,95]}
 const bars=charts[c.id]
 const graphics:Record<string,React.ReactNode>={
  campus:<div className="demo-photo"/>,
  image:<div className="kr-scan"><div className="demo-photo" style={{backgroundPosition:'0 100%'}}/></div>,
  mini:<div className="kr-phone"><CalendarCheck/><b>校园预约</b><i/><i/><i/></div>,
  machine:<img src="/media/mechanical-tear/drive-assembly.webp" alt=""/>,
  'demo-stm32':<div className="kr-chip"><Cpu/><b>STM32</b></div>,
  'demo-design':<div className="kr-design"><b>Aa</b><i/><i/><i/></div>,
  'demo-sports':<div className="kr-rings"/>,
  'demo-matlab':<svg viewBox="0 0 300 120" width="80%" fill="none" stroke="currentColor"><path d="M0 50H300" strokeDasharray="4 4"/><path d="M0 110C26 110 26 4 65 5S106 77 137 72S165 35 196 40S220 58 251 53L300 50" strokeWidth="4"/></svg>
 }
 return <div className="kr-art" data-project={c.id} aria-hidden="true">
  {bars?<div className="kr-chart"><TrendingUp/>{bars.map((h,i)=><i key={i} style={{height:h+'%'}}/>)}</div>:graphics[c.id]||<Cover c={uploaded?c:{...c,cover:undefined}}/>}
 </div>
}
