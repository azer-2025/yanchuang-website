import {useEffect, useLayoutEffect, useRef, useState} from 'react';
import {ArrowRight, Pause, Play} from 'lucide-react';
import type {StageShape} from './AppleAsciiCard';
import type {mountSculpture} from './stage-sculpture';

type Props = {
  index: number;
  stages: {id: StageShape; label: string}[];
  onNext: () => void;
};

export function StageShowcase({index, stages, onNext}: Props) {
  const {id: shape, label} = stages[index];
  const canvas = useRef<HTMLCanvasElement>(null);
  const scene = useRef<ReturnType<typeof mountSculpture> | null>(null);
  const [visible, setVisible] = useState(false);
  const [paused, setPaused] = useState(false);
  const [ready, setReady] = useState(false);
  const [reduced, setReduced] = useState(false);

  useEffect(() => {
    const el = canvas.current!;
    const motion = matchMedia('(prefers-reduced-motion: reduce)');
    let disposed = false, inView = false, loading = false;
    const sync = () => {
      setReduced(motion.matches);
      setVisible(inView && !document.hidden);
      if (loading || !inView || document.hidden) return;
      loading = true;
      void import('./stage-sculpture').then(({mountSculpture}) => {
        if (disposed) return;
        scene.current = mountSculpture(el, el.dataset.shape as StageShape);
        setReady(true);
      }).catch(() => setReady(false));
    };
    const observer = new IntersectionObserver(([entry]) => {
      inView = entry.isIntersecting;
      sync();
    });
    observer.observe(el);
    document.addEventListener('visibilitychange', sync);
    motion.addEventListener('change', sync);
    return () => {
      disposed = true;
      observer.disconnect();
      document.removeEventListener('visibilitychange', sync);
      motion.removeEventListener('change', sync);
      scene.current?.destroy();
      scene.current = null;
    };
  }, []);

  useLayoutEffect(() => {
    const el = canvas.current!;
    el.dataset.shape = shape;
    const animate = ready && visible && !paused && !reduced;
    scene.current?.switchTo(shape, animate);
    scene.current?.play(animate);
  }, [shape, ready, visible, paused, reduced]);

  const live = ready && !reduced;
  return (
    <div className="stage-showcase" data-stage={shape}>
      <button type="button" className="stage-cycle" onClick={onNext}
        aria-label={label + '，切换到' + stages[(index+1) % stages.length].label}
        onPointerMove={e => {
          if (e.pointerType === 'touch' || !live || paused) return;
          const r = e.currentTarget.getBoundingClientRect();
          scene.current?.point((e.clientX-r.left)/r.width-.5, (e.clientY-r.top)/r.height-.5);
        }}
        onPointerLeave={() => scene.current?.point(0,0)}>
        <span className="stage-studio" aria-hidden="true">
          <span className="stage-object">
            {!ready && <img src={'/media/stages/' + shape + '.webp'} alt="" loading="lazy" />}
            <canvas ref={canvas} style={{opacity: ready ? 1 : 0}} />
          </span>
        </span>
        <span className="stage-caption" aria-hidden="true">
          <span><strong key={shape}>{label}</strong>
            <span className="stage-dots">{stages.map((s,i) => <i key={s.id} data-active={i===index} />)}</span>
          </span>
          <span className="stage-forward"><ArrowRight /></span>
        </span>
      </button>
      {live && <button type="button" className="stage-play" aria-label={paused ? '播放动画' : '暂停动画'}
        onClick={() => setPaused(v => !v)}>
        {paused ? <Play /> : <Pause />}
      </button>}
    </div>
  );
}
