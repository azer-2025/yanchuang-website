import {useEffect, useRef, useState, type PointerEvent} from 'react';

const pictures = [
  {name: 'service-brief.webp', alt: '古典学者在现代电脑和项目资料前推敲选题'},
  {name: 'service-draft.webp', alt: '古典画室中的人物研究现代设计图和项目材料'},
  {name: 'service-build.webp', alt: '旧工坊里的工匠使用现代仪器检查硬件'},
  {name: 'service-review.webp', alt: '古典人物核对项目记录与现代屏幕上的成果'},
];

export function ObolServiceGallery({steps}: {steps: readonly (readonly [string, string])[]}) {
  const [active, setActive] = useState(0);
  const board = useRef<HTMLDivElement>(null);
  const artwork = useRef<HTMLElement>(null);
  const selectedAt = useRef<number | null>(null);

  useEffect(() => {
    const element = board.current;
    const picture = artwork.current;
    if (!element || !picture) return;

    const rows = [...element.querySelectorAll('li')];
    const narrow = matchMedia('(max-width: 760px)');
    let frame = 0;
    const readPosition = () => {
      frame = 0;
      const h = window.innerHeight;
      const rect = element.getBoundingClientRect();
      if (rect.top > h || rect.bottom < 0) return;
      if (selectedAt.current !== null && Math.abs(scrollY - selectedAt.current) < 14) return;
      selectedAt.current = null;
      const readingLine = narrow.matches ? Math.min(picture.getBoundingClientRect().bottom + 40, h * .77) : h * .58;
      let index = 0;
      for (const [step, row] of rows.entries()) {
        if (row.getBoundingClientRect().top + 36 > readingLine) break;
        index = step;
      }
      setActive(index);
    };

    const schedule = () => {
      if (!frame) frame = requestAnimationFrame(readPosition);
    };
    schedule();
    window.addEventListener('scroll', schedule, {passive: true});
    window.addEventListener('resize', schedule);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener('scroll', schedule);
      window.removeEventListener('resize', schedule);
    };
  }, []);

  function select(index: number) {
    selectedAt.current = scrollY;
    setActive(index);
  }

  function moveView(event: PointerEvent<HTMLElement>) {
    if (event.pointerType !== 'mouse') return;
    const element = event.currentTarget;
    const box = element.getBoundingClientRect();
    element.style.setProperty('--service-pan-x', `${((event.clientX - box.left) / box.width - .5) * 15}px`);
    element.style.setProperty('--service-pan-y', `${((event.clientY - box.top) / box.height - .5) * 12}px`);
  }

  return <div className="obol-service-gallery" ref={board}>
    <figure className="obol-service-gallery-art" id="service-illustration" ref={artwork}
      onPointerMove={moveView} onPointerLeave={event => {
        event.currentTarget.style.removeProperty('--service-pan-x');
        event.currentTarget.style.removeProperty('--service-pan-y');
      }}>
      <div className="obol-service-gallery-frame">
        {pictures.map(({name, alt}, index) => <div className="obol-service-gallery-slide" key={name}
          data-current={index === active} aria-hidden={index !== active}>
          <img src={'/media/obol/' + name} alt={alt} loading="lazy" decoding="async"/>
        </div>)}
      </div>
      <figcaption aria-hidden="true">{steps[active][0]}</figcaption>
    </figure>
    <ol className="obol-service-steps">
      {steps.map(([title, description], index) => <li key={title} data-current={index === active}>
        <h4><button type="button" aria-pressed={index === active} aria-controls="service-illustration" onClick={() => select(index)}>
          <span aria-hidden="true">{String(index + 1).padStart(2, '0')}</span>{title}
        </button></h4>
        <p>{description}</p>
      </li>)}
    </ol>
  </div>;
}
