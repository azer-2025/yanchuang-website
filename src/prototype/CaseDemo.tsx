import {useEffect, useId, useRef, useState, type ReactNode} from 'react';
import {
  Box, CalendarCheck, ChartNoAxesCombined, Check, ChevronLeft,
  ChevronRight, CircleCheck, Clock3, Heart, Move3d, MapPin, Pause, Play, Recycle,
  RotateCcw, ScanLine, ShoppingBag, TrendingUp, type LucideIcon,
} from 'lucide-react';
import type {mountGears} from './case-gears';
import './case-demo.css';

function Stage({icon: Icon, name, children, tools}: {
  icon: LucideIcon; name: string; children: ReactNode; tools?: ReactNode;
}) {
  return <div className="demo-stage">
    <div className="demo-brand"><span><Icon /></span>{name}</div>
    <div className="demo-note">模拟演示</div>
    {children}
    {tools && <div className="demo-tools">{tools}</div>}
  </div>;
}

function Photo({number}: {number: number}) {
  return <span aria-hidden="true" className="demo-photo"
    style={{backgroundPosition: (number%3)*50+'% '+(number<3?0:100)+'%'}} />;
}

function Samples({names, index, offset, onChange}: {
  names: string[]; index: number; offset: number; onChange: (value:number)=>void;
}) {
  return <div className="sample-tray" role="group" aria-label={offset ? '识别样品' : '选择商品'}>
    {names.map((name,i)=><button key={name} type="button" aria-label={name} title={name}
      aria-pressed={index===i} onClick={()=>onChange(i)}><Photo number={i+offset}/></button>)}
  </div>;
}

const products = [
  {name:'无线降噪耳机', spec:'冰川蓝 · 头戴式', quality:'九五新', price:680, place:'东区图书馆', time:'今天 17:30', note:'附收纳包和充电线，支持现场试听。'},
  {name:'复古微单相机', spec:'银黑色 · 35 mm 定焦', quality:'九成新', price:1650, place:'南门咖啡厅', time:'明天 14:00', note:'镜片无划痕，带两块电池和一张存储卡。'},
  {name:'便携游戏掌机', spec:'柠檬黄 · 64 GB', quality:'九成新', price:420, place:'北区体育馆', time:'今天 18:30', note:'按键灵敏，屏幕已贴膜，可当面试机。'},
];

function Market() {
  const [index,setIndex] = useState(0);
  const [liked,setLiked] = useState<Record<number,boolean>>({});
  const [booked,setBooked] = useState<Record<number,boolean>>({});
  const item = products[index];
  const toggle = (values:Record<number,boolean>) => ({...values,[index]:!values[index]});
  return <>
    <Stage name="校园集市" icon={ShoppingBag} tools={<Samples names={products.map(p=>p.name)} index={index} offset={0} onChange={setIndex}/>}>
      <div className="market-orbits" aria-hidden="true"><i/><i/><i/></div>
      <div className="demo-object" key={index}><Photo number={index}/></div>
      <button type="button" aria-label="上一件商品" className="market-prev" onClick={()=>setIndex((index+2)%3)}><ChevronLeft/></button>
      <button type="button" aria-label="下一件商品" className="market-next" onClick={()=>setIndex((index+1)%3)}><ChevronRight/></button>
    </Stage>
    <div className="demo-panel">
      <div className="demo-content" key={index}>
        <div className="demo-kicker"><b>{item.quality}</b>{item.spec}</div>
        <h3>{item.name}</h3>
        <div className="demo-price"><small>¥</small>{item.price.toLocaleString('en-US')}</div>
        <p>{item.note}</p>
        <div className="demo-divider"/>
        <div className="market-info"><MapPin/>校内面交<strong>{item.place}</strong></div>
        <div className="market-info"><Clock3/>可约时间<strong>{item.time}</strong></div>
      </div>
      <div className="market-actions">
        <button type="button" className="demo-primary" aria-pressed={!!booked[index]} onClick={()=>setBooked(toggle(booked))}>
          {booked[index]? <><CircleCheck/>已模拟预约 · 点击取消</>:<><CalendarCheck/>模拟预约面交</>}
        </button>
        <button type="button" aria-pressed={!!liked[index]} aria-label={liked[index]?'取消收藏':'收藏商品'} onClick={()=>setLiked(toggle(liked))}><Heart/></button>
      </div>
    </div>
  </>;
}

function Assembly({active}:{active:boolean}) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const rig = useRef<ReturnType<typeof mountGears> | null>(null);
  const [rpm, setRpm] = useState(60);
  const [split,setSplit] = useState(false);
  const [playing,setPlaying] = useState(()=>!matchMedia('(prefers-reduced-motion: reduce)').matches);
  const [ready,setReady] = useState(false);
  const [fallback,setFallback] = useState(false);
  const [visible,setVisible] = useState(false);
  useEffect(()=>{
    const observer = new IntersectionObserver(([entry])=>setVisible(entry.isIntersecting));
    observer.observe(canvas.current!);
    return ()=>observer.disconnect();
  },[]);
  useEffect(()=>{
    if(!active || !visible || ready || fallback) return;
    let cancelled=false;
    import('./case-gears').then(({mountGears})=>{
      if(cancelled || !canvas.current) return;
      rig.current=mountGears(canvas.current);
      setReady(true);
    }).catch(()=>{if(!cancelled) setFallback(true);});
    return ()=>{cancelled=true;};
  },[active,visible,ready,fallback]);
  useEffect(()=>()=>rig.current?.dispose(),[]);
  useEffect(()=>rig.current?.update(active && visible && playing,rpm,split),[active,visible,ready,playing,rpm,split]);
  return <>
    <div className="drive-scene">
      <canvas ref={canvas} className="gear-model" aria-label="行星减速器，拖动旋转视角" />
      {!ready && <img loading="lazy" decoding="async" className="gear-poster" src="/media/mechanical-tear/drive-assembly.webp" alt="机械传动组件" />}
      {ready && <div className="drive-view">
        <Move3d/>拖动旋转
        <button type="button" aria-label="复位视角" title="复位视角" onClick={()=>rig.current?.reset()}><RotateCcw/></button>
      </div>}
    </div>
    <div className="drive-console">
      <div className="drive-label"><Box/>机械装配模拟</div>
      <h3>行星减速器</h3>
      <p>{fallback?'调节输入转速，计算输出轴的理论转速。':split?'沿轴向分离壳体、齿圈、行星轮组和行星架，查看各层结构。':'中心轮每转四圈，三个行星轮就带动输出轴转一圈。'}</p>
      {!fallback && <div className="drive-switch" role="group" aria-label="模型视图">
        <button type="button" aria-pressed={!split} onClick={()=>setSplit(false)}>装配</button>
        <button type="button" aria-pressed={split} onClick={()=>setSplit(true)}>分解</button>
      </div>}
      <div className="drive-control">
        <div>输入转速<strong>{rpm} <small>rpm</small></strong></div>
        <span>4 ∶ 1</span>
        <div>输出转速<strong>{rpm/4} <small>rpm</small></strong></div>
        <div className="drive-slider">
          {!fallback && <button type="button" aria-label={playing?'暂停传动':'播放传动'} onClick={()=>setPlaying(!playing)}>{playing?<Pause/>:<Play/>}</button>}
          <input aria-label="输入转速" type="range" min="4" max="120" step="4" value={rpm}
            style={{background:'linear-gradient(to right,var(--accent) '+(rpm-4)/116*100+'%,var(--line) 0)'}}
            onChange={e=>setRpm(+e.target.value)}/>
        </div>
      </div>
    </div>
  </>;
}

const cities = [
  {name:'武汉', values:[2180,2390,3160,2970,3420,3660,3280,3670,4490,4280,4610,4860], jobs:[43,28,17,12]},
  {name:'上海', values:[5120,4830,5940,6880,6250,7240,6870,7160,8560,8920,8210,8780], jobs:[35,32,21,12]},
  {name:'深圳', values:[4320,4550,5380,5210,6310,6070,6430,7820,7410,7200,8140,8390], jobs:[48,22,14,16]},
];
const roles = ['软件开发','数据分析','产品设计','其他岗位'];
function Jobs() {
  const [city,setCity] = useState(0);
  const [month,setMonth] = useState(11);
  const id = useId();
  const {values, jobs} = cities[city];
  const low = Math.min(...values)*.84, high = Math.max(...values)*1.08;
  const points = values.map((v,i)=>[i*60,234-214*(v-low)/(high-low)]);
  const path = points.reduce((line,[x,y],i)=> i ? line+' C'+(x-30)+' '+points[i-1][1]+' '+(x-30)+' '+y+' '+x+' '+y : 'M0 '+y,'');
  const rate = month ? (values[month]/values[month-1]-1)*100 : 0;
  return <>
    <Stage name="就业观察" icon={ChartNoAxesCombined}>
      <div className="jobs-chart">
        <span>{cities[city].name} · {month+1} 月新增岗位</span>
        <div><strong>{values[month].toLocaleString('en-US')}</strong>
          {month>0 && <b data-down={rate<0}><TrendingUp/>环比 {rate>0?'+':''}{rate.toFixed(1)}%</b>}</div>
        <div className="jobs-plot" onPointerMove={e=>{
          const box=e.currentTarget.getBoundingClientRect();
          setMonth(Math.max(0,Math.min(11,Math.round(11*(e.clientX-box.left)/box.width))));
        }}>
          <svg viewBox="0 0 660 240" preserveAspectRatio="none" aria-hidden="true">
            <defs><linearGradient id={id} x2="0" y2="1"><stop stopColor="#3775ff" stopOpacity=".42"/><stop offset="1" stopColor="#76ceff" stopOpacity=".035"/></linearGradient></defs>
            {[30,95,160,225].map(y=><path key={y} d={'M0 '+y+'H660'} stroke="#2255ad20" strokeDasharray="5 6"/>)}
            <path d={path+' V240 H0Z'} fill={'url(#'+id+')'}/>
            <path d={path} fill="none" stroke="#2164fa" strokeWidth="4" vectorEffect="non-scaling-stroke"/>
          </svg>
          {points.map(([x,y],i)=><button type="button" aria-pressed={month===i} key={x} aria-label={(i+1)+'月，'+values[i]+'个岗位'}
            style={{left:x/6.6+'%',top:y/2.4+'%'}} onClick={()=>setMonth(i)} onFocus={()=>setMonth(i)}/>)}
        </div>
        <div className="jobs-axis">{[1,3,5,7,9,11,12].map(m=><span key={m} style={{left:(m-1)*100/11+'%'}}>{m}月</span>)}</div>
      </div>
    </Stage>
    <div className="demo-panel">
      <div className="jobs-cities">{cities.map((c,i)=><button type="button" key={c.name} aria-pressed={i===city} onClick={()=>setCity(i)}>{c.name}</button>)}</div>
      <div className="demo-content">
        <h3>年度岗位分布</h3>
        <p>{cities[city].name}全年新增 {values.reduce((a,b)=>a+b).toLocaleString('en-US')} 个岗位</p>
        <div className="jobs-list">{jobs.map((v,i)=><div key={roles[i]}>{roles[i]}<strong>{v}%</strong><i><span style={{width:v+'%'}}/></i></div>)}</div>
      </div>
    </div>
  </>;
}

const samples = [
  {name:'塑料瓶',category:'可回收物', score:98.6, tip:'倒空残液，简单冲洗后压扁，放入可回收物收集桶。'},
  {name:'苹果核',category:'厨余垃圾', score:97.2, tip:'去掉果贴和包装袋，沥干水分后投入厨余垃圾收集桶。'},
  {name:'废充电电池',category:'有害垃圾', score:96.8, tip:'保持电池外壳完整，交到废旧充电电池专用回收点。'},
];

function Vision() {
  const [index,setIndex] = useState(0);
  const [run,setRun] = useState(0);
  const [busy,setBusy] = useState(false);
  const sample=samples[index];
  useEffect(()=>{
    if(!busy) return;
    const timer=setTimeout(()=>setBusy(false),850);
    return ()=>clearTimeout(timer);
  },[busy,run]);
  function scan(i:number) { setIndex(i); setRun(n=>n+1); setBusy(true); }
  return <>
    <Stage name="智能分类" icon={ScanLine} tools={<Samples index={index} names={samples.map(s=>s.name)} offset={3} onChange={scan}/>}>
      <div className="vision-frame" key={run}>
        <Photo number={index+3}/><i/><i/><i/><i/>
        {busy?<div className="vision-beam"/>:<span><Check/>{sample.name}</span>}
      </div>
    </Stage>
    <div className="demo-panel">
      <div className="demo-content" aria-live="polite">
        <div className="demo-kicker"><b><Recycle/>{busy?'识别中':'识别结果'}</b>{sample.name}</div>
        <h3>{busy?'正在识别…':sample.category}</h3>
        <div className="vision-score">分类置信度<strong>{busy?'—':sample.score+'%'}</strong></div>
        <div className="vision-meter"><i style={{width:(busy?0:sample.score)+'%'}}/></div>
        <p>{busy?'正在对比样品特征…':sample.tip}</p>
      </div>
      <button type="button" className="demo-primary" disabled={busy} onClick={()=>scan(index)}><RotateCcw/>重新识别</button>
    </div>
  </>;
}

export function CaseDemo({variant, active}:{variant:number;active:boolean}) {
  return <div className="mf-deployment-window case-demo" data-demo={variant}>
    {variant===0 && <Market/>}
    {variant===1 && <Assembly active={active}/>}
    {variant===2 && <Jobs/>}
    {variant===3 && <Vision/>}
  </div>;
}
