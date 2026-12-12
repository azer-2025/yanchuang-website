import {useEffect, useRef, useState} from 'react';
import {ArrowUp, LayoutGrid, Mail, Pause, Play} from 'lucide-react';
import './sea-footer.css';

const footerVideo = '/media/footer/signal-scene.mp4';
const actionClass = 'signal-footer-action w-[14vw] sm:w-[14.375rem] md:w-[10.78125rem] lg:w-[16.77rem] h-[44px] sm:h-[3.5rem] md:h-[2.625rem] lg:h-[4.09rem] min-w-[3.5rem] sm:min-w-[8rem] md:min-w-[6rem] lg:min-w-[9.33rem] flex items-center justify-center hover:bg-white/10 transition-colors';
const iconClass = 'w-[16px] h-[16px] sm:w-[1.25rem] sm:h-[1.25rem] md:w-[0.9375rem] md:h-[0.9375rem] lg:w-[1.46rem] lg:h-[1.46rem] text-cream';

export function SeaFooter() {
  const video = useRef<HTMLVideoElement>(null);
  const userPaused = useRef(false);
  const [playing, setPlaying] = useState(false);
  const [videoFailed, setVideoFailed] = useState(false);

  useEffect(() => {
    const media = video.current;
    if (!media) return;
    const motion = window.matchMedia('(prefers-reduced-motion: reduce)');
    let visible = false;
    const syncPlayback = () => {
      if (visible && !document.hidden && !motion.matches && !userPaused.current) {
        void media.play().catch(() => setPlaying(false));
      } else {
        media.pause();
      }
    };
    const observer = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      syncPlayback();
    }, {threshold: 0.05});
    observer.observe(media);
    syncPlayback();
    motion.addEventListener('change', syncPlayback);
    document.addEventListener('visibilitychange', syncPlayback);
    media.addEventListener('loadeddata', syncPlayback);
    return () => {
      observer.disconnect();
      motion.removeEventListener('change', syncPlayback);
      document.removeEventListener('visibilitychange', syncPlayback);
      media.removeEventListener('loadeddata', syncPlayback);
      media.pause();
    };
  }, []);

  function togglePlayback() {
    const media = video.current;
    if (!media) return;
    if (media.paused) {
      userPaused.current = false;
      void media.play().catch(() => setPlaying(false));
    } else {
      userPaused.current = true;
      media.pause();
    }
  }

  function backToTop() {
    window.scrollTo({top: 0, behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth'});
  }

  return <footer className="signal-footer" id="site-footer">
    <section className="relative overflow-hidden" aria-labelledby="signal-footer-title">
      <div className="signal-footer-scene relative w-full">
        <video ref={video} className="signal-footer-video w-full h-auto block"
          autoPlay loop muted playsInline preload="metadata" width="1784" height="1160" aria-hidden="true"
          onPlay={() => setPlaying(true)} onPause={() => setPlaying(false)} onError={() => setVideoFailed(true)}>
          <source src={footerVideo} type="video/mp4" onError={() => setVideoFailed(true)}/>
        </video>
        <div className="signal-footer-overlay absolute inset-0 max-w-[1831px] mx-auto px-4 sm:px-6 md:px-8 flex items-start pt-12 sm:pt-16 md:pt-20 lg:pt-20">
          <div className="w-full flex flex-col gap-16 sm:gap-24">
            <div className="flex justify-end lg:pr-[20%] lg:pl-[15%] relative">
              <div className="text-left max-w-[600px] relative" lang="en">
                <h2 id="signal-footer-title" className="signal-footer-heading font-heading text-cream text-[16px] sm:text-[20px] md:text-[30px] lg:text-[60px] font-normal uppercase leading-[1.05] sm:leading-[1] md:leading-[1]">
                  <span className="inline-block mb-4 sm:mb-6 md:mb-8 lg:mb-12">JOIN US.</span><br/>
                  REVEAL WHAT&apos;S HIDDEN.<br/>
                  DEFINE WHAT&apos;S NEXT.<br/>
                  FOLLOW THE SIGNAL.
                </h2>
                <span className="signal-footer-accent font-heading text-[17px] sm:text-[24px] md:text-[34px] lg:text-[68px] font-normal normal-case absolute top-[8px] sm:top-[11px] md:top-[18px] lg:top-[37px] left-0">Go beyond</span>
              </div>
            </div>
            <nav className="absolute left-[8%] bottom-[12%] sm:bottom-[14%] md:bottom-[16%] lg:bottom-[18%] xl:bottom-[20%]" aria-label="页脚快捷操作">
              <div className="liquid-glass rounded-[0.5rem] sm:rounded-[1.25rem] p-[0.25rem] sm:p-[0.75rem] md:p-[0.5625rem] lg:p-[0.98rem] w-fit flex flex-col gap-[0.0625rem] sm:gap-[0.125rem] md:gap-[0.09375rem] lg:gap-[0.16rem]">
                <a className={actionClass + ' signal-footer-divider'} href="/#contact" aria-label="联系咨询" title="联系咨询"><Mail className={iconClass} aria-hidden="true"/></a>
                <a className={actionClass + ' signal-footer-divider'} href="/cases" aria-label="浏览项目案例" title="浏览项目案例"><LayoutGrid className={iconClass} aria-hidden="true"/></a>
                <button className={actionClass} type="button" onClick={backToTop} aria-label="回到顶部" title="回到顶部"><ArrowUp className={iconClass} aria-hidden="true"/></button>
              </div>
            </nav>
          </div>
        </div>
        {!videoFailed && <button className="signal-footer-playback" type="button" onClick={togglePlayback} aria-label={playing ? '暂停页脚视频' : '播放页脚视频'} title={playing ? '暂停背景视频' : '播放背景视频'}>
          {playing ? <Pause size={14} aria-hidden="true"/> : <Play size={14} aria-hidden="true"/>}
        </button>}
      </div>
    </section>
  </footer>;
}
