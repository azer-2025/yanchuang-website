import {CardImage} from './CardImage'
import {useEffect, useRef, useState} from 'react';
import {systems as projects,cover,link as detail} from './systems/catalog';
import {useCaseReel} from './case-reel';
import {useCaseTheme, type CaseTheme} from './case-theme';
import {CaseSmoke, CASE_SMOKE_IMAGE} from './CaseSmoke';
import './case-archive.css';

const counter = (index: number) => String(index).padStart(2, '0');
const headline = ['项目', '案例'];

export function CaseArchive() {
  const root = useRef<HTMLElement>(null);
  const [activeIndex, setActiveIndex] = useState(0);
  const reelRefresh = useRef<() => void>(() => {});
  const {theme, toggle, curve, wiping, glitch, darkVisible} = useCaseTheme(root, () => reelRefresh.current());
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
          <a href="/cases">全部案例</a>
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
        <p>滚动浏览七个项目，点击画面进入系统。无需登录，即可动手体验。</p>
      </div>
      <div className="case-archive-reel" data-case-reel aria-hidden="true">
        {Array.from({length: reel.repeat}, (_, copy) => projects.map((project, index) => <article
          data-reel-item={copy * projects.length + index} key={copy + '-' + project.id}>
          <a tabIndex={-1} href={detail(project.id)} draggable={false}>
            <figure><CardImage src={cover(project.id)} alt={copy===0?project.title:''}/>
              <div className="case-reel-placeholder"><b>{project.title}</b></div>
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
        <small>交互体验 · 研创亦行</small>
      </footer>
    </div>;
  }

  return <section ref={root} className="case-archive" data-archive-theme={theme}>
    {renderLayer('light')}{renderLayer('dark')}
  </section>;
}
