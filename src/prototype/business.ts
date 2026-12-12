export type ZoneId='embedded'|'software'|'mechanical'|'management';
export type BusinessZone={id:ZoneId;name:string;slogan:string;intro:string;keywords:string[];code:string;visual:string};
export const businessZones:BusinessZone[]=[
 {id:'embedded',name:'嵌入式 / 电子信息方向',slogan:'从智能硬件到自动化控制，探索电子技术的实际应用。',intro:'涵盖单片机、嵌入式系统、MATLAB 仿真、PCB 电路设计及自动化控制等方向，涉及硬件选型、功能设计、程序开发与系统调试。',keywords:['STM32','单片机','PCB设计','传感器','MATLAB仿真'],code:'EMBEDDED & ELECTRONICS',visual:'circuit'},
 {id:'software',name:'软件开发方向',slogan:'从功能设计到系统实现，让软件创意真正落地。',intro:'涵盖 Web 系统、管理平台、微信小程序、人工智能应用、数据分析及桌面软件等方向，涉及需求分析、功能设计、前后端开发、数据库设计与系统测试，满足不同类型的软件项目需求。',keywords:['Java','Python','Spring Boot','Qt','MySQL','算法'],code:'SOFTWARE DEVELOPMENT',visual:'system'},
 {id:'mechanical',name:'机械机电方向',slogan:'融合机械设计与自动化技术，解决实际工程问题。',intro:'涵盖机械结构设计、机电一体化、PLC 控制、自动化生产、三维建模及工程仿真等方向，涉及结构设计、控制方案、运动仿真与系统协同，适合机械设计及自动化相关项目。',keywords:['CAD','SolidWorks','UG/NX','PLC','机械设计','工程仿真'],code:'MECHANICAL & MECHATRONICS',visual:'model'},
 {id:'management',name:'经管艺术体育方向',slogan:'立足专业特点，将理论分析、创意设计与实践应用相结合。',intro:'涵盖经济管理、市场营销、财务分析、人力资源、视觉传达设计、环境设计及体育相关专业，涉及数据分析、经营管理、设计创作、方案策划与体育实践等不同类型的项目。',keywords:['工商管理','会计学','财务管理','市场营销','视觉传达设计','环境设计','体育教育','运动训练'],code:'BUSINESS, ARTS & SPORTS',visual:'report'}
];
export const zonePath=(id:ZoneId)=>'/directions/'+id;
export const isZone=(id?:string):id is ZoneId=>businessZones.some(z=>z.id===id);
export const zoneName=(id?:string,zones:BusinessZone[]=businessZones)=>zones.find(z=>z.id===id)?.name||'待分类';
