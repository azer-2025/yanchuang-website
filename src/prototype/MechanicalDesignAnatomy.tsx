import './mechanical-anatomy.css';

const drawings=[
 {title:'PLC 自动化控制',src:new URL('./assets/directions/mechanical-plc.svg',import.meta.url).href,description:'以 PLC 为核心，结合检测、驱动和执行部分，实现设备或流程的自动控制。',alt:'PLC自动化控制：检测输入连接PLC控制器，控制器连接驱动部分、执行机构，并与人机界面交换参数和状态。'},
 {title:'电气控制系统',src:new URL('./assets/directions/mechanical-electrical.svg',import.meta.url).href,description:'围绕输入信号、控制单元、驱动保护和负载执行，构成完整的控制链路。',alt:'电气控制：输入信号经控制单元进入驱动与保护，再连接负载执行，运行状态反馈至控制单元。'},
 {title:'机械结构设计',src:new URL('./assets/directions/mechanical-assembly.svg',import.meta.url).href,description:'从主体结构、传动方式到工作机构，重点关注装置本体的组成与配合关系。',alt:'机械装配示意：主体框架支撑传动与工作机构，辅助导向定位，连接件将各部分固定。'},
 {title:'机电一体化设计',src:new URL('./assets/directions/mechanical-integration.svg',import.meta.url).href,description:'将机械结构、控制逻辑、驱动执行和反馈信息整合为一个完整系统。',alt:'机电一体化：机械本体结合检测、控制、驱动及执行机构，运行反馈回到控制部分，形成闭环。'}
];

export function MechanicalDesignAnatomy(){
 return <section className="guide-structure anatomy-section mechanical-anatomy" aria-labelledby="anatomy-title-mechanical"><div className="p-wrap">
  <div className="guide-heading"><div><small>03 / DESIGN ANATOMY</small><h2 id="anatomy-title-mechanical">把一个设计，拆开来看。</h2></div><span className="anatomy-index">FOUR WAYS / 机械与机电</span></div>
  <p className="mechanical-anatomy-intro">机械 / 机电类设计有不同的侧重点：有的围绕控制流程，有的重在装置结构，也有的需要将两者结合。下面从四种常见方向，看看控制、结构、驱动、执行与反馈如何组成一个设计。</p>
  <div className="mechanical-anatomy-grid">{drawings.map((drawing,i)=><figure key={drawing.title}>
   <div className="mechanical-anatomy-image"><img src={drawing.src} alt={drawing.alt} width="600" height="380" loading="lazy"/></div>
   <figcaption><span>0{i+1}</span><div><h3>{drawing.title}</h3><p>{drawing.description}</p></div></figcaption>
  </figure>)}</div>
  <div className="mechanical-anatomy-summary"><small>READ THE WHOLE / 理解整体</small><p>不同方向的重点不同，但都需要先明确设计对象、组织各部分结构，再根据题目建立控制或运动关系。涉及自动化时，还要通过驱动、执行与反馈完成具体功能。</p><span>图示为典型组成说明，具体模块按题目选用，不作为接线、加工或施工依据。</span></div>
 </div></section>;
}
