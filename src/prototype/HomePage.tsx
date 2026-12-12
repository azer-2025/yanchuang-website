import {letter,letterLead} from './homeV2Content';
import './service-support.css';
import {Contact} from './Public';
import {getZones} from './BusinessZones';
import {Case,Database,rows} from './model';
import type {ReactNode} from 'react';
import {ObolServiceGallery} from './ObolServiceGallery';
export const heartfeltExample={intro:letter[0],body:letter.slice(1).join('\n\n')};
const services=[
 ['题目梳理','结合专业方向和学校要求，分析题目内容、功能范围、实现难度及技术路线。'],
 ['材料指导','围绕开题报告、任务书、设计说明书等，梳理内容框架、编写要点及格式规范。'],
 ['过程辅导','涉及程序开发、硬件调试、模型运行、数据分析等环节，提供技术支持与问题排查。'],
 ['成果完善','结合学校要求和老师反馈，检查功能实现与材料一致性，梳理需要调整的内容。']
] as const;
const cooperationSteps=[
 ['提交题目与要求','提供题目、学校要求和目前进度。'],
 ['分析问题与方案','结合专业要求，梳理设计内容、实现思路和需要解决的问题。'],
 ['确认服务与安排','明确具体服务范围、交付内容、时间节点和修改约定。'],
 ['跟进与检查','按照约定推进，及时沟通问题，对照要求检查最终成果。']
];
export function homeRepresentatives(db:Database):Case[]{const published=db.cases.filter(c=>c.status==='published'&&c.featured);const selected:Case[]=[];for(const z of getZones(db)){const c=published.find(c=>c.zone===z.id);if(c)selected.push(c);}for(const c of published)if(selected.length<4&&!selected.some(x=>x.id===c.id))selected.push(c);return selected;}
export function QuietHomeSections({db,serviceArtwork}:{db:Database;serviceArtwork?:ReactNode}){return <>
 <section className="h3-service service-support" id="service-process" aria-labelledby="home-service-title"><div className="p-wrap p-section">
  <div className="service-support-heading"><small>04 / SERVICE & SUPPORT</small><h2 id="home-service-title">服务与保障</h2>{serviceArtwork}</div>
  <div className="service-content-group" aria-labelledby="service-content-title"><div className="service-part-heading"><h3 id="service-content-title"><span>01 /</span> 服务内容包含</h3><p>围绕毕业设计不同阶段的实际需求，从前期规划、技术实现到成果检查，提供相应的支持。</p></div>
   {serviceArtwork ? <ObolServiceGallery steps={services}/> : <div className="service-content-cards">{services.map(([title,description],i)=><article key={title}><div><span>0{i+1}</span><h4>{title}</h4></div><p>{description}</p></article>)}</div>}
  </div>
  <div className="service-cooperation-group" id="service-assurance" aria-labelledby="cooperation-title"><div className="service-part-heading"><h3 id="cooperation-title"><span>02 /</span> 合作流程</h3><p>从第一次沟通到后续跟进，每个阶段都有明确安排。</p></div>
   <ol className="service-flow" aria-label="合作流程，按四个阶段顺序推进">{cooperationSteps.map(([title,description],i)=><li key={title}><span className="service-flow-node">0{i+1}</span><h4>{title}</h4><p>{description}</p></li>)}</ol>
  </div>
 </div></section>
 <section className="p-wrap p-section h3-heartfelt" id="heartfelt" aria-labelledby="home-heartfelt-title">
  <div className="h3-letter-side"><small>05 / A FEW WORDS</small><h2 id="home-heartfelt-title">说点心里话</h2><p>选择之前，多了解一点；<br/>开始之后，认真把事情做好。</p><div className="h3-letter-mark" aria-hidden="true">“</div><span className="h3-draft-label">可替换示例文案 · 尚未定稿</span></div>
  <div className="h3-letter-body">
   {serviceArtwork && <figure className="obol-study-art obol-letter-art"><img src="/media/obol/studio-letter.webp" alt="古典人物在笔记本电脑旁记录项目进度" loading="lazy" decoding="async"/></figure>}
   <p className="h3-letter-intro">{letterLead}</p>
   <div className="h3-letter-signoff"><a className="words-read" href="/about/our-words">读完这封心里话 →</a></div>
  </div>
 </section>
 <section className="v2-about" id="about-home">
  <div className="p-wrap p-section">
   <div className="guide-heading"><div><small>06 / ABOUT YANCHUANG</small><h2>认真沟通，一起往前。</h2></div><a className="guide-text-link" href="/about">关于研创亦行 ↗</a></div>
   <div className="v2-about-columns">
    <div>
     {serviceArtwork && <figure className="obol-study-art obol-journey-art"><img src="/media/obol/studio-journey.webp" alt="古典人物围着现代项目资料与设备交流" loading="lazy" decoding="async"/></figure>}
     <h3>关于研创亦行</h3><p>{db.company.intro}</p><h3>我们的理念</h3><p>先理解具体问题，再讨论实现路径。重视设计过程，也重视每一次清楚的沟通。</p><p className="v2-company-contact">{db.company.contact}</p>
    </div>
    <div><small>OUR JOURNEY / 发展历程</small><p className="guide-draft">示例历程 · 正式上线前需核实</p><ol>{rows(db.company.timeline).map(r=><li key={r.title}><b>{r.title}</b><p>{r.desc}</p></li>)}</ol></div>
   </div>
  </div>
  <Contact db={db} gentle title="现在遇到了什么问题？" description="把题目和目前的情况告诉我们，先从你最需要解决的事情开始。"/>
 </section>
 </>}
