import {HomeHeading} from './HomeHeading';
import {useEffect, useId, useRef} from 'react';
import type {Database} from './model';
import './benefits-section.css';

const orbVideo = '/media/about/glass-orb.webm';

export function BenefitsSection({company}: {company: Database['company']}) {
  const rootRef = useRef<HTMLElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const orbPaletteId = useId();
  // Use the opening paragraph of the editable company introduction as the summary.
  const introduction = company.intro.trim().split(/\r?\n/)[0];

  useEffect(() => {
    const root = rootRef.current;
    const video = videoRef.current;
    if (!root || !video) return;
    const motion = window.matchMedia('(prefers-reduced-motion: reduce)');
    let videoVisible = false;
    let nearby = false;

    const syncPlayback = () => {
      const animated = !document.hidden && !motion.matches;
      if ((nearby || videoVisible) && animated && !video.hasAttribute('src')) {
        video.preload = 'auto';
        video.src = orbVideo;
      }
      if (videoVisible && animated) {
        // Keep the original video frame visible if autoplay is blocked.
        void video.play().catch(() => undefined);
      } else {
        video.pause();
      }
    };

    const preloadObserver = new IntersectionObserver(([entry]) => {
      nearby = entry.isIntersecting;
      if (nearby) video.poster = '/media/about/glass-orb.webp';
      syncPlayback();
    }, {rootMargin: '400px 0px'});

    const videoObserver = new IntersectionObserver(([entry]) => {
      videoVisible = entry.isIntersecting;
      syncPlayback();
    }, {threshold: 0.05});

    preloadObserver.observe(video);
    videoObserver.observe(video);
    syncPlayback();
    video.addEventListener('loadeddata', syncPlayback);
    motion.addEventListener('change', syncPlayback);
    document.addEventListener('visibilitychange', syncPlayback);

    return () => {
      preloadObserver.disconnect();
      videoObserver.disconnect();
      video.removeEventListener('loadeddata', syncPlayback);
      motion.removeEventListener('change', syncPlayback);
      document.removeEventListener('visibilitychange', syncPlayback);
      video.pause();
    };
  }, []);

  return <section ref={rootRef} id="about" className="liquid-glass-hero home-section" aria-labelledby="liquid-hero-title">
    <svg width="0" height="0" className="absolute pointer-events-none" aria-hidden="true" focusable="false">
      <defs>
        <filter id={orbPaletteId} colorInterpolationFilters="sRGB">
          {/* Map the original purple glass to pearl white, icy blue and soft blush; retain its alpha. */}
          <feColorMatrix type="matrix" values="
             0.49838 -0.06867 -0.26994 0 0.82846
            -0.08909  0.11265  0.13015 0 0.83843
            -0.44353  0.26859  0.28679 0 0.88031
             0        0        0       1 0
          "/>
        </filter>
      </defs>
    </svg>
    <div className="home-wrap relative z-10">
      <div className="grid items-center gap-10 lg:grid-cols-2 lg:gap-2">
        <div className="relative z-20 lg:order-2 lg:pl-3">
          <HomeHeading id="liquid-hero-title" label="关于我们" title="从真实沟通开始" />
          <div className="liquid-glass-copy">
            {introduction && <p className="site-section-copy">{introduction}</p>}
            <p className="site-section-copy">我们支持嵌入式与电子信息、软件开发、机械机电，以及经管、艺术和体育类课题。选题时，可以一起梳理任务书和技术路线。推进中遇到问题，可以围绕代码、图纸、模型或研究方案讨论。准备答辩时，可以一起整理演示和汇报思路。</p>
          </div>
        </div>

        <div className="home-orb relative mx-auto aspect-square w-full lg:order-1" aria-hidden="true">
          <video
            ref={videoRef}
            className="liquid-glass-orb relative z-10 h-full w-full scale-125 object-cover"
            style={{filter: `url(#${orbPaletteId})`}}
            loop
            muted
            playsInline
            preload="none"
          />
        </div>
      </div>

    </div>
  </section>;
}
