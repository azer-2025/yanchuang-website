import { preload } from 'react-dom'
import './habitat.css'
import './habitat-skeleton.css'

export function HabitatSkeleton() {
  preload(new URL('./lab/day.webp', import.meta.url).href, { as: 'image', fetchPriority: 'high' })
  return (
    <div className="system-skeleton" data-app="home" role="status" aria-label="正在加载光照实验台">
      <div className="habitat sk-lab" aria-hidden="true" inert>
        <div className="hc-stage">
          <div className="hc-ambient" />
          <div className="hc-frame">
            <div className="hc-photo" data-loading="true" />
          </div>
        </div>
        <header>
          <div className="hc-brand">
            <i />
            <i />
            <span><i /></span>
          </div>
          <div className="hc-menu">
            {[0, 1, 2].map((i) => (
              <button key={i}>
                <i />
                <span><i /></span>
              </button>
            ))}
          </div>
        </header>
        <div className="hc-title">
          <h1><i /></h1>
          <p><i /></p>
        </div>
        <div className="hc-deck">
          <div className="hc-toolbar">
            <div className="hc-presets">
              {[0, 1, 2, 3].map((i) => <button key={i}><i /></button>)}
            </div>
            <span className="hc-status"><i /></span>
            <button className="hc-auto">
              <span />
              <i />
            </button>
          </div>
          <div className="hc-inputs">
            {[0, 1, 2].map((i) => (
              <div className="hc-range" key={i}>
                <span><i /><b><i /></b></span>
                <i />
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  )
}
