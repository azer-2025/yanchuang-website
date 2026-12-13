import {useEffect, useMemo, useRef, useState} from 'react';
import {mediaSource, type Case, type Database} from './model';
import {zoneName} from './business';
import {projectImages} from './projectShowcase';
import {useCaseReel} from './case-reel';
import {useCaseTheme, type CaseTheme} from './case-theme';
import {CaseSmoke, CASE_SMOKE_IMAGE} from './CaseSmoke';
import './case-archive.css';

const featuredIds = ['campus', 'demo-stm32', 'machine', 'jobs', 'finance'];
const demoArtwork: Record<string, {src: string; alt: string}> = {
  campus: {src: '/demo/project-screen.svg', alt: '校园交易系统工作台界面'},
  'demo-stm32': {src: '/media/obol/scene-embedded.webp', alt: '在台灯下焊接电路板的插图'},
  machine: {src: '/media/obol/workbench.webp', alt: '法兰、卡尺与台钳的工作台示意'},
  jobs: {src: '/media/obol/service-review.webp', alt: '人物围绕数据分析图表进行讨论的插图'},
  finance: {src: '/media/obol/scene-management.webp', alt: '在桌面资料上记录和讨论的插图'},
};

function selectProjects(cases: Case[]) {
  const published = cases.filter(project => project.status === 'published');
  const preferred = featuredIds.flatMap(id => published.filter(project => project.id === id));
  return [...new Set([...published.filter(project => project.featured), ...preferred, ...published])].slice(0, 5);
}

function caseImage(project: Case) {
  const uploaded = projectImages(project).find(media => media.kind === 'image');
  const original = mediaSource(uploaded);
  const src = original && /^\/api\/files\/[a-f0-9-]{36}$/i.test(original) ? original + '?variant=card' : original;
  return src ? {src, alt: uploaded?.name || project.title} : demoArtwork[project.id];
}

const detail = (id: string) => '/cases/' + encodeURIComponent(id);
const counter = (index: number) => String(index).padStart(2, '0');
const headline = ['项目', '案例'];

export function CaseArchive({db}: {db: Database}) {
  const root = useRef<HTMLElement>(null);
  const [activeIndex, setActiveIndex] = useState(0);
  const reelRefresh = useRef<() => void>(() => {});
  const {theme, toggle, curve, wiping, glitch, darkVisible} = useCaseTheme(root, () => reelRefresh.current());
  const selected = useMemo(() => selectProjects(db.cases), [db.cases]);
  const projects = useMemo(() => selected.map(project => ({
    ...project, image: caseImage(project), discipline: zoneName(project.zone, db.zones),
  })), [selected, db.zones]);
  const reel = useCaseReel(root, projects.length, setActiveIndex, curve);
  const active = projects[activeIndex] || projects[0];
  reelRefresh.current = reel.refresh;

  useEffect(() => {
    const previous = document.title;
    document.title = '项目案例 · 研创亦行';
    return () => { document.title = previous; };
  }, []);

  useEffect(() => {
    const meta = document.querySelector('meta[name="theme-color"]');
    const previous = meta?.getAttribute('content');
    meta?.setAttribute('content', theme === 'dark' ? '#071829' : '#f4f7f9');
    return () => { if (previous != null) meta?.setAttribute('content', previous); };
  }, [theme]);

  function renderLayer(color: CaseTheme) {
    const overlay = color !== theme;
    return <div className="case-archive-layer" data-case-theme={color} data-case-base={!overlay}
      aria-hidden={overlay || undefined} inert={overlay} key={color}>
      <div className="case-archive-bg" aria-hidden="true">
        {color === 'dark' && <>
          <div className="case-smoke-fallback" style={{backgroundImage:
            `radial-gradient(120% 90% at 70% 40%, #3aa3c72e, transparent 60%), linear-gradient(#0718294a, #04101dc4), url("${CASE_SMOKE_IMAGE}")`
          }}/>
          <CaseSmoke active={darkVisible}/>
        </>}
      </div>
      <header className="case-archive-top">
        <a href="/" className="case-archive-brand">
          <span className="ocean-wave-mark" aria-hidden="true"><i/><i/></span>
          研创亦行
        </a>
        <nav aria-label="项目案例导航">
          <a href="/">返回首页</a>
          <a href="/cases?view=all">全部案例</a>
          <a href="/#about">关于我们</a>
          <button className="case-theme-toggle" type="button" aria-pressed={theme === 'dark'}
            aria-label={theme === 'dark' ? '切换为浅海模式' : '切换为深海模式'} aria-disabled={wiping}
            onClick={toggle}>
            <svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true">
              <circle cx="8" cy="8" r="7" fill="none" stroke="currentColor" strokeWidth="1.4"/>
              <path d="M8 1a7 7 0 0 1 0 14z" fill="currentColor"/>
            </svg>
          </button>
        </nav>
      </header>
      <div className="case-archive-intro">
        <h1 aria-label="项目案例" className={glitch ? 'case-title-glitch' : undefined}>
          {headline.map((line, row) => <span className="case-title-line" aria-hidden="true" key={line}>
            {[...line].map((letter, column) => <span data-case-letter={row * 2 + column} key={column}>{letter}</span>)}
          </span>)}
        </h1>
        <p>从代码、电路到结构和研究，看看一个题目如何变成可以展示的作品。</p>
      </div>
      <div className="case-archive-reel" data-case-reel aria-hidden="true">
        {Array.from({length: reel.repeat}, (_, copy) => projects.map((project, index) => <article
          data-reel-item={copy * projects.length + index} key={copy + '-' + project.id}>
          <a tabIndex={-1} href={detail(project.id)} draggable={false}>
            <figure data-demo-screen={project.image?.src === '/demo/project-screen.svg' || undefined}>
              {project.image ? <img src={project.image.src} alt={copy === 0 ? project.image.alt : ''}
                draggable={false} decoding="async" onError={event => { event.currentTarget.hidden = true; }}/> : null}
              <div className="case-reel-placeholder"><small>{project.discipline}</small><b>{project.title}</b></div>
            </figure>
          </a>
        </article>))}
      </div>
      <div className="case-archive-fog" aria-hidden="true"/>
      <aside className="case-archive-index" aria-label="精选案例">
        {active ? <>
          <p className="case-index-label">精选案例</p>
          <ol>
            {projects.map((project, index) => <li key={project.id}>
              <button type="button" aria-pressed={active?.id === project.id}
                onPointerEnter={event => { if (event.pointerType === 'mouse') reel.select(index); }}
                onClick={() => reel.select(index)}>{project.title}</button>
            </li>)}
          </ol>
          <div className="case-active-mobile" aria-live={overlay ? 'off' : 'polite'}>{active.title}</div>
          <div className="case-index-controls">
            {projects.length > 1 && <div className="case-reel-arrows">
              <button type="button" aria-label="上一个案例" onClick={() => reel.step(-1)}>↑</button>
              <button type="button" aria-label="下一个案例" onClick={() => reel.step(1)}>↓</button>
            </div>}
            <a className="case-index-chip" href={detail(active.id)} aria-label={`查看案例：${active.title}`}>
              {counter(Math.max(0, activeIndex) + 1)} / {counter(projects.length)} <span aria-hidden="true">↗</span>
            </a>
          </div>
        </> : <p className="case-index-empty">暂时没有已发布的案例。</p>}
      </aside>
      <footer className="case-archive-foot">
        <div><span>联系</span><a href="/#contact">联系咨询</a></div>
        <div><span>毕业设计</span><a href="/#directions">专业方向</a></div>
        <small>{active && active.story?.demo!==false ? '示例项目 · 研创亦行' : '研创亦行'}</small>
      </footer>
    </div>;
  }

  return <section ref={root} className="case-archive" data-archive-theme={theme}>
    {renderLayer('light')}{renderLayer('dark')}
  </section>;
}
