import {useEffect, useRef, useState, type MouseEvent, type RefObject} from 'react';

export type CaseTheme = 'light' | 'dark';
type Point = {x: number; y: number; radius: number; born: number};
const clamp = (value: number, min = 0, max = 1) => Math.min(max, Math.max(min, value));

export function useCaseTheme(root: RefObject<HTMLElement | null>, onCurve: () => void) {
  const [theme, setTheme] = useState<CaseTheme>('light');
  const [wiping, setWiping] = useState(false);
  const [glitch, setGlitch] = useState(false);
  const [reveal, setReveal] = useState(false);
  const curve = useRef(0);
  const base = useRef<CaseTheme>('light');
  const wash = useRef<{x: number; y: number; start: number; simple: boolean} | null>(null);
  const onFrame = useRef(onCurve);
  const kick = useRef(() => {});
  const refocus = useRef(false);

  useEffect(() => { onFrame.current = onCurve; }, [onCurve]);
  useEffect(() => {
    if (!refocus.current) return;
    root.current?.querySelector<HTMLButtonElement>('[data-case-base="true"] .case-theme-toggle')?.focus({preventScroll: true});
    refocus.current = false;
  }, [root, theme]);

  useEffect(() => {
    const stage = root.current;
    if (!stage) return;
    const reduced = matchMedia('(prefers-reduced-motion: reduce)');
    let request = 0;
    let pathLayer: HTMLElement | null = null;
    let last: {x: number; y: number; time: number} | null = null;
    let points: Point[] = [];
    let exposed = false;
    const setExposed = (next: boolean) => {
      if (exposed === next) return;
      exposed = next;
      setReveal(next);
    };

    function frame(time: number) {
      request = 0;
      const overlay = stage!.querySelector<HTMLElement>(`[data-case-theme="${base.current === 'light' ? 'dark' : 'light'}"]`);
      if (pathLayer && pathLayer !== overlay) pathLayer.style.removeProperty('clip-path');
      pathLayer = overlay;
      if (!overlay) return;
      const wipe = wash.current;
      let path = '';
      if (wipe) {
        const {width, height} = stage!.getBoundingClientRect();
        const progress = clamp((time - wipe.start) / (wipe.simple ? 350 : 1250));
        const eased = progress < .5 ? 4 * progress ** 3 : 1 - ((-2 * progress + 2) ** 3) / 2;
        const radius = eased * 1.27 * Math.hypot(Math.max(wipe.x, width - wipe.x), Math.max(wipe.y, height - wipe.y));
        curve.current = base.current === 'light' ? eased : 1 - eased;
        onFrame.current();
        if (progress >= 1) {
          wash.current = null;
          base.current = base.current === 'light' ? 'dark' : 'light';
          setTheme(base.current);
          setWiping(false);
          setGlitch(false);
          setExposed(false);
          overlay.style.removeProperty('clip-path');
          return;
        }
        if (wipe.simple) {
          overlay.style.clipPath = `circle(${radius}px at ${wipe.x}px ${wipe.y}px)`;
        } else {
          for (let vertex = 0; vertex < 96; vertex++) {
            const angle = vertex / 96 * Math.PI * 2;
            const edge = radius * (1 + .07 * Math.sin(3 * angle + 2.2 * progress)
              + .045 * Math.sin(7 * angle - 3.1 * progress) + .03 * Math.sin(13 * angle + 4 * progress));
            path += `${vertex ? 'L' : 'M'}${(wipe.x + edge * Math.cos(angle)).toFixed(1)} ${(wipe.y + edge * Math.sin(angle)).toFixed(1)}`;
          }
          overlay.style.clipPath = `path("${path}Z")`;
        }
      } else {
        points = points.filter(point => time - point.born < 950);
        for (const {x, y, born, radius} of points) {
          const age = Math.max(0, time - born);
          const r = (radius * (1 - age / 950) ** .65 * (.55 + .45 * clamp(age / 90))
            * (1 + .10 * Math.sin(x * .072 + y * .052 + time * .006))).toFixed(1);
          if (+r <= 0) continue;
          const diameter = (+r * 2).toFixed(1);
          path += `M${(x - +r).toFixed(1)} ${y.toFixed(1)}a${r} ${r} 0 1 1 ${diameter} 0a${r} ${r} 0 1 1 -${diameter} 0Z`;
        }
        if (path) overlay.style.clipPath = `path("${path}")`;
        else overlay.style.removeProperty('clip-path');
        setExposed(Boolean(path));
      }
      if (wipe || points.length) request = requestAnimationFrame(frame);
    }

    function schedule() {
      if (!request) request = requestAnimationFrame(frame);
    }

    const move = (event: PointerEvent) => {
      if (event.pointerType !== 'mouse' || wash.current || base.current !== 'light' || reduced.matches) return;
      const rect = stage.getBoundingClientRect();
      const point = {x: event.clientX - rect.left, y: event.clientY - rect.top, time: performance.now()};
      const distance = last ? Math.hypot(point.x - last.x, point.y - last.y) : 0;
      const speed = last ? distance / Math.max(1, point.time - last.time) : 0;
      const radius = clamp(20 + speed * 24, 20, 60);
      const count = Math.min(36, Math.max(1, Math.ceil(distance / 3)));
      for (let i = 1; i <= count; i++) {
        const ratio = i / count;
        const x = last ? last.x + (point.x - last.x) * ratio : point.x;
        const y = last ? last.y + (point.y - last.y) * ratio : point.y;
        points.push({x, y, radius, born: point.time});
      }
      if (points.length > 420) points.splice(0, points.length - 420);
      last = point;
      schedule();
    };

    const leave = () => { last = null; };
    const motionChange = () => {
      if (reduced.matches) { points = []; setExposed(false); }
      schedule();
    };
    kick.current = () => {
      points = [];
      last = null;
      schedule();
    };
    function hitLetter(event: PointerEvent) {
      if (base.current !== 'dark' || wash.current || reduced.matches || event.pointerType !== 'mouse') return;
      const letter = event.target instanceof HTMLElement ? event.target.closest<HTMLElement>('[data-case-letter]') : null;
      if (!letter || letter.contains(event.relatedTarget as Node | null)) return;
      const copies = stage!.querySelectorAll<HTMLElement>(`[data-case-letter="${letter.dataset.caseLetter}"]`);
      for (const copy of copies) {
        copy.classList.remove('case-letter-hit');
        requestAnimationFrame(() => {
          copy.classList.add('case-letter-hit');
          copy.addEventListener('animationend', () => copy.classList.remove('case-letter-hit'), {once: true});
        });
      }
    }

    stage.addEventListener('pointermove', move, {passive: true});
    stage.addEventListener('pointerleave', leave);
    stage.addEventListener('pointerover', hitLetter);
    reduced.addEventListener('change', motionChange);
    return () => {
      stage.removeEventListener('pointermove', move);
      stage.removeEventListener('pointerleave', leave);
      stage.removeEventListener('pointerover', hitLetter);
      reduced.removeEventListener('change', motionChange);
      cancelAnimationFrame(request);
    };
  }, [root]);

  function toggle(event: MouseEvent<HTMLButtonElement>) {
    const stage = root.current;
    if (!stage || wash.current) return;
    const rect = stage.getBoundingClientRect();
    const button = event.currentTarget.getBoundingClientRect();
    refocus.current = event.detail === 0;
    const simple = matchMedia('(prefers-reduced-motion: reduce)').matches;
    wash.current = {
      x: button.left + button.width / 2 - rect.left,
      y: button.top + button.height / 2 - rect.top,
      start: performance.now(), simple,
    };
    setWiping(true);
    setGlitch(!simple);
    kick.current();
  }

  return {theme, toggle, curve, wiping, glitch, darkVisible: theme === 'dark' || wiping || reveal};
}
