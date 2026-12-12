export const categories=['全部','计算机与软件','电子信息','机械与电气','土木与工程','经管财会','其他'];
export const cases=[
 {id:'campus',title:'基于 Spring Boot 的校园管理系统',category:'计算机与软件',tags:['Spring Boot','Vue','MySQL'],kind:'系统开发',desc:'从业务流程到功能实现，梳理校园事务管理的完整开发思路。',visual:'system',difficulty:'多角色权限、业务流程与数据结构之间的关系需要先梳理清楚。',solution:'拆分学生、教师与管理员使用场景，先建立数据模型，再分阶段验证核心流程。',outcome:'系统界面、业务流程图、数据库设计与阶段演示材料。'},
 {id:'python',title:'基于 Python 的数据分析项目',category:'计算机与软件',tags:['Python','Pandas','可视化'],kind:'数据分析',desc:'把原始数据转化为可理解的分析结果与可视化表达。',visual:'chart',difficulty:'数据口径不统一，分析目标与图表表达容易脱节。',solution:'先明确研究问题，再完成数据清洗、指标分析与图表验证。',outcome:'数据处理脚本、分析图表与方法说明。'},
 {id:'machine',title:'机械结构设计与三维建模',category:'机械与电气',tags:['SolidWorks','结构设计','三维建模'],kind:'工程设计',desc:'围绕结构与装配关系，呈现从设计计算到三维模型的过程。',visual:'model',difficulty:'结构尺寸、受力条件与装配约束需要相互校验。',solution:'从使用场景与设计参数出发，分步建立零件、装配与工程图。',outcome:'三维装配模型、工程图与设计计算说明。'},
 {id:'electric',title:'电气控制系统设计',category:'电子信息',tags:['PLC','控制逻辑','仿真'],kind:'控制设计',desc:'通过模块化控制逻辑，理解系统运行与仿真验证的路径。',visual:'circuit',difficulty:'输入输出映射与控制状态切换不够清晰。',solution:'建立 I/O 表与状态流程，逐模块验证控制逻辑。',outcome:'控制流程、接线示意与仿真记录。'},
 {id:'civil',title:'土木工程结构分析',category:'土木与工程',tags:['结构计算','CAD','建模'],kind:'工程分析',desc:'以清晰的计算依据连接结构方案、模型与图纸表达。',visual:'building',difficulty:'荷载条件、模型参数与计算结果需要保持一致。',solution:'整理设计依据，建立计算模型，并交叉检查关键构件结果。',outcome:'结构模型、计算说明与图纸示意。'},
 {id:'finance',title:'财务管理相关研究项目',category:'经管财会',tags:['财务分析','研究方法','数据整理'],kind:'研究分析',desc:'围绕研究问题，整理数据与指标，形成有依据的分析框架。',visual:'report',difficulty:'研究范围宽泛，指标选择缺少明确依据。',solution:'收敛研究问题，明确数据来源与指标口径，逐步建立分析框架。',outcome:'指标分析、数据图表与研究结构示意。'}
];
