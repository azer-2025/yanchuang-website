import {useEffect, useRef, useState} from 'react';
import {oceanClips, oceanFilmTime, oceanMedia, oceanPhase, oceanProgress, oceanSeekTime} from './oceanMedia';
import {OceanReferenceControls} from './OceanReferenceControls';

const reducedMotionQuery = '(prefers-reduced-motion: reduce)';
const seekTolerance = 1 / 60;

export function OceanScene({title,subtitle}:{title?:string;subtitle?:string}={}) {
  const section = useRef<HTMLElement>(null);
  const scene = useRef<HTMLDivElement>(null);
  const underwaterPoster = useRef<HTMLImageElement>(null);
  const surfaceVideo = useRef<HTMLVideoElement>(null);
  const diveVideo = useRef<HTMLVideoElement>(null);
  const underwaterVideo = useRef<HTMLVideoElement>(null);
  const filmDialog = useRef<HTMLDialogElement>(null);
  const userPaused = useRef(false);
  const sync = useRef<() => void>(() => {});
  const [paused, setPaused] = useState(false);
  const [canAnimate, setCanAnimate] = useState(false);
  const [reduced, setReduced] = useState(() => matchMedia(reducedMotionQuery).matches);
  const [filmOpen, setFilmOpen] = useState(false);
  const [phase, setPhase] = useState<ReturnType<typeof oceanPhase>>('surface');

  useEffect(() => {
    const opening = section.current;
    const view = scene.current;
    const surface = surfaceVideo.current;
    const dive = diveVideo.current;
    const underwater = underwaterVideo.current;
    if (!opening || !view || !surface || !dive || !underwater) return;

    const preference = matchMedia(reducedMotionQuery);
    const orientation = matchMedia('(orientation: portrait)');
    let sources = oceanClips(orientation.matches);
    const clips = {surface, dive, underwater};
    const videos = Object.values(clips);
    const pendingPlay = new Set<HTMLVideoElement>();
    let visible = false;
    let disposed = false;
    let frame = 0;
    let start = 0;
    let distance = 1;
    let end = 0;
    let progress = 0;
    let current: HTMLVideoElement | undefined;

    const suspended = () => !visible || document.hidden || preference.matches || filmDialog.current?.open;
    const frameReady = (clip: HTMLVideoElement) =>
      !clip.error && !clip.seeking && clip.readyState >= HTMLMediaElement.HAVE_CURRENT_DATA;
    const show = (clip?: HTMLVideoElement) => {
      if (clip === current) return;
      if (current) delete current.dataset.oceanLayer;
      if (clip) clip.dataset.oceanLayer = 'current';
      current = clip;
    };
    const pauseExcept = (active?: HTMLVideoElement) => {
      for (const clip of videos) {
        if (clip !== active && !clip.paused) clip.pause();
      }
    };
    const play = (clip: HTMLVideoElement) => {
      if (!clip.paused || pendingPlay.has(clip)) return;
      pendingPlay.add(clip);
      void clip.play().catch((error: unknown) => {
        if (!disposed && error instanceof DOMException && error.name === 'NotAllowedError') {
          userPaused.current = true;
          setPaused(true);
        }
      }).finally(() => pendingPlay.delete(clip));
    };

    const prepare = (phase: keyof typeof clips) => {
      const clip = clips[phase];
      if (!clip.hasAttribute('src')) {
        clip.preload = 'auto';
        clip.src = sources[phase];
      }
    };
    const updateMedia = () => {
      const poster = underwaterPoster.current;
      if (visible && progress > 0 && poster && !poster.hasAttribute('src')) {
        poster.src = oceanMedia.underwaterPoster;
      }
      if (suspended()) {
        pauseExcept();
        if (preference.matches) show();
        return;
      }

      const phase = oceanPhase(progress);
      const clip = clips[phase];
      prepare(phase);
      // Use the lead-in before each cut to buffer the next clip, in either direction.
      if (phase === 'surface' && progress > 0) prepare('dive');
      if (phase === 'underwater' && progress < .86) prepare('dive');
      if (phase === 'dive') {
        if (progress >= .5) prepare('underwater');
        else prepare('surface');
        pauseExcept();
        if (dive.error || !Number.isFinite(dive.duration)) {
          show();
          return;
        }
        if (dive.seeking) return;
        const target = oceanSeekTime(progress);
        if (Math.abs(dive.currentTime - target) >= seekTolerance) {
          dive.currentTime = target;
          return;
        }
        if (frameReady(dive)) show(dive);
        return;
      }

      pauseExcept(userPaused.current ? undefined : clip);
      if (frameReady(clip)) {
        show(clip);
        if (!userPaused.current) play(clip);
      } else if (clip.error || current !== clip) {
        // Never leave the opposite phase over the poster while buffering.
        show();
      }
    };
    sync.current = updateMedia;

    const draw = () => {
      frame = 0;
      if (!visible || scrollY >= end) {
        pauseExcept();
        return;
      }
      progress = oceanProgress(scrollY, start, distance);
      const next = oceanPhase(progress);
      const sourceTime = oceanFilmTime(progress);
      const hasDive = !preference.matches && !dive.error && dive.readyState >= HTMLMediaElement.HAVE_METADATA;
      view.dataset.water = String(sourceTime >= 7.85);
      const copyOpacity = Math.min(1, Math.max(0, (7.85 - sourceTime) / 1.15, (sourceTime - 8.1) / 1.5));
      view.style.setProperty('--ocean-copy-visibility', String(hasDive ? copyOpacity : 1));
      setPhase(next);
      updateMedia();
    };
    const queue = () => {
      if (visible && !frame) frame = requestAnimationFrame(draw);
    };
    const measure = () => {
      start = opening.getBoundingClientRect().top + scrollY;
      end = start + opening.offsetHeight;
      distance = opening.offsetHeight - view.offsetHeight;
      queue();
    };
    const onMediaChange = () => {
      setCanAnimate(frameReady(surface) || frameReady(underwater));
      queue();
    };
    const onSeeked = () => {
      // During rapid scrolling, hold the latest decoded source frame while the next seek catches up.
      if (!suspended() && oceanPhase(progress) === 'dive' && frameReady(dive)) show(dive);
      queue();
    };
    const changePreference = () => {
      setReduced(preference.matches);
      measure();
    };

    const changeOrientation = () => {
      sources = oceanClips(orientation.matches);
      show();
      pauseExcept();
      for (const clip of videos) {
        if (!clip.hasAttribute('src')) continue;
        clip.removeAttribute('src');
        clip.load();
      }
      onMediaChange();
    };
    const observer = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      if (visible) queue();
      else pauseExcept();
    });
    const resizeObserver = new ResizeObserver(measure);
    observer.observe(view);
    resizeObserver.observe(view);
    for (const clip of videos) {
      clip.addEventListener('loadeddata', onMediaChange);
      clip.addEventListener('error', onMediaChange);
    }
    dive.addEventListener('seeked', onSeeked);
    orientation.addEventListener('change', changeOrientation);
    preference.addEventListener('change', changePreference);
    document.addEventListener('visibilitychange', updateMedia);
    addEventListener('scroll', queue, {passive: true});
    measure();
    onMediaChange();

    return () => {
      disposed = true;
      sync.current = () => {};
      observer.disconnect();
      resizeObserver.disconnect();
      cancelAnimationFrame(frame);
      for (const clip of videos) {
        clip.removeEventListener('loadeddata', onMediaChange);
        clip.removeEventListener('error', onMediaChange);
      }
      dive.removeEventListener('seeked', onSeeked);
      orientation.removeEventListener('change', changeOrientation);
      preference.removeEventListener('change', changePreference);
      document.removeEventListener('visibilitychange', updateMedia);
      removeEventListener('scroll', queue);
      pauseExcept();
      show();
    };
  }, []);

  const toggle = () => {
    userPaused.current = !userPaused.current;
    setPaused(userPaused.current);
    sync.current();
  };
  const goToDepth = (depth: number) => {
    const opening = section.current;
    const viewport = scene.current;
    if (!opening || !viewport) return;
    const start = opening.getBoundingClientRect().top + scrollY;
    scrollTo({
      top: start + (opening.offsetHeight - viewport.offsetHeight) * depth,
      behavior: reduced ? 'instant' : 'smooth',
    });
  };
  const openFilm = () => {
    filmDialog.current?.showModal();
    setFilmOpen(true);
    sync.current();
  };
  const closeFilm = () => {
    setFilmOpen(false);
    sync.current();
  };

  return <section className="ocean-reference" id="home-intro" ref={section} aria-labelledby="reference-title">
    <div className="ocean-reference-view" ref={scene} data-phase={phase}>
      <div className="ocean-reference-frame">
        <div className="ocean-reference-media" aria-hidden="true">
          <img className="ocean-reference-surface" src={oceanMedia.surfacePoster}
            width={oceanMedia.width} height={oceanMedia.height} fetchPriority="high" alt=""/>
          <img className="ocean-reference-underwater" ref={underwaterPoster}
            width={oceanMedia.width} height={oceanMedia.height} alt=""/>
          <video ref={surfaceVideo} className="ocean-reference-surface-video"
            preload="none" muted playsInline loop/>
          <video ref={diveVideo} className="ocean-reference-dive-video"
            preload="none" muted playsInline/>
          <video ref={underwaterVideo} className="ocean-reference-underwater-video"
            preload="none" muted playsInline loop/>
        </div>
      </div>
      <OceanReferenceControls title={title} subtitle={subtitle}
        underwater={phase === 'underwater'}
        paused={paused}
        canPause={canAnimate && !reduced}
        onSurface={() => goToDepth(0)}
        onDive={() => goToDepth(.86)}
        onToggle={toggle}
        onWatch={openFilm}
      />
    </div>
    <div className="ocean-mist-transition" aria-hidden="true"/>
    <dialog className="ocean-reference-dialog" aria-label="海洋演示影像" ref={filmDialog} onClose={closeFilm}>
      <button type="button" onClick={() => filmDialog.current?.close()} autoFocus>关闭</button>
      {filmOpen && <video controls autoPlay playsInline src={oceanMedia.referenceFilm}
        poster={oceanMedia.referencePoster} aria-label="海洋参考影像"/>}
    </dialog>
  </section>;
}
