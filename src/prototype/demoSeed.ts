// Development fixtures for server initialization and regression tests only.
// Never import this module from the browser, including the legacy import form.
import {normalizeBusiness,uid,type Database,type Block,type Case,type Category,type Media} from './model';
import type {ZoneId} from './business';

const block=(type:Block['type'],text:string):Block=>({id:uid(),type,text});
const seedCaseBase=(id:string,title:string,category:string,major:string,stack:string,summary:string,visual:string,featured=true):Case=>({id,title,category,major,stack,summary,visual,featured,tags:stack,features:'需求与流程梳理\n核心功能实现\n项目运行与演示',status:'published',updated:'2026-10-19',blocks:[
  block('heading','项目背景'),
  block('text',summary+' 本示例用于理解项目结构与技术方向，具体实施内容需要结合院校要求与个人进度评估。'),
  block('heading','功能与实现思路'),
  block('list',id==='campus'?'用户与角色权限\n商品发布、分类与浏览\n订单状态与评论记录\n管理工作台':'数据与业务需求分析\n核心模块拆分与验证\n阶段成果整理与演示'),
  block('heading','成果说明'),
  block('text','当前为虚构演示案例，封面为本地图形示意。可在后台添加真实的图片、视频与项目介绍模块。')
]});
const seedCase=(...args:Parameters<typeof seedCaseBase>):Case=>{
  const c=seedCaseBase(...args);
  if(c.id==='campus'){
    const media:Media={id:'demo-screen',name:'项目工作台示意.svg',kind:'image',src:'/demo/project-screen.svg'};
    c.cover=media;
    c.blocks.push({id:uid(),type:'image',text:'本地演示素材 · 非真实学生项目',media},
      {id:uid(),type:'heading',text:'项目演示视频'},
      {id:uid(),type:'video',text:'6 秒本地示意视频，无真实业务数据；可在后台选择自己的视频替换。',media:{id:'demo-video',name:'本地示意视频.webm',kind:'video',src:'/demo/project-demo.webm'}});
  }
  return c;
};

function seedBase():Database {
  return {version:1,categories:[
    {id:'system',name:'系统与网站开发',zone:'computer'},
    {id:'data',name:'数据分析与可视化',zone:'computer'},
    {id:'ai',name:'人工智能与算法',zone:'computer'},
    {id:'miniapp',name:'微信小程序',zone:'computer'},
    {id:'engineering',name:'机械与电气',zone:'other'},
    {id:'business',name:'工程与经管',zone:'other'}
  ],cases:[
    seedCase('campus','校园二手交易系统','system','软件工程','Spring Boot, Vue, MySQL','围绕校园闲置物品流转，连接信息发布、商品浏览、订单处理与管理审核。','system'),
    seedCase('jobs','就业数据分析平台','data','数据科学','Python, Pandas, ECharts','从岗位数据清洗到指标分析，用可视化表达行业、城市与技能趋势。','chart'),
    seedCase('image','垃圾分类图像识别','ai','人工智能','Python, PyTorch','理解图像预处理、模型训练和分类结果验证之间的完整过程。','ai'),
    seedCase('mini','校园服务微信小程序','miniapp','软件工程','微信小程序, Node.js','围绕预约、活动与消息通知，构建轻量的移动校园服务场景。','miniapp',false),
    seedCase('machine','机械结构与三维建模','engineering','机械设计制造及自动化','三维建模, 结构设计','连接结构计算、零件装配与工程图表达，梳理完整的设计过程。','model'),
    seedCase('finance','企业财务分析研究','business','财务管理','财务分析, 数据整理','从明确的研究问题出发，建立财务数据、分析指标与结论的联系。','report',false)
  ],home:{title:'毕业设计全流程\n辅导与技术支持',subtitle:'从当前进度出发，找到更清晰的解决思路。',advantages:'从具体问题出发|围绕题目、技术要求与当前进度进行分析。\n分阶段推进|明确任务优先级，让下一步有清晰方向。\n保持真实沟通|以记录与反馈连接每一个项目阶段。',services:'选题与方向规划|评估专业要求、实现难度与时间安排。\n项目与技术支持|围绕代码、系统、图纸、模型等技术问题提供指导。\n进度与任务梳理|梳理阶段目标、剩余任务与推进顺序。\n修改与完善指导|理解老师反馈，明确修改内容与后续方向。'},
  company:{intro:'武汉研创亦行科技有限公司，专注毕业设计相关咨询、辅导与技术支持。我们从具体课题与当前进度出发，重视问题分析、阶段沟通与项目理解。\n此处为需求验证阶段的公司介绍示例，正式上线前需核实与替换。',timeline:'2021|起步，积累校园服务与线下运营经验。\n2022|开展毕业设计相关咨询与项目辅导。\n2023|逐步拓展专业方向与服务区域。\n2024|积累跨区域、多院校的沟通经验。\n2025—至今|持续完善团队协作、项目跟进与服务流程。',process:'描述当前问题|提供专业、题目、技术栈与当前进度。\n评估方向与范围|结合要求与时间明确可支持的内容。\n分阶段沟通推进|逐项梳理技术问题与阶段任务。\n反馈与完善|记录修改意见，理解项目与成果表达。',contact:'武汉研创亦行科技有限公司\n联系方式与办公信息待补充核实'},
  contact:{wechat:'',note:'添加时请备注：学校 + 专业 + 项目题目 + 当前阶段'}};
}

export function seed():Database {
  const data=normalizeBusiness(seedBase());
  const extraCats:Category[]=[
    {id:'mcu',name:'单片机与传感器',zone:'embedded'},
    {id:'pcb',name:'PCB设计',zone:'embedded'},
    {id:'matlab',name:'MATLAB仿真',zone:'embedded'},
    {id:'desktop',name:'桌面软件',zone:'software'},
    {id:'plc',name:'PLC控制',zone:'mechanical'},
    {id:'modeling',name:'三维建模',zone:'mechanical'},
    {id:'art-design',name:'艺术设计类',zone:'management'},
    {id:'sports',name:'体育类',zone:'management'}
  ];
  data.categories.push(...extraCats);
  const demos:[string,string,string,string,string,string,string,ZoneId][]=[
    ['demo-stm32','STM32 环境监测与告警系统','mcu','电子信息工程','STM32, 传感器, 单片机','围绕温湿度采集、阈值判断与告警逻辑，理解硬件选型、程序开发与系统调试。','circuit','embedded'],
    ['demo-matlab','控制系统 MATLAB 仿真','matlab','自动化','MATLAB, 控制仿真','从系统模型、参数设置到响应曲线，观察控制方案的仿真验证路径。','chart','embedded'],
    ['demo-design','校园视觉识别与导视方案','art-design','视觉传达设计','视觉传达设计, 版式设计','围绕信息层级与校园场景，梳理视觉识别、导视信息与应用方案。','report','management'],
    ['demo-sports','校园体能训练方案研究','sports','体育教育','体育教育, 运动训练','结合训练目标、阶段安排与评估指标，呈现体育实践方案的研究结构。','chart','management']
  ];
  for(const [id,title,category,major,stack,summary,visual,zone] of demos) {
    data.cases.push({...seedCase(id,title,category,major,stack,summary,visual,false),zone});
  }
  return data;
}
