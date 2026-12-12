const art = '/media/obol/finale-';

export function ObolFinale() {
  return <section className="obol-finish" id="finale" data-obol-finish aria-labelledby="obol-finish-title">
    <div className="obol-finish-stage">
      <div className="obol-finish-trace" aria-hidden="true"/>
      <figure className="obol-fresco" aria-label="两只壁画中的手伸向青铜法兰，右手佩戴带有刻度的测量腕具">
        <div className="obol-fresco-mat" aria-hidden="true">
          <div className="obol-fresco-panel"><img src={art + 'fresco.webp'} alt="" width="1920" height="880" loading="lazy" decoding="async"/></div>
          <div className="obol-fresco-panel"><img src={art + 'fresco.webp'} alt="" width="1920" height="880" loading="lazy" decoding="async"/></div>
        </div>
        <div className="obol-fresco-gauge" aria-hidden="true"><i/><i/></div>
        <div className="obol-fresco-hands" aria-hidden="true">
          <img className="obol-fresco-hand obol-fresco-hand-left" src={art + 'hand-left.webp'} alt="" width="1090" height="359" loading="lazy" decoding="async"/>
          <img className="obol-fresco-hand obol-fresco-hand-right" src={art + 'hand-right.webp'} alt="" width="1090" height="528" loading="lazy" decoding="async"/>
        </div>
      </figure>
      <h2 id="obol-finish-title" className="obol-poster-title"><span>看得见。</span><span>讲得清。</span></h2>
      <a className="obol-link" href="#service-process">查看服务与保障 <span aria-hidden="true">↓</span></a>
    </div>
  </section>;
}
