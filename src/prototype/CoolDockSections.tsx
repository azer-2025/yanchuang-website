import {HomeHeading} from './HomeHeading';
import {useState, type CSSProperties, type KeyboardEvent} from 'react';
import {
  ArrowDown, Blocks, BookOpen, CalendarDays, ChartNoAxesCombined, ClipboardCheck, CodeXml,
  FileText, FolderCheck, GitFork, ListChecks, MessagesSquare, Mic, Presentation,
  Route, ScanSearch, type LucideIcon,
} from 'lucide-react';
import {
  StageShape,
} from './AppleAsciiCard';
import {StageShowcase} from './StageShowcase';
export {BailianCarouselShowcase as CoolDockFeaturedProjects} from './BailianCarouselShowcase';

const appleSteps = [
  ['01', ScanSearch, '题目梳理', '对照任务书，结合你的基础和时间，确定课题范围和技术路线。'],
  ['02', FileText, '材料指导', '从开题报告到设计说明书，理清章节结构，标出需要补充的图纸和数据。'],
  ['03', MessagesSquare, '过程辅导', '一起排查代码、硬件调试、建模或数据分析中的问题，逐步验证解决方案。'],
  ['04', ClipboardCheck, '成果核查', '用实际运行结果核对论文图表，按答辩顺序演练关键操作和讲解。'],
] as const;

type ServiceStage = {
  id: StageShape;
  label: string;
  title: string;
  accent: string;
  intro: string;
  emblem: LucideIcon | null;
  rows: [LucideIcon, string, string][];
};

const stageModes: ServiceStage[] = [
  {
    id: 'knot', label: '选题开题', title: '选题，', accent: '从哪开始？',
    intro: '带上你的想法或学校的任务书。我们一起看要解决什么问题、需要哪些条件，以及时间够不够。',
    emblem: null,
    rows: [
      [FileText, '读懂任务书', '标出学校要求的功能、考核指标和提交材料。'],
      [Route, '选一条可行路线', '结合你的基础和手头的设备，比较不同方案的难度。'],
      [CalendarDays, '排好时间表', '从答辩日期倒推，安排开题、中期检查和初稿的时间。'],
    ],
  },
  {
    id: 'gyro', label: '方案设计', title: '方案，', accent: '怎么拆解？',
    intro: '从一个具体的使用场景出发，把复杂的课题拆成几个小问题，再整理成图纸和写作提纲。',
    emblem: GitFork,
    rows: [
      [Blocks, '分清核心模块', '从输入到输出，列出每个模块负责的任务和依赖条件。'],
      [GitFork, '画出整体结构', '按专业需要梳理系统架构、数据库关系、电路或装配图。'],
      [BookOpen, '理顺报告章节', '把设计思路、关键图纸和验证方法放进对应章节。'],
    ],
  },
  {
    id: 'cube', label: '实现验证', title: '成果，', accent: '如何验证？',
    intro: '一起复现最容易出错的环节，用实际运行结果核对设计目标，让报告里的结论有据可查。',
    emblem: ChartNoAxesCombined,
    rows: [
      [CodeXml, '定位问题', '沿着代码、硬件连接、装配关系或数据处理步骤排查。'],
      [ScanSearch, '复查关键结果', '用相同条件重复测试，对比预期值和实测值。'],
      [ClipboardCheck, '核对图表和正文', '逐项检查实验记录、运行截图、图表单位和文字结论。'],
    ],
  },
  {
    id: 'crystal', label: '答辩准备', title: '答辩，', accent: '怎么讲清楚？',
    intro: '把研究问题、关键选择和实际结果串成一条讲述主线，再按学校规定的时长完整练习一遍。',
    emblem: Mic,
    rows: [
      [ListChecks, '跟进导师意见', '把反馈整理成修改清单，逐项确认改动和对应的页码。'],
      [Presentation, '练习现场演示', '安排讲解和演示顺序，提前准备离线截图或录像。'],
      [MessagesSquare, '准备现场问答', '围绕选型理由、数据来源和方案局限，练习用自己的话回答。'],
    ],
  },
];

function StageGuide({index, select}: {index: number; select: (next: number) => void}) {
  function moveFocus(event: KeyboardEvent<HTMLButtonElement>) {
    const count = stageModes.length;
    const next = new Map([
      ['ArrowRight', (index + 1) % count], ['ArrowLeft', (index + count - 1) % count],
      ['Home', 0], ['End', count - 1],
    ]).get(event.key);
    if (next === undefined) return;
    event.preventDefault();
    select(next);
    document.getElementById('stage-tab-' + next)?.focus();
  }

  return (
    <div className="ap-tray-main">
      <div className="stage-tabs" role="tablist" aria-label="毕业设计阶段"
        style={{'--stage-index': index, '--stage-count': stageModes.length} as CSSProperties}>
        {stageModes.map(({id, label}, i) => (
          <button key={id} type="button" role="tab" id={'stage-tab-' + i}
            aria-selected={index === i} aria-controls={'stage-panel-' + i}
            tabIndex={index === i ? 0 : -1} onKeyDown={moveFocus} onClick={() => select(i)}>
            {label}
          </button>
        ))}
      </div>
      <div className="stage-pages">
        {stageModes.map(({id, title, accent, intro, emblem: Emblem, rows}, i) => (
          <div key={id} className="stage-page" data-stage={id} role="tabpanel"
            id={'stage-panel-' + i} aria-labelledby={'stage-tab-' + i} aria-hidden={index !== i}
            tabIndex={index === i ? 0 : -1}>
            <div className="stage-intro">
              <div>
                <h3>{title}<span>{accent}</span></h3>
                <p>{intro}</p>
              </div>
              <div className="stage-art" aria-hidden="true">
                <div className="stage-sheet"><i /><i /><i /><i /></div>
                <div className="stage-medallion">
                  {Emblem ? <Emblem /> : <span className="stage-needle" />}
                </div>
              </div>
            </div>
            <ul className="stage-list">
              {rows.map(([Icon, name, detail]) => (
                <li key={name}>
                  <span className="stage-symbol" aria-hidden="true"><Icon /></span>
                  <div><strong>{name}</strong><p>{detail}</p></div>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
      <div className="stage-handoff">
        <FolderCheck size={19} aria-hidden="true" /> 原始工程与说明文档一并移交
      </div>
    </div>
  );
}

const faqItems = [
  ['目前只有模糊题目或学校任务书，可以直接沟通吗？', '可以。先发题目方向或任务书要求，我们会先帮你评估功能边界、实现难度以及稳妥的技术选型。'],
  ['推进过程中怎么确保节奏清晰、不拖延？', '开始前即按开题、中期、初稿与终审拆好阶段节点，每一步都有明确的交付物与核验标准。'],
  ['系统代码 / 硬件实物与论文图表能完全对应吗？', '所有架构框图、数据库表/电路图及实验测试章节均围绕实际工程同步梳理，确保图文一致、自己讲得透。'],
  ['想了解研创亦行的团队背景与做事原则去哪看？', '在下方「关于我们」可以了解团队的专业方向和辅导方式，也可以通过顶部的「立即咨询」查看联系信息。'],
] as const;

export function CoolDockServiceProcess() {
  const [shapeIdx, setShapeIdx] = useState(0);
  return (
    <section className="ap-section home-section" id="service-process" aria-labelledby="home-service-title">
      <div className="ap-container">
        <div className="home-section-head" data-cd-reveal="">
          <HomeHeading id="home-service-title" label="服务流程" title="从开题到答辩">
            <p>每个阶段都有明确的任务和成果，你可以随时核对进度。</p>
          </HomeHeading>
        </div>
        <div className="ap-steps-grid" data-cd-reveal="">
          {appleSteps.map(([num, Icon, title, desc]) => (
            <article className="ap-step-card" key={num}>
              <span className="ap-step-icon" aria-hidden="true"><Icon strokeWidth={1.8}/></span>
              <h3><span>{num}</span>{title}</h3>
              <p>{desc}</p>
            </article>
          ))}
        </div>

        <div className="ap-service-tray" id="service-assurance" data-cd-reveal="">
          <StageGuide index={shapeIdx} select={setShapeIdx} />

          <div className="ap-tray-side">
            <StageShowcase
              index={shapeIdx}
              stages={stageModes}
              onNext={() => setShapeIdx(i => (i + 1) % stageModes.length)}
            />
            <a className="home-action" href="#contact">
              预约一对一沟通 <ArrowDown size={17} aria-hidden="true" />
            </a>
          </div>
        </div>

        {/* Minimal Apple Hairline FAQ */}
        <div className="ap-faq-list" data-cd-reveal="">
          {faqItems.map(([q, a]) => (
            <details className="ap-faq-row" key={q}>
              <summary>
                <span>{q}</span>
                <i aria-hidden="true">+</i>
              </summary>
              <p>{a}</p>
            </details>
          ))}
        </div>
      </div>
    </section>
  );
}
