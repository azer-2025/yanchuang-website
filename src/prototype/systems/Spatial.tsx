import { lazy, Suspense, useEffect, useRef, useState } from 'react'
import type { Screen } from './Workspace'
const Scene = lazy(() => import('./Scene').then((m) => ({ default: m.Scene })))
const initial = [-25, 34, -86, 24, -42, 25]
export function Robot({ tab, go }: Screen) {
  const [v, set] = useState(initial),
    [points, save] = useState([initial, [40, 12, -49, 55, -63, 90], [-32, -35, 82, 37, 29, 80]]),
    [logs, log] = useState<string[]>([]),
    [playing, play] = useState(false)
  useEffect(() => {
    if (!playing) return
    let id = 0
    const start = performance.now(),
      path = [v, ...points]
    function frame(now: number) {
      const t = Math.max(0, (now - start) / 1200),
        i = Math.floor(t)
      if (i >= points.length) {
        set(points[points.length - 1])
        play(false)
        log([new Date().toLocaleTimeString() + ' · ' + points.length + ' 个姿态 · 完成', ...logs])
        return
      }
      const k = (1 - Math.cos((t - i) * Math.PI)) / 2
      set(path[i].map((a, j) => Math.round(a + (path[i + 1][j] - a) * k)))
      id = requestAnimationFrame(frame)
    }
    id = requestAnimationFrame(frame)
    return () => cancelAnimationFrame(id)
  }, [playing])
  return (
    <div className="split">
      <Suspense fallback={<section>加载模型…</section>}>
        <Scene arm values={v} />
      </Suspense>
      <section>
        <div className="row">
          <h2>六轴运动仿真</h2>
          <button className="primary" disabled={!points.length} onClick={() => play(!playing)}>
            {playing ? '停止' : '运行轨迹'}
          </button>
        </div>
        {tab === 0 ? (
          <>
            <Controls
              labels={['J1 底座', 'J2 肩部', 'J3 肘部', 'J4 腕旋', 'J5 腕俯', 'J6 末端']}
              v={v}
              set={(n) => {
                play(false)
                set(n)
              }}
              min={-120}
              max={120}
            />
            <div className="tools">
              <button
                disabled={playing}
                onClick={() => {
                  save([...points, v])
                  go(1)
                }}
              >
                保存姿态
              </button>
              <button disabled={playing} onClick={() => set(initial)}>
                复位
              </button>
            </div>
          </>
        ) : tab === 1 ? (
          <>
            {points.map((p, i) => (
              <div className="row" key={i}>
                <button disabled={playing} onClick={() => set(p)}>
                  姿态 {i + 1}
                </button>
                <button disabled={playing} onClick={() => save(points.filter((_, k) => k !== i))}>
                  删除
                </button>
              </div>
            ))}
            <button onClick={() => go(0)}>添加姿态</button>
          </>
        ) : logs.length ? (
          logs.map((x, i) => <p key={i}>{x}</p>)
        ) : (
          '暂无完成的运动'
        )}
      </section>
    </div>
  )
}
function Controls({
  labels,
  v,
  set,
  min = 0,
  max = 100,
}: {
  labels: string[]
  v: number[]
  set: (v: number[]) => void
  min?: number
  max?: number
}) {
  return (
    <>
      {labels.map((l, i) => (
        <label key={l}>
          {l} · {v[i]}
          {min < 0 ? '°' : '%'}
          <input
            type="range"
            min={min}
            max={max}
            value={v[i]}
            onChange={(e) => set(v.map((x, j) => (j === i ? +e.target.value : x)))}
          />
        </label>
      ))}
    </>
  )
}
