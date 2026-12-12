const palette = ['#0842dc', '#1264fa', '#228cff', '#68c1ff', '#acdcff', '#e6f6ff'];
const clamp = (value: number, max: number) => Math.max(0, Math.min(value, max));
const wrap = (value: number, period: number) => ((value % period) + period) % period;

function hash(column: number, row: number, seed: number) {
  let mixed = Math.imul(column, 374761393) + Math.imul(row, 668265263) + Math.imul(seed, 2147483647) | 0;
  mixed = Math.imul(mixed ^ (mixed >>> 13), 1274126177);
  return ((mixed ^ (mixed >>> 16)) >>> 0) / 4294967296;
}

function drawDissolve(ctx: CanvasRenderingContext2D, line: number, cut: number, cardWidth: number,
  top: number, height: number, index: number, time: number) {
  const depth = Math.min(cardWidth - cut, cardWidth * .3);
  const haze = ctx.createLinearGradient(line, 0, line + depth, 0);
  haze.addColorStop(0, 'rgba(32, 120, 255, .52)');
  haze.addColorStop(1, 'rgba(32, 120, 255, 0)');
  ctx.fillStyle = haze;
  ctx.fillRect(line, top, depth, height);

  const step = 3;
  const tick = Math.floor(time * 9);
  for (let x = Math.ceil(cut / step) * step; x < cut + depth; x += step) {
    const column = x / step;
    const distance = x - cut;
    const density = Math.pow(1 - distance / (cardWidth * .3), 1.7);
    for (let row = -2; row < Math.ceil(height / step) + 2; row++) {
      const inside = row >= 0 && row * step < height;
      if (hash(column, row, index) > density * (inside ? .96 : .23) ||
        hash(column, row, tick + 97) < .18) continue;
      const shade = hash(row, column, index + 31);
      ctx.fillStyle = palette[distance < 9 ? 3 + Math.floor(shade * 3) : Math.floor(shade ** 2 * palette.length)];
      const size = 1 + shade * 1.6;
      ctx.fillRect(line + distance + shade - .5, top + row * step + hash(row, column, 54) - .5, size, size);
    }
  }

  for (let index = 0; index < 48; index++) {
    const age = (time * (.8 + hash(index, 1, 16)) + hash(index, 9, 65)) % 1;
    const x = line + 19 - age * (30 + hash(index, 3, 21) * 38);
    const y = top + hash(index, 5, 97) * height + age * (hash(index, 8, 42) * 40 - 20);
    ctx.globalAlpha = (1 - age) * .8;
    ctx.fillStyle = palette[index % palette.length];
    ctx.fillRect(x, y, 1.5, 1.5);
  }
  ctx.globalAlpha = 1;
}

type Pointer = {id: number; startX: number; startY: number; x: number; time: number; moving: boolean};

export function mountSoftwareScanner(belt: HTMLDivElement) {
  const previews = [...belt.querySelectorAll<HTMLElement>('.software-scan-preview')];
  const sources = [...belt.querySelectorAll<HTMLElement>('.software-scan-source')];
  const canvas = belt.querySelector('canvas')!;
  const ctx = canvas.getContext('2d');
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  const events = new AbortController();
  const options = {signal: events.signal};
  let width = 0, height = 0, cardWidth = 0, cardHeight = 0, cardTop = 0, span = 0;
  let offset = 0, velocity = 0, last = 0, time = 0, frame = 0;
  let visible = false, hovering = false;
  let paused = false;
  let pointer: Pointer | null = null;

  function paint() {
    if (!width || !cardWidth) return;
    const line = width / 2;
    ctx?.clearRect(0, 0, width, height);
    previews.forEach((preview, index) => {
      const x = wrap(offset + (index + 1) * span, span * previews.length) - span;
      const cut = clamp(line - x, cardWidth);
      const transform = `translate3d(${x}px, 0, 0)`;
      preview.style.transform = transform;
      sources[index].style.transform = transform;
      const crossing = cut > 0 && cut < cardWidth;
      if (crossing) {
        preview.style.setProperty('--cut', `${cut}px`);
        if (ctx) drawDissolve(ctx, line, cut, cardWidth, cardTop, cardHeight, index, time);
      } else {
        preview.style.removeProperty('--cut');
      }
    });

  }

  function togglePlayback() {
    paused = !paused;
    if (paused) velocity = 0;
  }

  function measure() {
    const previousSpan = span;
    const previousWidth = width;
    width = belt.clientWidth;
    height = belt.clientHeight;
    cardWidth = previews[0].offsetWidth;
    cardHeight = previews[0].offsetHeight;
    cardTop = previews[0].offsetTop;
    span = cardWidth + width * .0475;
    offset = previousWidth ? width / 2 + (offset - previousWidth / 2) * span / previousSpan : width / 2 - cardWidth * .59;
    const ratio = Math.min(devicePixelRatio || 1, 2);
    canvas.width = Math.round(width * ratio);
    canvas.height = Math.round(height * ratio);
    ctx?.setTransform(ratio, 0, 0, ratio, 0, 0);
    paint();
  }

  function tick(now: number) {
    const delta = last ? Math.min((now - last) / 1000, .033) : 0;
    last = now;
    if (!paused || pointer?.moving || Math.abs(velocity) > 1) {
      if (!pointer) {
        const auto = paused || belt.matches(':focus-visible') ? 0 : -width * .075;
        const target = auto * (hovering ? .35 : 1);
        velocity += (target - velocity) * (1 - Math.exp(-3 * delta));
        offset += velocity * delta;
      }
      if (!paused) time += delta;
      paint();
    }
    frame = requestAnimationFrame(tick);
  }

  function syncMotion() {
    cancelAnimationFrame(frame);
    last = 0;
    if (visible && !document.hidden && !motion.matches) {
      frame = requestAnimationFrame(tick);
    } else {
      velocity = 0;
      if (motion.matches) { time = 0; paint(); }
    }
  }

  function finishPointer(event: PointerEvent) {
    if (!pointer || event.pointerId !== pointer.id) return;
    if (!motion.matches && event.type === 'pointerup' && !pointer.moving &&
      Math.hypot(event.clientX - pointer.startX, event.clientY - pointer.startY) < 5) togglePlayback();
    if (motion.matches || event.type !== 'pointerup' || event.timeStamp - pointer.time > 100) velocity = 0;
    pointer = null;
    delete belt.dataset.dragging;
  }

  belt.addEventListener('pointerenter', event => { hovering = event.pointerType === 'mouse'; }, options);
  belt.addEventListener('pointerleave', () => { hovering = false; }, options);
  belt.addEventListener('pointerdown', event => {
    if (!event.isPrimary || event.button !== 0) return;
    pointer = {id: event.pointerId, startX: event.clientX, startY: event.clientY, x: event.clientX, time: event.timeStamp, moving: false};
    velocity = 0;
    belt.setPointerCapture(event.pointerId);
  }, options);
  belt.addEventListener('pointermove', event => {
    if (!pointer || pointer.id !== event.pointerId) return;
    if (!pointer.moving) {
      const dx = Math.abs(event.clientX - pointer.startX);
      if (dx < 5 || dx < Math.abs(event.clientY - pointer.startY)) return;
      pointer.moving = true;
      belt.dataset.dragging = '';
    }
    const dx = event.clientX - pointer.x;
    velocity = Math.max(-width * 1.8, Math.min(width * 1.8, dx * 1000 / Math.max(8, event.timeStamp - pointer.time)));
    offset += dx;
    pointer.x = event.clientX;
    pointer.time = event.timeStamp;
    paint();
  }, options);
  for (const event of ['pointerup', 'pointercancel', 'lostpointercapture'] as const) {
    belt.addEventListener(event, finishPointer, options);
  }
  belt.addEventListener('wheel', event => {
    if (Math.abs(event.deltaX) <= Math.abs(event.deltaY)) return;
    event.preventDefault();
    offset -= event.deltaX;
    paint();
  }, {...options, passive: false});
  belt.addEventListener('keydown', event => {
    if (event.key === ' ') {
      event.preventDefault();
      if (!event.repeat && !motion.matches) togglePlayback();
      return;
    }
    if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
    event.preventDefault();
    offset += (event.key === 'ArrowLeft' ? -1 : 1) * span / 5;
    velocity = 0;
    paint();
  }, options);

  motion.addEventListener('change', syncMotion, options);
  document.addEventListener('visibilitychange', syncMotion, options);
  const resize = new ResizeObserver(measure);
  resize.observe(belt);
  const intersection = new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    syncMotion();
  });
  intersection.observe(belt);
  measure();

  return () => {
    events.abort();
    resize.disconnect();
    intersection.disconnect();
    cancelAnimationFrame(frame);
  };
}
