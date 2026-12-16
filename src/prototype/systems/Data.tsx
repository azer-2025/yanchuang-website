import { useEffect, useState } from 'react'
import type { Screen } from './Workspace'
import { Stats } from './Stats'
type Point = [number, number]
const depot: Point = [280, 180]
const distance = (a: Point, b: Point) => Math.hypot(a[0] - b[0], a[1] - b[1])
const lengthOf = (points: Point[]) => points.reduce((n, p, i) => n + distance(p, points[i - 1] || depot), 0)
function colony(points: Point[]) {
  const nodes = [depot, ...points],
    trail = nodes.map(() => nodes.map(() => 1))
  let best = points
  return Array.from({ length: 32 }, () => {
    const ants = Array.from({ length: 18 }, () => {
      let a = 0
      const left = points.map((_, i) => i + 1),
        path = [0]
      while (left.length) {
        const weights = left.map((i) => trail[a][i] / Math.max(1, distance(nodes[a], nodes[i])) ** 2)
        let r = Math.random() * weights.reduce((s, v) => s + v, 0)
        a = left.splice(
          Math.max(
            0,
            weights.findIndex((w) => (r -= w) <= 0),
          ),
          1,
        )[0]
        path.push(a)
      }
      const route = path.slice(1).map((i) => nodes[i]),
        d = lengthOf(route)
      if (d < lengthOf(best)) best = route
      return { path, d }
    })
    trail.forEach((row) => row.forEach((v, i) => (row[i] = v * 0.8)))
    for (const { path, d } of ants)
      path.slice(1).forEach((v, i) => (trail[path[i]][v] += 100 / Math.max(1, d)))
    return best
  })
}
export function Dispatch({ tab, go }: Screen) {
  const [orders, set] = useState<Point[]>([
    [80, 80],
    [460, 290],
    [177, 266],
    [489, 93],
    [88, 218],
    [395, 164],
  ])
  const [steps, plan] = useState<Point[][]>([]),
    [tick, step] = useState(0),
    [rider, assign] = useState('林远'),
    [logs, log] = useState<string[]>([])
  const running = tick < steps.length,
    route = steps[tick - 1] || orders
  useEffect(() => {
    if (running) {
      const t = setTimeout(() => step(tick + 1), 75)
      return () => clearTimeout(t)
    }
  }, [tick, running])
  function change(next: Point[]) {
    set(next)
    plan([])
    step(0)
  }
  const km = (lengthOf(route) / 100).toFixed(2)
  return (
    <>
      <Stats
        items={[
          ['本轮订单', orders.length],
          ['路线长度', km + ' km'],
          ['已完成批次', logs.length],
        ]}
      />
      {tab === 2 ? (
        <section>
          <h2>已送达</h2>
          {logs.length ? logs.map((v, i) => <p key={i}>{v}</p>) : '暂无配送记录'}
          <button onClick={() => go(0)}>返回地图</button>
        </section>
      ) : (
        <>
          <div className="tools">
            <select aria-label="指派骑手" value={rider} onChange={(e) => assign(e.target.value)}>
              <option>林远</option>
              <option>陈星</option>
              <option>许诺</option>
            </select>
            <button
              disabled={orders.length >= 20 || running}
              onClick={() => change([...orders, [35 + Math.random() * 490, 35 + Math.random() * 270]])}
            >
              ＋ 添加订单
            </button>
          </div>
          {tab === 0 ? (
            <div className="split">
              <section>
                <h2>城市配送网络</h2>
                <svg
                  viewBox="0 0 560 340"
                  className="stage"
                  style={{ cursor: 'crosshair' }}
                  onClick={(e) => {
                    if (running || orders.length >= 20) return
                    const r = e.currentTarget.getBoundingClientRect()
                    change([
                      ...orders,
                      [((e.clientX - r.left) * 560) / r.width, ((e.clientY - r.top) * 340) / r.height],
                    ])
                  }}
                >
                  <defs>
                    <pattern
                      id="roads"
                      width="84"
                      height="63"
                      patternUnits="userSpaceOnUse"
                      patternTransform="rotate(17)"
                    >
                      <rect width="84" height="63" fill="white" />
                      <rect width="78" height="57" rx="6" fill="#dbe6e8" />
                      <rect width="36" height="57" rx="5" fill="#c9e3d6" />
                    </pattern>
                  </defs>
                  <rect width="560" height="340" fill="url(#roads)" />
                  <path d="M200 -30Q100 90 300 130T390 360" stroke="#99d2f2" strokeWidth="35" fill="none" />
                  <polyline
                    fill="none"
                    stroke="#008574"
                    strokeWidth="4"
                    strokeLinejoin="round"
                    points={[depot, ...route].join(' ')}
                    strokeDasharray={tick ? '' : '6 5'}
                  />
                  {[depot, ...route].map(([x, y], i) => (
                    <g key={i}>
                      <circle
                        cx={x}
                        cy={y}
                        r={16}
                        fill={i ? '#007c71' : '#172e4a'}
                        stroke="white"
                        strokeWidth="2"
                      />
                      <text x={x} y={y + 5} textAnchor="middle" fill="white">
                        {i || '站'}
                      </text>
                    </g>
                  ))}
                </svg>
                <small>点击地图添加订单 · 最多 20 单 · 按直线距离模拟</small>
              </section>
              <section>
                <h2>蚁群路径规划</h2>
                <p>骑手 {rider} · 每轮 18 只蚂蚁</p>
                <b>原始里程 {(lengthOf(orders) / 100).toFixed(2)} km</b>
                <div className="track">
                  <i style={{ width: (tick / 32) * 100 + '%' }} />
                </div>
                <p>
                  迭代 {tick} / 32 · 节省 {((lengthOf(orders) - lengthOf(route)) / 100).toFixed(2)} km
                </p>
                <button
                  className="primary"
                  disabled={running || orders.length < 2}
                  onClick={() => {
                    plan(colony(orders))
                    step(0)
                  }}
                >
                  优化路线
                </button>
                <button
                  disabled={running || !orders.length}
                  onClick={() => {
                    log([
                      rider +
                        ' · ' +
                        orders.length +
                        ' 单 · ' +
                        km +
                        ' km · ' +
                        new Date().toLocaleTimeString(),
                      ...logs,
                    ])
                    change([])
                    go(2)
                  }}
                >
                  模拟完成配送
                </button>
              </section>
            </div>
          ) : (
            <section>
              {route.map((p, i) => (
                <div className="row entry" key={i}>
                  第 {i + 1} 站 · 订单 {orders.indexOf(p) + 1}
                  <span>{rider}</span>
                  <button disabled={running} onClick={() => change(orders.filter((x) => x !== p))}>
                    移除
                  </button>
                </div>
              ))}
              <button onClick={() => go(0)}>前往调度地图</button>
            </section>
          )}
        </>
      )}
    </>
  )
}
