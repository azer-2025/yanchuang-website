import {DirectionGuide} from './DirectionGuide';
import {useEffect, useRef, useState} from 'react';
import {mountMechanicalTear} from './mechanical-tear-renderer';
import './mechanical-tear-card.css';

export function MechanicalTearCard() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const surfaceRef = useRef<HTMLButtonElement>(null);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    const canvas = canvasRef.current;
    const surface = surfaceRef.current;
    if (canvas && surface) return mountMechanicalTear(canvas, surface, setReady);
  }, []);

  return (
    <article className="mechanical-tear-card" lang="zh-CN" aria-labelledby="mechanical-tear-title">
      <h3 id="mechanical-tear-title">机械机电方向</h3>
      <DirectionGuide zone="mechanical" />
      <button
        ref={surfaceRef}
        type="button"
        className="mechanical-tear-surface"
        disabled={!ready}
        data-ready={ready}
        aria-label="查看传动组件。移动指针、拖动或按回车键撕开蓝图。"
      >
        <canvas ref={canvasRef} aria-hidden="true" />
        <span className="mechanical-tear-hint" aria-hidden="true">
          <span>移动鼠标，查看机械结构</span>
          <span>轻触或拖动，查看机械结构</span>
        </span>
      </button>
    </article>
  );
}
