import {useCallback, useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent, type PointerEvent} from 'react';
import {ChevronRight, Cpu, Pause, Play} from 'lucide-react';
import {DirectionGuide} from './DirectionGuide';
import './courses-card.css';

const courses = [
  {
    scene: 'firmware', topic: 'STM32', title: '单片机与固件',
    description: '编写 C 语言固件，调试外设和输入输出。',
    image: '/media/obol/direction-chip.webp', alt: '带金属引脚的微控制器示意图',
  },
  {
    scene: 'sensing', topic: '传感器', title: '传感器与通信',
    description: '采集温湿度，通过串口传输并显示数据。',
    image: '/media/obol/direction-embedded.webp', alt: '带主控芯片和排针的电路模块示意图',
  },
  {
    scene: 'board', topic: 'PCB', title: 'PCB 电路设计',
    description: '绘制原理图，完成走线和上板验证。',
    image: '/media/guides/embedded.jpg', alt: '带有走线和电子元件的印刷电路板特写',
  },
  {
    scene: 'simulation', topic: 'MATLAB', title: '控制仿真与调试',
    description: '在 MATLAB 比较响应曲线，验证控制参数。',
    image: new URL('./assets/courses/control-response.webp', import.meta.url).href,
    alt: '控制仿真示意图，阶跃响应越过目标后逐步稳定',
  },
];

type Drag = {id: number; startX: number; startY: number; x: number; y: number};

function dragTransform(x: number, y: number) {
  const rotation = Math.max(-12, Math.min(12, x * .04));
  return `translate3d(${x}px, ${y}px, 0) rotate(${rotation}deg)`;
}

export function CoursesCard() {
  const [active, setActive] = useState(0);
  const [leaving, setLeaving] = useState<number | null>(null);
  const [inView, setInView] = useState(false);
  const [pageVisible, setPageVisible] = useState(false);
  const [reducedMotion, setReducedMotion] = useState(false);
  const [paused, setPaused] = useState(false);
  const [mouseOver, setMouseOver] = useState(false);
  const [deckFocused, setDeckFocused] = useState(false);
  const deck = useRef<HTMLDivElement>(null);
  const drag = useRef<Drag | null>(null);
  const cards = useRef<(HTMLDivElement | null)[]>([]);
  const transition = useRef<{animation: Animation; focusIndex: number | null} | null>(null);
  const canPlay = inView && pageVisible && !reducedMotion && !paused;

  const advance = useCallback((direction: -1 | 1, x = 0, y = 0, restoreFocus = false) => {
    const card = cards.current[active];
    if (!card || drag.current || transition.current) return;

    const next = (active + 1) % courses.length;
    const animation = card.animate([
      {transform: dragTransform(x, y), opacity: 1},
      {transform: `translate3d(${direction * card.offsetWidth * 1.45}px, ${y + 20}px, 0) rotate(${direction * 20}deg)`, opacity: 0},
    ], {duration: reducedMotion ? 1 : 430, easing: 'cubic-bezier(.2,.72,.18,1)', fill: 'forwards'});

    transition.current = {animation, focusIndex: restoreFocus ? next : null};
    setLeaving(active);
    setActive(next);
    function finish() {
      if (transition.current?.animation === animation) setLeaving(null);
    }
    void animation.finished.then(finish, finish);
  }, [active, reducedMotion]);

  useLayoutEffect(() => {
    if (leaving !== null || !transition.current) return;

    // Keep the faded exit frame until React has committed the card's lower layer.
    const {animation, focusIndex} = transition.current;
    transition.current = null;
    animation.cancel();
    if (focusIndex !== null) cards.current[focusIndex]?.focus({preventScroll: true});
  }, [active, leaving]);

  useEffect(() => {
    const element = deck.current;
    if (!element) return;

    const motion = window.matchMedia('(prefers-reduced-motion: reduce)');
    const syncMotion = () => setReducedMotion(motion.matches);
    const syncVisibility = () => setPageVisible(!document.hidden);
    const observer = new IntersectionObserver(([entry]) => setInView(entry.intersectionRatio >= .25), {threshold: .25});

    syncMotion();
    syncVisibility();
    motion.addEventListener('change', syncMotion);
    document.addEventListener('visibilitychange', syncVisibility);
    observer.observe(element);
    return () => {
      observer.disconnect();
      motion.removeEventListener('change', syncMotion);
      document.removeEventListener('visibilitychange', syncVisibility);
    };
  }, []);

  useEffect(() => {
    if (!canPlay || mouseOver || deckFocused) return;
    const timer = window.setInterval(() => advance(-1), 2100);
    return () => window.clearInterval(timer);
  }, [advance, canPlay, mouseOver, deckFocused]);

  function onPointerDown(event: PointerEvent<HTMLDivElement>) {
    if (drag.current || transition.current || !event.isPrimary || event.button !== 0 ||
      (event.target as HTMLElement).closest('button')) return;

    drag.current = {id: event.pointerId, startX: event.clientX, startY: event.clientY, x: 0, y: 0};
    event.currentTarget.setPointerCapture(event.pointerId);
    event.currentTarget.dataset.dragging = '';
  }

  function onPointerMove(event: PointerEvent<HTMLDivElement>) {
    const gesture = drag.current;
    if (!gesture || gesture.id !== event.pointerId) return;

    gesture.x = event.clientX - gesture.startX;
    gesture.y = Math.max(-40, Math.min(40, (event.clientY - gesture.startY) * .3));
    event.currentTarget.style.transform = dragTransform(gesture.x, gesture.y);
    const nextCard = cards.current[(active + 1) % courses.length];
    if (nextCard) {
      const reveal = Math.min(1, Math.abs(gesture.x) / 45);
      nextCard.dataset.previewing = '';
      nextCard.style.setProperty('--tint-opacity', String((1 - reveal) ** 2));
      nextCard.style.setProperty('--stack-offset', String(1 - reveal * .35));
    }
  }

  function finishDrag(event: PointerEvent<HTMLDivElement>, cancelled = false) {
    const gesture = drag.current;
    if (!gesture || gesture.id !== event.pointerId) return;

    drag.current = null;
    const card = event.currentTarget;
    delete card.dataset.dragging;
    card.style.transform = '';
    const nextCard = cards.current[(active + 1) % courses.length];
    if (nextCard) {
      delete nextCard.dataset.previewing;
      nextCard.style.removeProperty('--tint-opacity');
      nextCard.style.removeProperty('--stack-offset');
    }
    if (!cancelled && Math.abs(gesture.x) > Math.min(76, card.offsetWidth * .24)) {
      advance(gesture.x < 0 ? -1 : 1, gesture.x, gesture.y);
    }
  }

  function onKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    if (event.target !== event.currentTarget || (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight')) return;
    event.preventDefault();
    advance(event.key === 'ArrowLeft' ? -1 : 1, 0, 0, true);
  }

  return (
    <div className="df-courses" lang="zh-CN" data-playing={canPlay}>
      <div className="df-courses-screen">
        <div className="df-courses-header">
          <div className="df-courses-actions" aria-hidden="true">
            <span className="df-courses-round df-courses-mark"><Cpu /></span>
          </div>
          <h3>嵌入式 / 电子信息方向</h3>
        </div>

        <ul className="df-courses-filters" aria-label="涵盖主题">
          {courses.map((course, index) => (
            <li key={course.scene} data-current={index === active}>{course.topic}</li>
          ))}
        </ul>

        <div
          ref={deck}
          className="df-courses-deck"
          role="group"
          aria-label="嵌入式方向介绍，可左右滑动"
          onPointerEnter={event => { if (event.pointerType === 'mouse') setMouseOver(true); }}
          onPointerLeave={() => setMouseOver(false)}
          onFocusCapture={() => setDeckFocused(true)}
          onBlurCapture={event => {
            if (!event.currentTarget.contains(event.relatedTarget)) setDeckFocused(false);
          }}
        >
          {courses.map((course, index) => {
            const isTop = index === active;
            const position = (index - active + courses.length) % courses.length;

            return (
              <div
                key={course.scene}
                ref={element => { cards.current[index] = element; }}
                className={`df-course-slide df-course-${course.scene}`}
                data-position={position}
                data-leaving={index === leaving ? '' : undefined}
                tabIndex={isTop ? 0 : -1}
                aria-hidden={!isTop}
                aria-label={isTop ? `${course.title}，左右滑动或按方向键切换。` : undefined}
                onPointerDown={isTop ? onPointerDown : undefined}
                onPointerMove={isTop ? onPointerMove : undefined}
                onPointerUp={isTop ? finishDrag : undefined}
                onPointerCancel={isTop ? event => finishDrag(event, true) : undefined}
                onLostPointerCapture={isTop ? event => finishDrag(event, true) : undefined}
                onKeyDown={isTop ? onKeyDown : undefined}
              >
                <div className="df-course-artwork">
                  <img src={course.image} alt={course.alt} loading="lazy" draggable={false} />
                  {course.scene === 'simulation' && <span>阶跃响应 · 示意</span>}
                </div>
                <div className="df-course-copy">
                  <button className="df-courses-round df-course-next" type="button" tabIndex={isTop ? 0 : -1} aria-label="下一张" onClick={event => advance(1, 0, 0, event.detail === 0)}><ChevronRight /></button>
                  <h4>{course.title}</h4>
                  <p>{course.description}</p>
                </div>
              </div>
            );
          })}
          <span className="df-courses-status" aria-live={paused || deckFocused || mouseOver || reducedMotion ? 'polite' : 'off'}>
            第 {active + 1} 张，共 {courses.length} 张，{courses[active].title}
          </span>
        </div>

        <div className="df-courses-dock">
          <DirectionGuide zone="embedded" />
          <button
            className="df-courses-round df-courses-motion"
            type="button"
            disabled={reducedMotion}
            aria-label={paused || reducedMotion ? '播放轮播' : '暂停轮播'}
            onClick={() => setPaused(value => !value)}
          >
            {paused || reducedMotion ? <Play /> : <Pause />}
          </button>
        </div>
      </div>
    </div>
  );
}
