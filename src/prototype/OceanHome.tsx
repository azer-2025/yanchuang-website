import {useEffect, useState} from 'react';
import {Database} from './model';
import {homeRepresentatives} from './HomePage';
import {OceanStickyNav} from './OceanStickyNav';
import {OceanScene} from './OceanScene';
import {CoolDockFeaturedProjects, CoolDockServiceProcess} from './CoolDockSections';
import {DirectionFeatures} from './DirectionFeatures';
import {ShipcraftFooter} from './ShipcraftFooter';
import {BenefitsSection} from './BenefitsSection';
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
        <CoolDockFeaturedProjects cases={cases} db={db} />
        <DirectionFeatures cases={db.cases} />
        <CoolDockServiceProcess />
        <BenefitsSection company={db.company} />
        <ShipcraftFooter contact={db.contact} />
      </div>
    </div>
  </div>;
}
