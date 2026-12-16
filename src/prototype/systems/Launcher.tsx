import { SystemSkeleton } from './Skeleton'
import { lazy, Suspense, useState, type ComponentType } from 'react'
import { ArrowLeft, CircleHelp, RotateCcw, Ellipsis, X } from 'lucide-react'
import { SiteBoundary } from '../../siteStatus'
import type { System } from './catalog'
const modules: Partial<Record<string, ComponentType<{ app: System }>>> = {
  plc: lazy(() => import('../../experiences/drink/Blend')),
  arm: lazy(() => import('../../experiences/arm/Studio')),
  home: lazy(() => import('../../experiences/habitat/Habitat')),
  park: lazy(() => import('../../experiences/park-vision/ParkVision')),
  route: lazy(() => import('../../experiences/swift-route/SwiftRoute')),
  show: lazy(() => import('../../experiences/sound-wave/SoundWave')),
  jobs: lazy(() => import('../../experiences/career-lens/CareerLens')),
}
const legacy = lazy(() => import('./Workspace'))
export function Launcher({ app, exit }: { app: System; exit: () => void }) {
  const [version, reset] = useState(0)
  const [menu, open] = useState(false),
    [help, show] = useState(false)
  const Product = modules[app.id] ?? legacy
  return (
    <>
      <SiteBoundary
        key={version}
        fallback={() => (
          <div className="system-fail">
            系统加载失败，请退出后刷新页面。<button onClick={exit}>退出体验</button>
          </div>
        )}
      >
        <Suspense fallback={<SystemSkeleton id={app.id}/>}>
          <Product app={app} />
        </Suspense>
      </SiteBoundary>
      <div
        className="system-dock"
        onBlur={(e) => {
          if (!e.currentTarget.contains(e.relatedTarget)) {
            open(false)
            show(false)
          }
        }}
      >
        {help && (
          <div className="system-help">
            <strong>{app.title}</strong>
            <p>{app.summary}</p>体验数据仅在本次会话中保留，重置或退出后清空。
          </div>
        )}
        <button aria-label="退出体验" title="返回官网" onClick={exit}>
          <ArrowLeft />
          <span>返回官网</span>
        </button>
        {menu && (
          <>
            <button
              aria-label="重置体验"
              title="重置体验"
              onClick={() => {
                if (confirm('恢复初始样本并清空本次操作？')) reset((v) => v + 1)
              }}
            >
              <RotateCcw />
            </button>
            <button aria-label="体验帮助" aria-expanded={help} onClick={() => show(!help)}>
              <CircleHelp />
            </button>
          </>
        )}
        <button
          aria-label="体验工具"
          aria-expanded={menu}
          onClick={() => {
            open(!menu)
            show(false)
          }}
        >
          {menu ? <X /> : <Ellipsis />}
        </button>
      </div>
    </>
  )
}
