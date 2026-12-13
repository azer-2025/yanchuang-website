import {useEffect, useRef, useState} from 'react';
import type {Case, Database} from './model';
import {ArrowUpRight} from 'lucide-react';
import {HomeHeading} from './HomeHeading';
import {Artwork} from './ProjectArtwork';
import {CaseDemo} from './CaseDemo';

const DEMO_IDS = ['campus', 'machine', 'jobs', 'image'];
function demoIndex(id: string, index: number) {
  const known = DEMO_IDS.indexOf(id);
  return known >= 0 ? known : index % DEMO_IDS.length;
}
const SHORT_TABS = ['二手交易', '三维机械', '数据分析', '图像识别'];

function computePose(idx: number, active: number, total: number): 'center' | 'left' | 'right' | 'far-left' | 'far-right' {
  if (idx === active) return 'center';
  const prev = (active - 1 + total) % total;
  const next = (active + 1) % total;
  if (idx === prev) return 'left';
  if (idx === next) return 'right';
  return idx < active ? 'far-left' : 'far-right';
}

export function BailianCarouselShowcase({cases, db: _db}: {cases: Case[]; db: Database}) {
  const [selected, setActive] = useState(0);
  const active = selected < cases.length ? selected : 0;

  const track = useRef<HTMLDivElement>(null);
  const empty = !cases.length;
  useEffect(() => {
    const el = track.current;
    if (!el) return;
    const observer = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting) return;
      el.dataset.loadSamples = 'true';
      observer.disconnect();
    }, {rootMargin: '600px 0px'});
    observer.observe(el);
    return () => observer.disconnect();
  }, [empty]);

  if (empty) {
    return (
      <section className="ap-section home-section" id="service-cases">
        <div className="ap-container">
          <div className="p-empty">暂无已发布且推荐的项目。<a href="/cases">浏览全部项目 →</a></div>
        </div>
      </section>
    );
  }

  const total = cases.length;
  const current = cases[active] || cases[0];
  const currentDetail = '/cases/' + encodeURIComponent(current.id);

  return (
    <section className="blc-section home-section" id="service-cases" aria-labelledby="oc-cases-title">
      <div className="home-wrap home-section-head" data-cd-reveal="">
        <HomeHeading id="oc-cases-title" label="项目案例" title={current.title}>
          <p key={current.id}>{current.summary}</p>
        </HomeHeading>
        <div className="blc-top-actions">
          <a className="home-action home-action-secondary" href="/cases">全部案例</a>
          <a className="home-action" href={currentDetail}>查看详情 <ArrowUpRight size={17} aria-hidden="true" /></a>
        </div>
      </div>

      <div ref={track} className="mf-track-viewport" data-cd-reveal="" style={{['--cd-delay' as string]: '60ms'}}>
        <div className="mf-side-mask mf-mask-left" aria-hidden="true" />
        <div className="mf-side-mask mf-mask-right" aria-hidden="true" />

        <div className="mf-track">
          {cases.map((c, idx) => {
            const pose = computePose(idx, active, total);
            const isCenter = pose === 'center';
            const variant = demoIndex(c.id, idx);

            return (
              <div
                key={c.id}
                className={'mf-item mf-variant-' + variant}
                data-pose={pose}
                aria-hidden={!isCenter || undefined}
              >
                <div className="mf-deployment-shell" inert={!isCenter}>
                  {DEMO_IDS.includes(c.id) && !c.cover?.src?.startsWith('/api/') && c.story?.demo!==false
                    ? <CaseDemo variant={variant} active={isCenter} /> : <Artwork c={c} />}
                </div>

                {!isCenter && (pose === 'left' || pose === 'right') && (
                  <button
                    type="button"
                    tabIndex={-1}
                    className="mf-peek-trigger"
                    onMouseDown={e => e.preventDefault()}
                    onClick={() => setActive(idx)}
                    aria-label={'切换至：' + c.title}
                  />
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* Bottom Compact Centered 4-Pill Switcher Dock */}
      <div className="blc-bottom-dock" role="tablist" aria-label="精选项目切换">
        {cases.map((c, idx) => {
          const on = idx === active;
          return (
            <button
              key={c.id}
              type="button"
              role="tab"
              aria-selected={on}
              tabIndex={on ? 0 : -1}
              onKeyDown={e => {
                const targets: Record<string, number> = {
                  ArrowLeft: (idx+total-1)%total, ArrowRight: (idx+1)%total, Home: 0, End: total-1,
                };
                if (!(e.key in targets)) return;
                e.preventDefault();
                const next = targets[e.key];
                setActive(next);
                e.currentTarget.parentElement?.querySelectorAll('button')[next]?.focus({preventScroll:true});
              }}
              className={'blc-dock-pill' + (on ? ' is-active' : '')}
              onClick={() => setActive(idx)}
            >
              {DEMO_IDS.includes(c.id) && c.story?.demo!==false ? SHORT_TABS[demoIndex(c.id, idx)] : c.title.slice(0,6)}
            </button>
          );
        })}
      </div>
    </section>
  );
}

export {BailianCarouselShowcase as CoolDockFeaturedProjects};
