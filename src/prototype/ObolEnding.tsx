import {useEffect, useRef, type ReactNode} from 'react';

const revealGroups = [
  '.service-support-heading, .service-content-group > .service-part-heading, .service-cooperation-group > .service-part-heading',
  '.service-flow > li',
  '.h3-letter-side, .h3-letter-body',
  '.obol-study-art',
  '.v2-about > .p-section .guide-heading, .v2-about-columns > div:first-child, .v2-about-columns > div:last-child > small',
  '.v2-about-columns li',
  '.p-contact-inner > div:first-child, .p-contact-inner > .p-qr',
];

export function ObolEnding({children}: {children: ReactNode}) {
  const root = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const ending = root.current;
    if (!ending || typeof IntersectionObserver !== 'function') return;
    const motion = matchMedia('(prefers-reduced-motion: reduce)');
    const targets = revealGroups.flatMap(selector => [...ending.querySelectorAll<HTMLElement>(selector)]);
    const flow = ending.querySelector<HTMLOListElement>('.service-flow');
    const stops = flow ? [...flow.querySelectorAll('.service-flow-node')] : [];
    let frame = 0;
    const observer = new IntersectionObserver(entries => {
      for (const {target, isIntersecting} of entries) {
        if (!isIntersecting) continue;
        target.setAttribute('data-obol-visible', '');
        observer.unobserve(target);
      }
    }, {rootMargin: '0px 0px -5% 0px', threshold: .08});

    function observe() {
      observer.disconnect();
      ending!.toggleAttribute('data-obol-reveals', !motion.matches);
      if (motion.matches) return;
      for (const target of targets) {
        target.setAttribute('data-obol-reveal', '');
        if (!target.hasAttribute('data-obol-visible')) observer.observe(target);
      }
    }

    function drawTimeline() {
      frame = 0;
      if (!flow || stops.length < 2 || motion.matches) return;
      const box = flow.getBoundingClientRect();
      const viewport = window.innerHeight;
      if (box.bottom < 0 || box.top > viewport) return;
      const progress = Math.max(0, Math.min(1, (viewport * .77 - box.top) / (box.height + viewport * .10)));
      const position = progress * (stops.length - 1);
      const index = Math.min(stops.length - 2, Math.floor(position));
      const t = position - index;
      const a = stops[index].getBoundingClientRect();
      const b = stops[index + 1].getBoundingClientRect();
      const ax = a.left + a.width / 2;
      const ay = a.top + a.height / 2;
      const x = ax + (b.left + b.width / 2 - ax) * t - box.left;
      const y = ay + (b.top + b.height / 2 - ay) * t - box.top;
      flow.style.setProperty('--obol-flow-x', `${x.toFixed(2)}px`);
      flow.style.setProperty('--obol-flow-y', `${y.toFixed(2)}px`);
      flow.style.setProperty('--obol-flow-light', String(Math.min(1, progress * 12, (1 - progress) * 12)));
    }

    function schedule() {
      if (!frame && !motion.matches) frame = requestAnimationFrame(drawTimeline);
    }

    observe();
    schedule();
    motion.addEventListener('change', observe);
    motion.addEventListener('change', schedule);
    window.addEventListener('scroll', schedule, {passive: true});
    window.addEventListener('resize', schedule);
    return () => {
      motion.removeEventListener('change', observe);
      motion.removeEventListener('change', schedule);
      window.removeEventListener('scroll', schedule);
      window.removeEventListener('resize', schedule);
      observer.disconnect();
      cancelAnimationFrame(frame);
    };
  }, []);

  return <div className="obol-ending" ref={root}>{children}</div>;
}
