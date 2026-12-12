import {useEffect, useRef} from 'react';
import {OceanEngine, type SharkSpec} from '../vendor/ascii-sharks';
import './ascii-ocean-background.css';

const sharks: SharkSpec[] = [
  {kind: 'whale', size: 0.72},
  {kind: 'hammerhead', size: 0.6},
  {kind: 'classic', size: 0.52},
  {kind: 'tiger', size: 0.58},
  {kind: 'thresher', size: 0.65},
];

export function AsciiOceanBackground() {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const compact = window.matchMedia('(max-width: 760px)');
    let engine: OceanEngine | undefined;

    const createOcean = () => {
      engine?.destroy();
      engine = new OceanEngine(canvas, compact.matches ? sharks.slice(0, 3) : sharks, {
        theme: 'light',
        fish: compact.matches ? 55 : 160,
        contain: true,
        clearCentre: true,
        pointer: true,
      });
    };

    createOcean();
    compact.addEventListener('change', createOcean);
    return () => {
      compact.removeEventListener('change', createOcean);
      engine?.destroy();
    };
  }, []);

  return <div className="ascii-ocean-backdrop" aria-hidden="true">
    <canvas ref={canvasRef} className="ascii-ocean-canvas"/>
  </div>;
}
