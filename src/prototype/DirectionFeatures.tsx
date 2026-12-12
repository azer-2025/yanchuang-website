import {HomeHeading} from './HomeHeading';
import {AsciiFolderCard} from './AsciiFolderCard';
import {CoursesCard} from './CoursesCard';
import {MechanicalTearCard} from './MechanicalTearCard';
import {SoftwareProjectScanner} from './SoftwareProjectScanner';
import type {Case} from './model';
import './direction-features.css';

export function DirectionFeatures({cases}: {cases: Case[]}) {
  return (
    <section id="directions" className="direction-features home-section" aria-labelledby="home-directions-title">
      <div className="home-wrap">
        <div className="home-section-head">
          <HomeHeading id="home-directions-title" label="专业方向" title="找到适合你的课题" />
        </div>
        <div className="df-grid-frame">
          <div className="df-grid">
            <article className="feature-card md:row-span-2">
              <CoursesCard />
            </article>

            <MechanicalTearCard />

            <AsciiFolderCard />

            <SoftwareProjectScanner cases={cases} />
          </div>
        </div>
      </div>
    </section>
  );
}
