import {useEffect, useState} from 'react';
import {Database} from './model';
import {homeRepresentatives} from './HomePage';
import {OceanStickyNav} from './OceanStickyNav';
import {OceanScene} from './OceanScene';
import {CoolDockFeaturedProjects, CoolDockServiceProcess} from './CoolDockSections';
import {DirectionFeatures} from './DirectionFeatures';
import {ShipcraftFooter} from './ShipcraftFooter';
import {BenefitsSection} from './BenefitsSection';
import {SiteBoundary,SiteStatus} from '../siteStatus';
import './ocean-editorial.css';
import './home-design.css';

export function OceanHome({db}: {db: Database}) {
  const cases = homeRepresentatives(db);
  const [dark, setDark] = useState(false);

  useEffect(() => {
    const targets = Array.from(document.querySelectorAll<HTMLElement>('.ocean-site [data-cd-reveal]'));
    if (!targets.length) return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches || !('IntersectionObserver' in window)) {
      targets.forEach(el => { el.dataset.cdVisible = 'true'; });
      return;
    }
    const observer = new IntersectionObserver(
      entries => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            (entry.target as HTMLElement).dataset.cdVisible = 'true';
            observer.unobserve(entry.target);
          }
        }
      },
      {threshold: 0.06, rootMargin: '0px 0px -24px 0px'}
    );
    targets.forEach(el => observer.observe(el));
    return () => observer.disconnect();
  }, []);

  return <div className="home-experience" data-dark={dark}>
    <OceanStickyNav dark={dark} toggleTheme={() => setDark(value => !value)} />
    <OceanScene title={db.home.heroTitle} subtitle={db.home.heroSubtitle}/>

    <div className="ocean-content-sea">
      <div className="ocean-content-sections">
        <SiteBoundary fallback={retry=><SiteStatus kind="error" scope="section" title="项目案例暂时无法显示" onRetry={retry}/>}>
          <CoolDockFeaturedProjects cases={cases} db={db} />
        </SiteBoundary>
        <SiteBoundary fallback={retry=><SiteStatus kind="error" scope="section" title="专业方向暂时无法显示" onRetry={retry}/>}>
          <DirectionFeatures cases={db.cases} />
        </SiteBoundary>
        <SiteBoundary fallback={retry=><SiteStatus kind="error" scope="section" title="服务流程暂时无法显示" onRetry={retry}/>}>
          <CoolDockServiceProcess />
        </SiteBoundary>
        <SiteBoundary fallback={retry=><SiteStatus kind="error" scope="section" title="服务介绍暂时无法显示" onRetry={retry}/>}>
          <BenefitsSection company={db.company} />
        </SiteBoundary>
        <SiteBoundary fallback={retry=><SiteStatus kind="error" scope="section" title="联系信息暂时无法显示" onRetry={retry}/>}>
          <ShipcraftFooter contact={db.contact} />
        </SiteBoundary>
      </div>
    </div>
  </div>;
}
