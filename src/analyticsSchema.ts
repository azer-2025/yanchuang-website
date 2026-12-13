// Public events contain only these page and topic codes, never URLs or free-form queries.
export const pageNames={
 home:'首页',archive:'案例展示',library:'项目库',detail:'案例详情',other:'其他专业',
 software:'软件开发',embedded:'嵌入式 / 电子信息',mechanical:'机械机电',management:'经管艺术体育'
} as const
export type PageCode=keyof typeof pageNames
export const topics=['Java','Python','Spring Boot','Vue','React','MySQL','STM32','MATLAB','PCB','PLC','CAD','Qt','Web','AI','单片机','传感器','人工智能','管理系统','小程序','数据分析','机械设计','会计','市场营销','其他'] as const
export type Topic=typeof topics[number]
export type Metrics={views:number;details:number;clicks:number;qr:number;searches:number;empty:number}
export type Report={
 daily:(Metrics&{day:string;visitors:number})[]
 pages:{page:PageCode;project:string;title:string|null;views:number;clicks:number;qr:number;visitors:number;converted:number}[]
 terms:{topic:Topic;searches:number;empty:number}[]
}