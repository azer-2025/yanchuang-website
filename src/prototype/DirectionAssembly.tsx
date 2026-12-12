import type {CSSProperties,ReactNode} from 'react';
import type {ZoneId} from './business';
type Piece={id:string;x:number;y:number;rotate?:number;shape:ReactNode};
const rect=(x:number,y:number,w:number,h:number)=> <rect x={x} y={y} width={w} height={h} rx="4"/>;
const drawings:Record<ZoneId,{label:string;connections:string;pieces:Piece[]}>= {
 embedded:{label:'电子模块 → 控制系统',connections:'M85 78H125 M195 78H235 M160 112V143 M85 78V45H125 M235 78V45H195',pieces:[
 {id:'board',x:0,y:-18,shape:<>{rect(125,42,70,70)}<rect className="assembly-fill" x="145" y="62" width="30" height="30" rx="2"/><path d="M151 56V62M159 56V62M167 56V62M151 92V98M159 92V98M167 92V98M139 69H145M139 79H145M175 69H181M175 79H181"/></>},
 {id:'input',x:-30,y:22,shape:<>{rect(48,60,37,36)}<circle cx="66" cy="78" r="8"/></>},
 {id:'output',x:28,y:-24,shape:<>{rect(235,60,37,36)}<path d="M244 86V72H251V81H261"/></>},
 {id:'sensor',x:-35,y:8,shape:<>{rect(136,143,48,20)}<circle cx="148" cy="153" r="3"/><path d="M158 153H174"/></>},
 {id:'bus',x:21,y:-14,shape:<path d="M112 28H208M112 24V32M208 24V32"/>}
 ]},
 software:{label:'代码结构 → 软件界面',connections:'M55 53H273 M109 53V153',pieces:[
 {id:'frame',x:3,y:-12,shape:<path d="M61 31H267Q273 31 273 37V147Q273 153 267 153H61Q55 153 55 147V37Q55 31 61 31Z"/>},
 {id:'code',x:-20,y:-20,shape:<><text x="120" y="45">&lt;app /&gt;</text><circle cx="65" cy="42" r="2"/><circle cx="74" cy="42" r="2"/><circle cx="83" cy="42" r="2"/></>},
 {id:'navigation',x:-27,y:-12,shape:<>{rect(65,63,33,12)}<path d="M67 88H94M67 102H87M67 116H94M67 130H84"/></>},
 {id:'metric-a',x:8,y:-38,shape:<>{rect(121,65,61,29)}<text x="129" y="79">data()</text><path d="M131 86H155"/></>},
 {id:'metric-b',x:35,y:28,shape:<>{rect(193,65,65,29)}<text x="201" y="79">{'{view}'}</text><path d="M203 86H239"/></>},
 {id:'content',x:10,y:22,shape:<>{rect(121,106,137,35)}<path d="M132 132L157 119L181 128L205 115L244 119"/><circle cx="181" cy="128" r="2"/></>}
 ]},
 mechanical:{label:'工程构件 → 装配形态',connections:'M72 126H252 M161 22V158',pieces:[
 {id:'base',x:0,y:18,shape:<><path d="M70 132H251L269 148H52Z"/><path d="M52 148V157H269V148"/></>},
 {id:'left',x:-35,y:-14,shape:<path d="M95 132V70Q95 61 104 61H122V132Z"/>},
 {id:'right',x:35,y:8,shape:<path d="M201 132V70Q201 61 210 61H228V132Z"/>},
 {id:'shaft',x:-28,y:-22,shape:<>{rect(78,73,169,14)}<path d="M78 77H66V83H78M247 77H260V83H247"/></>},
 {id:'hub',x:30,y:-37,rotate:32,shape:<><circle cx="161" cy="80" r="31"/><circle cx="161" cy="80" r="13"/><path d="M161 49V61M161 99V111M130 80H142M180 80H192"/></>},
 {id:'dimension',x:8,y:-4,shape:<path d="M95 38H228M95 33V43M228 33V43"/>}
 ]},
 management:{label:'信息构思 → 成果表达',connections:'M89 60H234 M89 123H234',pieces:[
 {id:'page',x:0,y:-10,shape:<path d="M79 20H244V163H79Z"/>},
 {id:'heading',x:-24,y:6,shape:<><path d="M95 37H175M95 46H147"/><rect className="assembly-fill" x="210" y="32" width="18" height="18" rx="2"/></>},
 {id:'bars',x:-37,y:14,shape:<><path d="M95 112V96H106V112M115 112V83H126V112M135 112V72H146V112"/><path d="M91 113H151"/></>},
 {id:'chart',x:28,y:-17,shape:<><circle cx="200" cy="90" r="22"/><path d="M200 68V90H222M200 90L185 106"/></>},
 {id:'caption',x:22,y:20,shape:<><path d="M95 135H228M95 144H216M95 153H178"/></>}
 ]}
};
export function DirectionAssembly({zone}:{zone:ZoneId}){const d=drawings[zone];return <div className="direction-assembly" aria-hidden="true"><svg viewBox="0 0 320 180" fill="none"><path className="assembly-connect" d={d.connections}/>{d.pieces.map(p=><g className="assembly-piece" key={p.id} style={{'--piece-x':p.x+'px','--piece-y':p.y+'px','--piece-r':(p.rotate??0)+'deg'} as CSSProperties}>{p.shape}</g>)}</svg><span>{d.label}</span></div>}
