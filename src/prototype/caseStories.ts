import {Case,CaseStory} from './model';
// Explicitly fictional editorial examples keyed to existing demo cases. Never mutate saved cases.
const examples:Record<string,CaseStory>={
 campus:{title:'先厘清交易流程，再确定功能边界',projectType:'校园 Web 系统',problem:'演示情境：发布、下单与审核混在一起，功能优先级尚不清楚。',support:'按用户角色拆解流程，区分核心功能与可选功能，再安排验证顺序。',outcome:'示例成果：角色流程、功能范围及可运行的界面演示。',summary:'从功能清单到一条完整交易路径。',demo:true,visible:true,order:10},
 machine:{title:'让零件、装配与设计说明相互对应',projectType:'机械结构设计',problem:'演示情境：已有零件构想，但装配关系与设计说明尚未连贯。',support:'从运动关系出发核对结构，结合装配示意整理设计依据。',outcome:'示例成果：结构示意、装配关系及讲解提纲。',summary:'把结构想法整理为可以解释的设计。',demo:true,visible:true,order:20},
 jobs:{title:'先明确分析问题，再组织数据与图表',projectType:'数据分析',problem:'演示情境：数据和图表已有雏形，但指标无法回答研究问题。',support:'对照分析目标明确口径，梳理清洗过程与图表说明。',outcome:'示例成果：指标清单、分析图表及结论边界说明。',summary:'让每一张图表都有明确的分析目的。',demo:true,visible:true,order:30},
 image:{title:'从一个分类结果，讲清模型验证过程',projectType:'图像识别',problem:'演示情境：能够得到预测结果，但数据划分和误差分析难以解释。',support:'梳理预处理、训练与验证的关系，围绕错误样本组织讲解。',outcome:'示例成果：实验流程、验证记录与汇报重点。',summary:'理解结果如何产生，也理解结果的局限。',demo:true,visible:true,order:40}
};
export function storyCase(c:Case):Case{return c.story?c:{...c,story:examples[c.id]};}
export function selectedStories(cases:Case[]):Case[]{return cases.map(storyCase).filter(c=>c.story?.visible!==false).sort((a,b)=>(a.story?.order??1000)-(b.story?.order??1000));}
