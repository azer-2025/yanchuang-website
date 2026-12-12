const cellSize = 3;
const runTime = 2600;
const sprayLead = 120;

type InkCell = {x: number; y: number; at: number};
type InkFlake = InkCell & {
  dx: number; dy: number; rotation: number; spin: number;
  length: number; thickness: number; color: string;
};

export function drawSeaEngraving(canvas: HTMLCanvasElement, image: HTMLImageElement) {
  const width = canvas.clientWidth;
  const height = canvas.clientHeight;
  const sample = document.createElement('canvas');
  const stamps = document.createElement('canvas');
  sample.width = stamps.width = width;
  sample.height = stamps.height = height;
  const sampler = sample.getContext('2d', {willReadFrequently: true});
  const ink = stamps.getContext('2d');
  const frame = canvas.getContext('2d');
  if (!width || !height || !sampler || !ink || !frame) return;

  let pixels: Uint8ClampedArray;
  try {
    sampler.drawImage(image, 0, 0, width, height);
    pixels = sampler.getImageData(0, 0, width, height).data;
  } catch {
    return;
  }

  const cells: InkCell[] = [];
  const flakes: InkFlake[] = [];
  const random = Math.random;
  for (let y = 0; y < height; y += cellSize) {
    for (let x = 0; x < width; x += cellSize) {
      let alpha = 0;
      for (let dy = 0; dy < Math.min(cellSize, height - y); dy++) {
        for (let dx = 0; dx < Math.min(cellSize, width - x); dx++) {
          alpha = Math.max(alpha, pixels[((y + dy) * width + x + dx) * 4 + 3]);
        }
      }
      if (alpha < 20) continue;
      const cell = {x, y, at: x + random() ** 1.6 * 60};
      cells.push(cell);
      if (random() >= .075 * (alpha > 160 ? 1.4 : .6)) continue;

      const angle = -1.25 + random() * 1.9;
      const distance = 12 + random() ** 1.4 * 105;
      const tone = Math.round(190 + random() * 55);
      flakes.push({
        ...cell, dx: Math.cos(angle) * distance, dy: Math.sin(angle) * distance,
        rotation: random() * Math.PI, spin: (random() - .5) * Math.PI * 3,
        length: 3 + random() * 5, thickness: 1.2 + random() * 1.4,
        color: `rgb(${tone}, ${tone - 6}, ${tone - 20})`,
      });
    }
  }
  cells.sort((a, b) => a.at - b.at);
  flakes.sort((a, b) => a.at - b.at);

  const pixelRatio = Math.min(window.devicePixelRatio || 1, 1.5);
  canvas.width = Math.round(width * pixelRatio);
  canvas.height = Math.round(height * pixelRatio);
  frame.setTransform(canvas.width / width, 0, 0, canvas.height / height, 0, 0);
  canvas.setAttribute('data-drawing', '');

  let request = 0;
  let started: number | undefined;
  let nextCell = 0;
  let nextFlake = 0;
  let stopped = false;

  function stop() {
    if (stopped) return;
    stopped = true;
    cancelAnimationFrame(request);
    canvas.removeAttribute('data-drawing');
    canvas.width = canvas.height = 1;
    sample.width = sample.height = stamps.width = stamps.height = 1;
    cells.length = flakes.length = 0;
    window.removeEventListener('resize', resized);
  }

  function resized() {
    if (width !== canvas.clientWidth || height !== canvas.clientHeight) stop();
  }

  function draw(now: number) {
    started ??= now;
    const progress = Math.max(0, (now - started - 200) / runTime);
    if (progress >= 1) {
      stop();
      return;
    }
    const swept = progress < .5 ? 2 * progress ** 2 : 1 - 2 * (1 - progress) ** 2;
    const front = (width + 132 + sprayLead) * swept - sprayLead;
    while (nextCell < cells.length && cells[nextCell].at <= front) {
      const {x, y} = cells[nextCell++];
      const w = Math.min(cellSize, width - x);
      const h = Math.min(cellSize, height - y);
      ink!.drawImage(sample, x, y, w, h, x, y, w, h);
    }
    while (nextFlake < flakes.length && flakes[nextFlake].at <= front) nextFlake++;

    frame!.clearRect(0, 0, width, height);
    frame!.drawImage(stamps, 0, 0);
    for (let i = nextFlake; i < flakes.length && flakes[i].at < front + sprayLead; i++) {
      const flake = flakes[i];
      const flight = 1 - (flake.at - front) / sprayLead;
      const settled = flight * flight * (3 - 2 * flight);
      const drift = 1 - settled;
      frame!.save();
      frame!.translate(flake.x + flake.dx * drift, flake.y + flake.dy * drift);
      frame!.rotate(flake.rotation + flight * flake.spin);
      frame!.globalAlpha = Math.min(1, flight * 2) * Math.min(1, drift * 8);
      frame!.fillStyle = flake.color;
      frame!.fillRect(-flake.length / 2, -flake.thickness / 2, flake.length, flake.thickness);
      frame!.restore();
    }
    request = requestAnimationFrame(draw);
  }

  window.addEventListener('resize', resized);
  request = requestAnimationFrame(draw);
  return stop;
}
