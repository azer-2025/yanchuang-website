import {useEffect, useRef} from 'react';

export type StageShape = 'knot' | 'gyro' | 'cube' | 'crystal';

/* ============================================================================
   1:1 Hover Liquid Colorful Wave Layer (Replicates asciistudio.space pricing wave!)
   - Idle: opacity 0 (revealing the #F3F3F3 tactile recessed --shadow-well tray)
   - Hover: 300ms cubic-bezier(0.4, 0, 0.2, 1) fade-in of 60fps flowing cyan,
     sky-blue, pastel lavender-pink, and electric violet sinusoidal liquid waves!
   ============================================================================ */
export function HoverColorfulWaveCanvas({
  hovered,
  mousePos,
}: {
  hovered: boolean;
  mousePos: {x: number; y: number};
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const mouseRef = useRef(mousePos);
  mouseRef.current = mousePos;

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const W = 220;
    const H = 110;
    canvas.width = W;
    canvas.height = H;

    let raf = 0;
    let t = 1.8;
    let mx = 0.5;
    let my = 0.5;
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    const drawWaveFrame = () => {
      mx += (mouseRef.current.x - mx) * 0.08;
      my += (mouseRef.current.y - my) * 0.08;

      // Base luminous periwinkle-sky field
      const bg = ctx.createLinearGradient(0, 0, W, H);
      bg.addColorStop(0, '#27a9ff');
      bg.addColorStop(0.32, '#82d8ff');
      bg.addColorStop(0.62, '#d5a8ff');
      bg.addColorStop(1, '#7c8dff');
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, W, H);

      // Flowing sinusoidal silk wave ribbons (cyan / electric blue / orchid pink / vivid violet)
      const ribbons = [
        {color1: 'rgba(28, 158, 255, 0.92)', color2: 'rgba(86, 238, 255, 0)', amp: 24, freq: 0.032, speed: 1.35, yBase: 0.34, width: 54},
        {color1: 'rgba(104, 242, 255, 0.9)', color2: 'rgba(104, 242, 255, 0)', amp: 20, freq: 0.041, speed: -1.15, yBase: 0.22, width: 46},
        {color1: 'rgba(241, 184, 255, 0.94)', color2: 'rgba(241, 184, 255, 0)', amp: 26, freq: 0.028, speed: 1.05, yBase: 0.54, width: 58},
        {color1: 'rgba(172, 92, 255, 0.9)', color2: 'rgba(172, 92, 255, 0)', amp: 22, freq: 0.036, speed: -1.42, yBase: 0.78, width: 52},
        {color1: 'rgba(110, 154, 255, 0.88)', color2: 'rgba(110, 154, 255, 0)', amp: 18, freq: 0.045, speed: 1.6, yBase: 0.66, width: 44},
      ];

      for (let r = 0; r < ribbons.length; r++) {
        const rb = ribbons[r];
        ctx.beginPath();
        for (let x = -10; x <= W + 10; x += 6) {
          const cursorPull = Math.exp(-Math.pow((x / W - mx) * 2.4, 2)) * (my - 0.5) * 26;
          const y =
            H * rb.yBase +
            Math.sin(x * rb.freq + t * rb.speed + r * 1.1) * rb.amp +
            Math.cos(x * rb.freq * 0.65 - t * rb.speed * 0.8) * (rb.amp * 0.45) +
            cursorPull;
          if (x === -10) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        ctx.lineWidth = rb.width;
        ctx.strokeStyle = rb.color1;
        ctx.filter = 'blur(12px)';
        ctx.stroke();
      }

      // Interactive cursor-following luminous aqua-orchid wave crest
      const cx = mx * W;
      const cy = my * H;
      const spot = ctx.createRadialGradient(cx, cy, 2, cx, cy, 78);
      spot.addColorStop(0, 'rgba(122, 244, 255, 0.72)');
      spot.addColorStop(0.48, 'rgba(212, 146, 255, 0.48)');
      spot.addColorStop(1, 'rgba(121, 164, 255, 0)');
      ctx.filter = 'none';
      ctx.fillStyle = spot;
      ctx.fillRect(0, 0, W, H);
    };

    drawWaveFrame();

    if (hovered && !reduced) {
      const tick = () => {
        t += 0.042;
        drawWaveFrame();
        raf = requestAnimationFrame(tick);
      };
      raf = requestAnimationFrame(tick);
    }

    return () => cancelAnimationFrame(raf);
  }, [hovered]);

  return (
    <canvas
      ref={canvasRef}
      className={'ap-tray-wave-canvas' + (hovered ? ' is-hovered' : '')}
      aria-hidden="true"
    />
  );
}
