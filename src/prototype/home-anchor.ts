export function fragmentTarget(hash: string) {
  if (!hash) return null;
  try {
    return document.getElementById(decodeURIComponent(hash.slice(1)));
  } catch {
    return null;
  }
}

export function focusHeading(target: HTMLElement) {
  const heading = target.querySelector<HTMLElement>('h1, h2, h3') ?? target;
  if (!heading.hasAttribute('tabindex')) {
    heading.setAttribute('tabindex', '-1');
    heading.addEventListener('blur', () => heading.removeAttribute('tabindex'), {once: true});
  }
  heading.focus({preventScroll: true});
}

export function glideToHomeAnchor(target: HTMLElement, keyboard: boolean) {
  const motion = window.matchMedia('(prefers-reduced-motion: reduce)');
  const top = window.scrollY;
  const rootPadding = parseFloat(getComputedStyle(document.documentElement).scrollPaddingTop) || 0;
  const header = document.querySelector('.obol-header');
  const clearance = Math.max(rootPadding, (header?.getBoundingClientRect().bottom ?? 0) + 16);

  const destination = () => {
    const margin = parseFloat(getComputedStyle(target).scrollMarginTop) || 0;
    const targetTop = window.scrollY + target.getBoundingClientRect().top - clearance - margin;
    const limit = (document.scrollingElement?.scrollHeight ?? targetTop) - window.innerHeight;
    return Math.max(0, Math.min(targetTop, limit));
  };

  const landing = destination();
  const distance = landing - top;
  const scroll = (position: number) => window.scrollTo({top: position, behavior: 'instant'});
  const finish = () => {
    scroll(destination());
    if (keyboard) focusHeading(target);
  };
  if (motion.matches || Math.abs(distance) < 3) {
    finish();
    return;
  }

  const duration = Math.min(1150, 320 + Math.sqrt(Math.abs(distance)) * 11);
  const start = performance.now();
  const events = new AbortController();
  let frame = 0;
  const cancel = () => {
    cancelAnimationFrame(frame);
    events.abort();
  };
  const interruptKeys = new Set(['ArrowUp', 'ArrowDown', 'PageUp', 'PageDown', 'Home', 'End', ' ', 'Escape', 'Tab']);
  const listening = {signal: events.signal, passive: true};
  window.addEventListener('wheel', cancel, listening);
  window.addEventListener('touchstart', cancel, listening);
  window.addEventListener('pointerdown', cancel, listening);
  window.addEventListener('keydown', (event) => {
    if (interruptKeys.has(event.key)) cancel();
  }, listening);
  motion.addEventListener('change', () => {
    if (!motion.matches) return;
    cancel();
    finish();
  }, {signal: events.signal});

  const step = (now: number) => {
    if (!target.isConnected) {
      cancel();
      return;
    }
    const progress = Math.min((now - start) / duration, 1);
    if (progress === 1) {
      cancel();
      finish();
      return;
    }
    const ease = progress * progress * (3 - 2 * progress);
    scroll(top + distance * ease);
    frame = requestAnimationFrame(step);
  };
  frame = requestAnimationFrame(step);
  return cancel;
}
