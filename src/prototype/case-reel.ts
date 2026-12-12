import {useCallback, useLayoutEffect, useRef, useState, type RefObject} from 'react';

const reelSelector = '[data-case-reel]';
const itemSelector = '[data-reel-item]';
const clamp = (value: number, low: number, high: number) => Math.min(high, Math.max(low, value));
const mix = (start: number, end: number, progress: number) => start + (end - start) * progress;
const mod = (value: number, total: number) => ((value % total) + total) % total;

type ReelControls = {
  select: (index: number) => void;
  step: (delta: number) => void;
  refresh: () => void;
};

type Drag = {
  id: number;
  reel: HTMLElement;
  originY: number;
  lastY: number;
  lastTime: number;
  velocity: number;
  started: boolean;
};

function placement(distance: number, width: number, height: number, cardHeight: number, velocity: number, curve: number) {
  const clipped = clamp(distance / (height * .5), -1.3, 1.3);
  const flex = Math.min(Math.abs(velocity) * .03, 1);
  const radius = height * .62;
  const angle = clamp(distance / radius, -1.7, 1.7);
  const sine = Math.sin(angle);
  const x = mix(0, -sine * width * .06, curve);
  const y = (height - cardHeight) / 2 + mix(distance, sine * radius, curve);
  const z = mix(0, (Math.cos(angle) - 1) * radius - 60, curve);
  const rotateX = mix(clipped * flex * 24, -angle * 48.7, curve);
  const w = mix(1 + flex * .22 * clipped ** 2, .9, curve);
  const h = mix(1 + flex * .05 * Math.abs(clipped), .9, curve);
  return {
    transform: `translate3d(${x}px,${y}px,${z}px) rotateX(${rotateX}deg) rotateY(${-12 * curve}deg) rotateZ(${-2.5 * curve}deg) scale(${w},${h})`,
    opacity: mix(1, 1 - clamp((Math.abs(angle) - .75) / .6, 0, 1), curve),
  };
}

export function useCaseReel(
  rootRef: RefObject<HTMLElement | null>,
  projectCount: number,
  onActive: (index: number) => void,
  curveRef: RefObject<number>,
) {
  const [repeat, setRepeat] = useState(1);
  const commands = useRef<ReelControls | null>(null);
  const reportActive = useRef(onActive);
  const retainedIndex = useRef(0);
  reportActive.current = onActive;

  const select = useCallback((index: number) => commands.current?.select(index), []);
  const step = useCallback((delta: number) => commands.current?.step(delta), []);
  const refresh = useCallback(() => commands.current?.refresh(), []);

  useLayoutEffect(() => {
    const root = rootRef.current;
    const reel = root?.querySelector<HTMLElement>(reelSelector);
    if (!root || !reel || projectCount < 1) return;

    const items = Array.from({length: projectCount * repeat}, () => [] as HTMLElement[]);
    for (const element of root.querySelectorAll<HTMLElement>(itemSelector)) {
      items[Number(element.dataset.reelItem)]?.push(element);
    }
    const reduced = matchMedia('(prefers-reduced-motion: reduce)');
    const interactive = projectCount > 1;
    let position = Math.min(retainedIndex.current, projectCount - 1);
    let target = position;
    let active = -1;
    let frame = 0;
    let lastTime = 0;
    let velocity = 0;
    let width = 0;
    let height = 0;
    let cardHeight = 0;
    let stride = 1;
    let drag: Drag | null = null;
    let ignoreClickUntil = 0;
    let wheelTimer: ReturnType<typeof setTimeout> | undefined;
    let wheelOrigin = position;
    let wheelTravel = 0;

    function schedule() {
      if (!frame) frame = requestAnimationFrame(draw);
    }

    function draw(now: number) {
      frame = 0;
      if (!width || !height) return;
      const curve = clamp(curveRef.current ?? 0, 0, 1);
      const dt = lastTime ? clamp((now - lastTime) / 16.667, .1, 4) : 1;
      lastTime = now;
      const previous = position;
      if (reduced.matches || Math.abs(target - position) * stride < .16) position = target;
      else position = mix(position, target, 1 - (1 - mix(.085, .06, curve)) ** dt);
      velocity = reduced.matches ? 0 : mix(velocity, (position - previous) * stride / dt, .25);

      const index = mod(Math.round(position), projectCount);
      if (index !== active) {
        active = index;
        retainedIndex.current = index;
        reportActive.current(index);
      }
      for (const [slot, copies] of items.entries()) {
        const distance = (mod(slot - position + items.length / 2, items.length) - items.length / 2) * stride;
        const {transform, opacity} = placement(distance, width, height, cardHeight, velocity, curve);
        for (const item of copies) {
          item.style.transform = transform;
          item.style.opacity = String(opacity);
          item.style.visibility = opacity > .015 ? '' : 'hidden';
        }
      }
      if (target !== position || Math.abs(velocity) > .025) schedule();
      else lastTime = 0;
    }

    function measure() {
      width = reel!.clientWidth;
      height = reel!.clientHeight;
      cardHeight = width / 1.5;
      stride = Math.max(1, cardHeight + Math.max(14, cardHeight * .12));
      setRepeat(interactive ? Math.max(1, Math.ceil((height / stride + 3) / projectCount)) : 1);
      schedule();
    }

    function clearWheel() {
      clearTimeout(wheelTimer);
      wheelTimer = undefined;
      wheelTravel = 0;
    }

    function snap() {
      target = Math.round(target);
      schedule();
    }

    function stepBy(delta: number) {
      clearWheel();
      target = Math.round(target) + Math.trunc(delta);
      schedule();
    }

    function selectIndex(index: number) {
      clearWheel();
      const nearest = Math.round((position - index) / projectCount) * projectCount;
      target = nearest + index;
      schedule();
    }

    function wheel(event: WheelEvent) {
      if (event.defaultPrevented || event.ctrlKey || event.metaKey || drag || Math.abs(event.deltaY) <= Math.abs(event.deltaX)) return;
      if (event.target instanceof Element && event.target.closest('[data-case-native-scroll]')) return;
      event.preventDefault();
      const multiplier = event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? height : 1;
      const delta = clamp(event.deltaY * multiplier, -160, 160);
      if (!wheelTimer) wheelOrigin = target;
      wheelTravel += delta;
      target += delta * mix(1, .6, curveRef.current ?? 0) / stride;
      clearTimeout(wheelTimer);
      wheelTimer = setTimeout(() => {
        if (Math.abs(wheelTravel) >= 22 && Math.round(target) === Math.round(wheelOrigin)) {
          target = Math.round(wheelOrigin) + Math.sign(wheelTravel);
        }
        clearWheel();
        snap();
      }, 140);
      schedule();
    }

    function pointerDown(event: PointerEvent) {
      if (event.button !== 0 || !event.isPrimary || event.ctrlKey || event.metaKey) return;
      const region = event.target instanceof Element ? event.target.closest<HTMLElement>(reelSelector) : null;
      if (!region) return;
      ignoreClickUntil = 0;
      drag = {
        id: event.pointerId, reel: region, originY: event.clientY,
        lastY: event.clientY, lastTime: performance.now(), velocity: 0, started: false,
      };
    }

    function pointerMove(event: PointerEvent) {
      if (!drag || event.pointerId !== drag.id) return;
      if (!drag.started) {
        if (Math.abs(event.clientY - drag.originY) < 7) return;
        clearWheel();
        target = position;
        drag.started = true;
        drag.reel.setPointerCapture?.(event.pointerId);
        root!.setAttribute('data-reel-dragging', '');
      }
      const now = performance.now();
      const dy = event.clientY - drag.lastY;
      const multiplier = mix(1.4, 1.1, curveRef.current ?? 0);
      target -= dy * multiplier / stride;
      drag.velocity = dy ? mix(drag.velocity, dy * 16.667 / Math.max(8, now - drag.lastTime), .5) : drag.velocity;
      drag.lastY = event.clientY;
      drag.lastTime = now;
      schedule();
    }

    function pointerEnd(event: PointerEvent) {
      if (!drag || event.pointerId !== drag.id) return;
      if (drag.started) {
        const fling = event.type === 'pointerup' && performance.now() - drag.lastTime < 95 && !reduced.matches
          ? clamp(drag.velocity * mix(14, 9, curveRef.current ?? 0) / stride, -2.8, 2.8)
          : 0;
        target -= fling;
        ignoreClickUntil = performance.now() + 350;
        root!.removeAttribute('data-reel-dragging');
        snap();
      }
      drag = null;
    }

    function blockDragClick(event: MouseEvent) {
      if (event.detail === 0 || performance.now() > ignoreClickUntil) return;
      event.preventDefault();
      event.stopPropagation();
      ignoreClickUntil = 0;
    }

    function blockNativeDrag(event: DragEvent) {
      if (event.target instanceof Element && event.target.closest(reelSelector)) event.preventDefault();
    }

    function keyDown(event: KeyboardEvent) {
      if (event.defaultPrevented || event.shiftKey || event.ctrlKey || event.metaKey || event.altKey) return;
      if (event.key !== 'ArrowUp' && event.key !== 'ArrowDown') return;
      const focus = event.target;
      if (focus instanceof Element) {
        if (focus !== document.body && !root!.contains(focus)) return;
        if (focus.closest('input, select, textarea, [contenteditable], [role="listbox"], [data-case-native-scroll]')) return;
      }
      event.preventDefault();
      stepBy(event.key === 'ArrowDown' ? 1 : -1);
    }

    const observer = new ResizeObserver(measure);
    observer.observe(reel);
    measure();
    commands.current = {select: selectIndex, step: stepBy, refresh: schedule};

    if (interactive) {
      root.addEventListener('wheel', wheel, {passive: false});
      root.addEventListener('pointerdown', pointerDown);
      root.addEventListener('click', blockDragClick, true);
      root.addEventListener('dragstart', blockNativeDrag);
      window.addEventListener('pointermove', pointerMove, {passive: true});
      window.addEventListener('pointerup', pointerEnd, {passive: true});
      window.addEventListener('pointercancel', pointerEnd, {passive: true});
      window.addEventListener('keydown', keyDown);
    }
    reduced.addEventListener('change', schedule);
    return () => {
      observer.disconnect();
      cancelAnimationFrame(frame);
      clearWheel();
      commands.current = null;
      root.removeAttribute('data-reel-dragging');
      root.removeEventListener('wheel', wheel);
      root.removeEventListener('pointerdown', pointerDown);
      root.removeEventListener('click', blockDragClick, true);
      root.removeEventListener('dragstart', blockNativeDrag);
      window.removeEventListener('pointermove', pointerMove);
      window.removeEventListener('pointerup', pointerEnd);
      window.removeEventListener('pointercancel', pointerEnd);
      window.removeEventListener('keydown', keyDown);
      reduced.removeEventListener('change', schedule);
    };
  }, [curveRef, projectCount, repeat, rootRef]);

  return {select, step, repeat, refresh};
}
