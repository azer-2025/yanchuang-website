import {useEffect, useRef, type RefObject} from 'react';
import {zonePath, type BusinessZone, type ZoneId} from './business';
import {QuietHomeSections} from './HomePage';
import {homeZones} from './homeV2Content';
import {createStoryFlow} from './obol-story-flow';
import {ObolEnding} from './ObolEnding';
import {ObolFinale} from './ObolFinale';
import type {Database} from './model';
import './obol-home.css';
import './obol-scenes.css';
import './obol-ending.css';

const media = '/media/obol/';
const flangePoster = media + 'bronze-poster.webp';
const frameCount = 60;
const frameSize = 384;
const frameColumns = 6;
const clamp = (p: number) => Math.max(0, Math.min(1, p));
const ease = (p: number) => (1 - Math.cos(Math.PI * clamp(p))) / 2;
const mix = (from: number, to: number, progress: number) => from + (to - from) * progress;
const chapterArt: Record<ZoneId, {image: string; alt: string}> = {
  embedded: {image: 'scene-embedded.webp', alt: '台灯下双手焊接电路板的油画插图'},
  software: {image: 'scene-software.webp', alt: '代码编辑器与笔记本电脑的油画插图'},
  mechanical: {image: 'studio-machinist.webp', alt: '古典学者在窗边测量现代机械轴的油画插图'},
  management: {image: 'scene-management.webp', alt: '用笔在桌面资料上标注和讨论的油画插图'},
};

function useObolSequence(
  root: RefObject<HTMLDivElement | null>,
  surface: RefObject<HTMLCanvasElement | null>,
  servicePlate: RefObject<HTMLImageElement | null>,
) {
  useEffect(() => {
    const page = root.current, canvas = surface.current;
    const context = canvas?.getContext('2d');
    const plate = servicePlate.current;
    if (!page || !canvas || !context || !plate) return;

    const specimen = page.querySelector<HTMLElement>('.obol-specimen')!;
    const story = createStoryFlow(page.querySelector<HTMLElement>('[data-obol-story]')!);
    const finish = page.querySelector<HTMLElement>('[data-obol-finish]')!;
    const stage = finish.querySelector<HTMLElement>('.obol-finish-stage')!;
    const plates = [...page.querySelectorAll<HTMLElement>('[data-obol-plate]')];
    const reduced = matchMedia('(prefers-reduced-motion: reduce)');
    const atlas = new Image();
    atlas.decoding = 'async';
    let frame = 0;
    let lastFrame = -1;
    let layout: ReturnType<typeof measure>;
    let active = true;

    function measure() {
      const height = window.innerHeight;
      const width = document.documentElement.clientWidth;
      const y = scrollY;
      const bounds = (element: HTMLElement) => {
        const rect = element.getBoundingClientRect();
        return {top: rect.top + y, bottom: rect.bottom + y, x: rect.left + rect.width / 2 - width / 2};
      };
      const arches = plates.map(bounds);
      const centers = arches.map(({top, bottom}) => (top + bottom - height) / 2);
      const stops = arches.map(({top, bottom, x}, index) => {
        const center = centers[index];
        const previousGap = center - (centers[index - 1] ?? -Infinity);
        const nextGap = (centers[index + 1] ?? Infinity) - center;
        const hold = Math.min(.12 * height, .18 * (bottom - top), .20 * previousGap, .20 * nextGap);
        return {
          x,
          arrival: center - Math.min(.61 * height, .54 * previousGap),
          docked: center - hold,
          leave: center + hold,
          departed: center + Math.min(.39 * height, .45 * nextGap),
        };
      });
      return {
        height, width, specimenSize: specimen.offsetWidth,
        start: bounds(page!).top, finish: bounds(finish), stageHeight: stage.clientHeight, stops,
        serviceDock: {...bounds(plate!), width: plate!.offsetWidth},
      };
    }

    function draw() {
      frame = 0;
      if (reduced.matches) return;
      const {height, width, specimenSize, start, finish: end, stageHeight, stops, serviceDock} = layout;
      const y = scrollY;
      const elapsed = Math.max(0, (y - start) / height);
      const entrance = clamp(elapsed);
      const lift = elapsed < .45 ? Math.sin(clamp(elapsed / .45) * Math.PI / 2) : 1 - ease((elapsed - .45) / .55);
      let scale = .5 + .5 * lift;
      let x = 0, rise = 0;
      let turn = Math.min(elapsed / 1.5, 1);
      let previousX = 0;

      // Reserve a hold around each arch's midpoint, even when the chapters are close on mobile.
      for (const {arrival, docked, leave, departed, x: targetX} of stops) {
        if (y < arrival) break;
        const move = ease((y - arrival) / Math.max(1, docked - arrival));
        x = mix(previousX, targetX, move);
        rise = -.04 * height * Math.sin(move * Math.PI);
        scale = mix(.5, .25, move) + .25 * ease((y - leave) / Math.max(1, departed - leave));
        turn += move;
        previousX = targetX;
        if (y < departed) break;
      }

      const muralStart = end.top - .8 * height;
      const finale = clamp((y - muralStart) / Math.max(1, end.bottom - stageHeight - muralStart));
      const returnToCenter = ease(finale / .22);
      x = mix(x, 0, returnToCenter);
      const muralIn = ease(finale / .23);
      const pullBack = ease((finale - .22) / .28);
      const approach = ease((finale - .29) / .29);
      const release = ease((finale - .60) / .30);
      const part = ease((finale - .68) / .25);
      const contact = ease((finale - .48) / .11) * (1 - ease((finale - .63) / .12));
      rise += height * (.09 * muralIn - .09 * approach - .032 * release);
      scale *= 1 - .44 * muralIn + .09 * contact + .36 * part;
      turn += .24 * muralIn + .76 * approach + .45 * release;

      // Carry the same flange out of the closing shot and into the service illustration.
      const handoff = ease((y - end.bottom + stageHeight * .88) / (stageHeight * .63));
      const settle = ease((handoff - .91) / .09);
      const dockY = (serviceDock.top + serviceDock.bottom) / 2 - y;
      x = mix(x, serviceDock.x, handoff);
      rise = mix(rise, dockY - height / 2, handoff);
      scale = mix(scale, serviceDock.width / specimenSize, handoff);
      plate!.style.setProperty('--obol-service-plate-opacity', String(settle));
      story.update(width / 2 + x, y + height / 2 + rise, specimenSize * scale, width);
      const pose = Math.round(turn * frameCount) % frameCount;
      if (pose !== lastFrame && atlas.complete && atlas.naturalWidth) {
        const sx = pose % frameColumns * frameSize;
        const sy = Math.floor(pose / frameColumns) * frameSize;
        context!.clearRect(0, 0, frameSize, frameSize);
        context!.drawImage(atlas, sx, sy, frameSize, frameSize, 0, 0, frameSize, frameSize);
        lastFrame = pose;
      }

      const style = page!.style;
      style.setProperty('--obol-entrance', String(entrance));
      style.setProperty('--obol-plane-opacity', String(1 - clamp((elapsed - .52) / .43)));
      style.setProperty('--obol-x', x + 'px');
      style.setProperty('--obol-rise', rise + 'px');
      style.setProperty('--obol-scale', String(scale));
      style.setProperty('--obol-object-opacity', String(1 - settle));
      style.setProperty('--fresco-enter', String(muralIn));
      style.setProperty('--fresco-frame', String(pullBack));
      style.setProperty('--fresco-approach', String(approach));
      style.setProperty('--fresco-release', String(release));
      style.setProperty('--fresco-part', String(part));
      style.setProperty('--fresco-contact', String(contact));
      style.setProperty('--fresco-title-first', String(ease((finale - .71) / .14) * (1 - handoff)));
      style.setProperty('--fresco-title-last', String(ease((finale - .76) / .16) * (1 - handoff)));
      style.setProperty('--obol-finish-trace', String(Math.sin(Math.PI * handoff)));
      style.setProperty('--obol-finish-link', finale > .68 && y < end.bottom - stageHeight * .25 ? 'visible' : 'hidden');
    }

    function schedule() {
      if (!frame && !reduced.matches) frame = requestAnimationFrame(draw);
    }
    function resize() {
      if (reduced.matches) return;
      layout = measure();
      story.measure();
      schedule();
    }
    function motionChanged() {
      if (reduced.matches) {
        story.clear();
        return;
      }
      if (!atlas.src) atlas.src = media + 'bronze-turn.webp';
      resize();
    }

    atlas.onload = () => {
      page.classList.add('obol-frames-ready');
      schedule();
    };
    const sizeObserver = new ResizeObserver(resize);
    sizeObserver.observe(page);
    sizeObserver.observe(plate);
    motionChanged();
    document.fonts.ready.then(() => { if (active) resize(); });
    window.addEventListener('scroll', schedule, {passive: true});
    window.addEventListener('resize', resize);
    reduced.addEventListener('change', motionChanged);
    return () => {
      active = false;
      plate.style.removeProperty('--obol-service-plate-opacity');
      story.clear();
      atlas.onload = null;
      sizeObserver.disconnect();
      cancelAnimationFrame(frame);
      window.removeEventListener('scroll', schedule);
      window.removeEventListener('resize', resize);
      reduced.removeEventListener('change', motionChanged);
    };
  }, [root, surface, servicePlate]);
}

export function ObolNav() {
  return <header className="obol-header">
    <div className="obol-header-bar">
      <nav aria-label="主要内容"><a href="/cases">项目案例</a><a href="/#directions">专业专区</a></nav>
      <a className="obol-mark" href="/" aria-label="研创亦行首页"><span>研</span><small>研创亦行</small></a>
      <nav aria-label="服务与咨询"><a href="/#service-process">服务与保障</a><a href="/#contact">联系咨询</a></nav>
    </div>
  </header>;
}

function Layers() {
  return <div aria-hidden="true">
    <div className="obol-plane obol-plane-mid"><img src={media+'scene-mid.webp'} alt=""/></div>
    <div className="obol-plane obol-plane-left"><img src={media+'scene-hero-solder.webp'} alt=""/></div>
    <div className="obol-plane obol-plane-right"><img src={media+'studio-machinist-cutout.webp'} alt=""/></div>
  </div>;
}

function DirectionChapter({zone, flip}: {zone: BusinessZone; flip: boolean}) {
  const {image, alt} = chapterArt[zone.id];
  const titleId = 'obol-direction-' + zone.id;
  return <article
    aria-labelledby={titleId}
    className={flip ? 'obol-narrative-chapter obol-chapter-flip' : 'obol-narrative-chapter'}
    data-zone={zone.id}
  >
    <h3 id={titleId}>{zone.name.replace(/方向$/, '')}</h3>
    <a className="obol-chapter-grid" href={zonePath(zone.id)} aria-label={'进入专业专区：' + zone.name}>
      <figure className="obol-arch-wrap">
        <div className="obol-arch" data-obol-plate><img src={media + image} alt={alt} loading="lazy"/></div>
      </figure>
      <div className="obol-chapter-text">
        <p>{zone.slogan}</p>
        {zone.keywords.length > 0 && <small>{zone.keywords.slice(0, 4).join(' · ')}</small>}
        <span className="obol-link">进入专业专区 <span className="obol-chapter-arrow" aria-hidden="true"/></span>
      </div>
    </a>
  </article>;
}

export function ObolHome({db}: {db: Database}) {
  const root = useRef<HTMLDivElement>(null);
  const surface = useRef<HTMLCanvasElement>(null);
  const servicePlate = useRef<HTMLImageElement>(null);
  useObolSequence(root, surface, servicePlate);

  return <>
    <div className="obol-narrative" ref={root}>
      <Layers/>
      <div className="obol-specimen" aria-hidden="true">
        <img src={flangePoster} alt="" fetchPriority="high"/>
        <canvas ref={surface} width={frameSize} height={frameSize}/>
      </div>
      <section className="obol-screen" id="home-intro" aria-labelledby="obol-title">
        <h1 id="obol-title" className="obol-poster-title"><span>让想法</span><span>成为作品。</span></h1>
        <p className="obol-hero-caption">毕业设计辅导与技术支持</p>
      </section>
      <section className="obol-screen obol-screen-second" aria-labelledby="obol-second">
        <h2 id="obol-second" className="obol-poster-title"><span>从题目出发</span><span>到成果落地。</span></h2>
      </section>
      <section className="obol-narrative-story" id="obol-story" aria-label="研创亦行的设计辅导">
        <div className="obol-story-layout" data-obol-story>
          <div className="obol-story-copy">
            <p>从理解一份任务书开始。先弄清楚<span className="obol-story-emphasis">题目要回答的问题</span>，再把它拆成能在手上实现、能在图纸上讲清楚的步骤。</p>
            <p>一处装配关系、一项测试结果，都是设计的依据。把它们记下来，最后才有一件<span className="obol-story-emphasis">看得见、讲得清</span>的作品。</p>
          </div>
          <div className="obol-story-motion" aria-hidden="true"/>
        </div>
      </section>
      <section className="obol-narrative-chapters" id="directions" aria-labelledby="obol-directions-title">
        <h2 id="obol-directions-title" className="obol-chapters-label">专业专区</h2>
        {homeZones(db.zones).map((zone, index) => <DirectionChapter key={zone.id} zone={zone} flip={index % 2 === 1}/>)}
      </section>
      <ObolFinale/>
    </div>
    <ObolEnding>
      <QuietHomeSections db={db} serviceArtwork={<div className="obol-service-seal" aria-hidden="true">
        <i/><i/>
        <img ref={servicePlate} className="obol-service-plate" src={flangePoster} width="384" height="384" alt=""/>
      </div>}/>
    </ObolEnding>
  </>;
}
