import { lazy, useState, type CSSProperties } from 'react'
import { Layers3, Activity, History, CupSoda } from 'lucide-react'
import type { System } from './catalog'
import './workspace.css'
export type Screen = { tab: number; go: (n: number) => void }
// Each legacy experience can migrate to a standalone entry without changing the launcher.
const modules = {
  plc: [CupSoda, lazy(() => import('./Plant').then((m) => ({ default: m.Plant })))],
} as const
export default function Workspace({ app }: { app: System }) {
  const [tab, go] = useState(0)
  const [Mark, View] = modules[app.id as keyof typeof modules]
  return (
    <div className={'sys sys-' + app.id} style={{ '--accent': app.color } as CSSProperties}>
      <main>
        <aside>
          <strong className="sys-brand">
            <Mark />
            {app.title}
          </strong>
          {app.tabs.map((name, j) => {
            const Icon = [Layers3, Activity, History][j]
            return (
              <button key={j} aria-pressed={tab === j} onClick={() => go(j)}>
                <Icon />
                {name}
              </button>
            )
          })}
          <footer>
            研创亦行 · 模拟环境
            <br />
            本次数据仅在体验期间保留
          </footer>
        </aside>
        <article>
          <div className="sys-content">
            <h1>{app.tabs[tab]}</h1>
            <View tab={tab} go={go} />
          </div>
        </article>
      </main>
    </div>
  )
}
