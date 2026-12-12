import {ZoneId} from './business';
import {MechanicalDesignAnatomy} from './MechanicalDesignAnatomy';
import './design-anatomy.css';

const anatomy:Record<ZoneId,{src:string;title:string;intro:string;alt:string;notes:[string,string][]}>={
 embedded:{src:new URL('./assets/directions/embedded-system.svg',import.meta.url).href,title:'从一块主控，看到一套系统。',intro:'以环境监测与控制为例：传感器负责感知，程序负责判断，显示、通信和执行模块让信息与动作真正发生。',alt:'嵌入式系统拆解图：传感器输入中央主控，主控连接显示、通信和执行模块；箭头区分数据、指令与双向通信。',notes:[['输入模块','温湿度、气体或光照传感器，将需要检测的状态交给主控。'],['主控模块','STM32、ESP32等按程序处理数据、判断条件并协调其他模块。'],['显示与通信','屏幕呈现本地状态，通信模块与远端交换数据和指令。'],['执行模块','电机、继电器或蜂鸣器把控制指令变成动作与报警。']]},
 software:{src:new URL('./assets/directions/software-architecture.svg',import.meta.url).href,title:'一次操作，背后有哪些协作？',intro:'以信息服务系统为例：不同角色看到不同页面，但每次操作都需要由业务规则、权限与数据共同支撑。',alt:'软件架构图：管理员、普通用户、工作人员访问不同前端页面，经后端权限、业务和数据服务读写数据库；虚线表示可选外部接口、AI接口和文件存储。',notes:[['角色与页面','管理员、用户和工作人员各有操作入口，界面与角色权限对应。'],['后端服务','检查身份和业务条件，处理提交、审核等流程，再将结果返回页面。'],['数据库','保存用户、业务信息与状态，支持后续查询和更新。'],['可选扩展','按题目需要连接外部接口、AI或文件存储，并非每个系统都要具备。']]},
 mechanical:{src:new URL('./assets/directions/mechanical-control.svg',import.meta.url).href,title:'看清设备如何感知、判断与动作。',intro:'以输送装置为例，把控制柜里的程序和设备上的动作联系起来，理解检测、控制、驱动与执行之间的关系。',alt:'设备控制图：接近开关等检测设备状态后输入PLC，PLC发出指令至变频器或继电器，再带动电机与输送机构；人机界面交换指令和状态，设备检测形成反馈。',notes:[['检测部分','接近开关、温度或液位传感器，反馈设备位置和运行状态。'],['控制部分','PLC或控制器依据程序、顺序与互锁条件，决定何时执行动作。'],['驱动与执行','变频器或继电器连接控制信号与负载，电机、阀门等完成动作。'],['人机交互','按钮或触摸屏用于启停、设置参数和查看状态。']]},
 management:{src:new URL('./assets/directions/research-framework.svg',import.meta.url).href,title:'让资料、方法与成果形成一条依据链。',intro:'经管分析、艺术创作与体育实践的成果形式不同，但都需要从具体问题出发，说明资料如何支持方法，方法如何形成成果。',alt:'研究与设计框架：研究对象和需求确定问题；文献报表、用户调研、观察记录汇集到方法选择；分为经管分析、艺术创作、体育实践，最终形成论文、图表、作品或方案，并检查是否回应问题。',notes:[['问题与对象','明确研究谁、服务谁，以及需要回答或解决的具体问题。'],['资料与方法','将文献、数据、调研或观察资料，与选用的研究、设计方法对应。'],['分析与创作','经管侧重分析解释，艺术侧重创作推导，体育侧重方案与实践评价。'],['成果与回应','以论文、图表、作品或方案表达结果，并对照最初的问题检查依据。']]}
};

export function DesignAnatomy({zone}:{zone:ZoneId}){
 if(zone==='mechanical')return <MechanicalDesignAnatomy/>;
 const content=anatomy[zone];
 const legend={embedded:'实线：信息与指令 / 虚线：供电关联',software:'实线：主要交互 / 虚线：可选扩展',mechanical:'实线：控制与驱动 / 虚线：设备状态反馈',management:'实线：形成路径 / 虚线：回看研究问题'}[zone];
 return <section className="guide-structure anatomy-section" aria-labelledby={'anatomy-title-'+zone}>
  <div className="p-wrap">
   <div className="guide-heading"><div><small>03 / DESIGN ANATOMY</small><h2 id={'anatomy-title-'+zone}>把一个设计，拆开来看。</h2></div><span className="anatomy-index">{String(['embedded','software','mechanical','management'].indexOf(zone)+1).padStart(2,'0')} / FOUR FIELDS</span></div>
   <div className="anatomy-intro"><h3>{content.title}</h3><p>{content.intro}</p></div>
   <figure className="anatomy-figure"><span className="anatomy-mobile-hint">左右滑动，查看完整结构图 →</span><div className="anatomy-image-scroll" tabIndex={0} role="region" aria-label="典型设计拆解图，可左右滚动查看"><img src={content.src} alt={content.alt} width="1120" height={zone==='embedded'||zone==='software'?640:680} loading="lazy"/></div><figcaption><span>典型设计拆解 · 模块按题目选配</span><span>{legend}</span></figcaption></figure>
   <div className="anatomy-notes">{content.notes.map(([title,text],i)=><article key={title}><span>0{i+1}</span><div><h3>{title}</h3><p>{text}</p></div></article>)}</div>
   <p className="anatomy-disclaimer">图示用于理解典型设计的组成与关系，不是具体项目的接线图、施工图或交付成果。</p>
  </div>
 </section>;
}
