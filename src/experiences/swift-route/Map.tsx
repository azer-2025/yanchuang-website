import { useRef, useMemo, useLayoutEffect, useState, useEffect, memo } from 'react'
import { Bike, Store as Shop, Plus, Minus, LocateFixed, Layers, MapPin } from 'lucide-react'
import { type District, type Point, type Trip, position } from './routing'
import type { Rider, Store } from './model'
const landmark: [number, number, string][] = [
  [4480, 4400, '人民广场'],
  [6090, 3340, '外 滩'],
  [2180, 4650, '上海展览中心'],
  [4300, 5800, '新天地'],
  [5200, 4750, '黄 浦 区'],
  [6200, 4920, '豫园'],
  [3120, 3630, '静安雕塑公园'],
  [6940, 3550, '东方明珠'],
  [5010, 2710, '苏 州 河'],
  [6560, 4200, '黄 浦 江'],
  [4700, 3150, '南京路步行街'],
]
function paths(lines: Point[][]) {
  const p = new Path2D()
  for (const line of lines) {
    p.moveTo(...line[0])
    for (let k = 1; k < line.length; k++) p.lineTo(...line[k])
  }
  return p
}
type Camera = { x: number; y: number; scale: number; w: number; h: number }
const Base = memo(function Base({ data, view, dim }: { data: District; view: Camera; dim: boolean }) {
  const ref = useRef<HTMLCanvasElement>(null)
  const map = useMemo(
    () => ({
      roads: data.roads.map(paths),
      parks: paths(data.parks),
      water: paths(data.water),
      blocks: paths(data.blocks),
    }),
    [data],
  )
  useLayoutEffect(() => {
    const { x, y, scale: s, w, h } = view
    const c = ref.current!,
      g = c.getContext('2d')!,
      d = Math.min(devicePixelRatio, 2)
    c.width = w * d
    c.height = h * d
    g.setTransform(d, 0, 0, d, 0, 0)
    g.fillStyle = dim ? '#17262f' : '#e9edf0'
    g.fillRect(0, 0, w, h)
    g.save()
    g.translate(x, y)
    g.scale(s, s)
    function fill(p: Path2D, color: string) {
      g.fillStyle = color
      g.fill(p, 'evenodd')
    }
    fill(map.blocks, dim ? '#20303b' : '#e1e6ea')
    fill(map.parks, dim ? '#224539' : '#bbe4bf')
    fill(map.water, dim ? '#143957' : '#98d5f5')
    g.lineJoin = 'round'
    g.lineCap = 'round'
    for (const i of [4, 0, 1, 2, 3]) {
      const width = [4.8, 7.5, 10, 8, 2][i] * Math.max(0.8, Math.sqrt(s / 0.33))
      if (i !== 4) {
        g.strokeStyle = dim ? '#15242c' : '#d4dce1'
        g.lineWidth = (width + 1.8) / s
        g.stroke(map.roads[i])
      }
      g.lineWidth = width / s
      g.strokeStyle = dim
        ? ['#324756', '#455969', '#586875', '#685f48', '#2b3b46'][i]
        : ['#fff', '#fff', '#fffdf8', '#ffe6aa', '#f6f8fa'][i]
      g.stroke(map.roads[i])
    }
    g.restore()
    const occupied: number[][] = []
    function label(a: number, b: number, name: string, angle: number, major: boolean) {
      const px = x + a * s,
        py = y + b * s
      if (px < -40 || py < -5 || px > w + 40 || py > h + 5) return
      const sz = major ? 14 : 11
      const radius = sz * name.length * 0.5
      if (occupied.some(([u, v, r]) => Math.abs(u - px) < r + radius + 22 && Math.abs(v - py) < 32)) return
      occupied.push([px, py, radius])
      g.save()
      g.translate(px, py)
      g.rotate((angle * Math.PI) / 180)
      g.textAlign = 'center'
      g.textBaseline = 'middle'
      g.font = (major ? 'bold ' : '') + sz + 'px "Microsoft YaHei",sans-serif'
      g.strokeStyle = dim ? '#203039' : '#ffffffde'
      g.lineWidth = 3
      g.strokeText(name, 0, 0)
      g.fillStyle = dim ? '#b1c5ce' : major ? '#53677c' : '#88949c'
      g.fillText(name, 0, 0)
      g.restore()
    }
    landmark.forEach(([a, b, n]) => label(a, b, n, 0, true))
    for (const [a, b, n, t, k, l] of data.labels) if (l * s > 74 && (s > 0.34 || k)) label(a, b, n, t, false)
  }, [data, map, view, dim])
  return <canvas ref={ref} />
})
export function MapView({
  data,
  trip,
  meters,
  rider,
  riders,
  stores,
  onPick,
  picking,
  onRider,
  onOrder,
  focus,
  dark,
  showStores,
}: {
  data: District
  trip: Trip
  meters: number
  rider: Rider
  riders: Rider[]
  stores: Store[]
  onPick: (p: Point) => void
  picking: boolean
  onRider: (n: number) => void
  onOrder: (n: number) => void
  focus?: Point
  dark: boolean
  showStores: boolean
}) {
  const ref = useRef<HTMLDivElement>(null),
    drag = useRef<{ x: number; y: number; origin: Point } | undefined>(undefined)
  const [size, resize] = useState([1200, 780]),
    [w, h] = size,
    [off, pan] = useState<Point>([0, 0]),
    [zoom, setZoom] = useState(1),
    [night, theme] = useState(dark)
  const mobile = w <= 820
  useLayoutEffect(() => {
    const el = ref.current!,
      ro = new ResizeObserver(() => resize([el.clientWidth, el.clientHeight]))
    ro.observe(el)
    return () => ro.disconnect()
  }, [])
  const fit = useMemo(() => {
    const xs = trip.path.map((p) => p[0]),
      ys = trip.path.map((p) => p[1])
    const a = Math.min(...xs),
      b = Math.max(...xs),
      c = Math.min(...ys),
      d = Math.max(...ys)
    const margin = mobile ? 0 : Math.min(w * 0.29, 390) + 28
    const height = mobile ? h - 325 : h - 366
    const scale = Math.max(
      0.035,
      Math.min(
        (w - margin - (mobile ? 78 : 186)) / Math.max(1400, b - a),
        Math.max(120, height) / Math.max(1100, d - c),
      ),
    )
    return {
      cx: (w + margin) / 2 - 12,
      cy: mobile ? h / 2 - 42 : h / 2 - 18,
      x: (a + b) / 2,
      y: (c + d) / 2,
      scale: Math.min(0.52, scale),
    }
  }, [w, h, mobile, trip])
  const s = fit.scale * zoom
  const view = useMemo(
    () => ({ x: fit.cx - fit.x * s + off[0], y: fit.cy - fit.y * s + off[1], scale: s, w, h }),
    [fit, s, off, w, h],
  )
  function reset() {
    pan([0, 0])
    setZoom(1)
  }
  useEffect(reset, [trip])
  useEffect(() => {
    if (focus) {
      setZoom(1.15)
      pan([(fit.x - focus[0]) * fit.scale * 1.15, (fit.y - focus[1]) * fit.scale * 1.15])
    }
  }, [focus])
  function magnify(amount: number, px = fit.cx, py = fit.cy) {
    const z = Math.max(0.65, Math.min(4, zoom * amount))
    pan([
      px - fit.cx - ((px - fit.cx - off[0]) * z) / zoom,
      py - fit.cy - ((py - fit.cy - off[1]) * z) / zoom,
    ])
    setZoom(z)
  }
  function px([a, b]: Point) {
    return { left: a * s + view.x, top: b * s + view.y }
  }
  const line = useMemo(() => trip.path.map((p) => p.join(',')).join(' '), [trip])
  const start = trip.path[0]
  const unique = new Map<number, number>()
  trip.stops.forEach((s, i) => {
    if (!unique.has(s.node)) unique.set(s.node, i)
  })
  return (
    <div
      ref={ref}
      className="fx-map"
      data-night={night}
      data-picking={picking}
      onPointerDown={(e) => {
        if ((e.target as Element).closest('button,a') || e.button !== 0) return
        drag.current = { x: e.clientX, y: e.clientY, origin: off }
        e.currentTarget.setPointerCapture(e.pointerId)
      }}
      onPointerMove={(e) => {
        const a = drag.current
        if (a) pan([a.origin[0] + e.clientX - a.x, a.origin[1] + e.clientY - a.y])
      }}
      onPointerCancel={() => (drag.current = undefined)}
      onPointerUp={(e) => {
        const a = drag.current
        drag.current = undefined
        if (picking && a && Math.hypot(e.clientX - a.x, e.clientY - a.y) < 6) {
          const r = e.currentTarget.getBoundingClientRect()
          onPick([(e.clientX - r.left - view.x) / s, (e.clientY - r.top - view.y) / s])
        }
      }}
      onWheel={(e) => {
        const r = e.currentTarget.getBoundingClientRect()
        magnify(e.deltaY > 0 ? 0.88 : 1.14, e.clientX - r.left, e.clientY - r.top)
      }}
    >
      <Base data={data} view={view} dim={night} />
      <svg className="fx-track" width={w} height={h}>
        <g
          transform={'translate(' + view.x + ' ' + view.y + ') scale(' + s + ')'}
          strokeLinecap="round"
          strokeLinejoin="round"
          fill="none"
        >
          <polyline points={line} stroke="white" strokeWidth={10 / s} />
          <polyline points={line} stroke="#006f51" strokeWidth={7 / s} />
          <polyline points={line} stroke="#0cbc83" strokeWidth={4 / s} />
          {meters > 0 && (
            <polyline
              points={line}
              stroke="#819096"
              strokeWidth={6 / s}
              strokeDasharray={meters + ' ' + (trip.distance + 1)}
            />
          )}
        </g>
      </svg>
      {showStores &&
        stores
          .filter((st) => !unique.has(st.node))
          .map((st) => (
            <span key={st.id} className="fx-shop" style={px(data.points[st.node])}>
              <Shop />
              {st.name.split(' · ')[0]}
            </span>
          ))}
      {riders
        .filter((r) => r.id !== rider.id && r.online)
        .map((r) => (
          <button
            key={r.id}
            title={r.name}
            className="fx-other"
            aria-label={'定位' + r.name}
            onClick={() => onRider(r.id)}
            style={px(data.points[r.node])}
          >
            <Bike />
          </button>
        ))}
      {[...unique].map(([n, i]) => {
        const st = trip.stops[i]
        return (
          <button
            className={
              'fx-pin ' + (st.pickup ? 'merchant' : '') + (trip.arrival[i] <= meters ? ' visited' : '')
            }
            key={n}
            onClick={() => onOrder(st.order)}
            style={px(data.points[n])}
            title={st.name + ' · #' + st.order}
          >
            {st.pickup ? <Shop /> : i + 1}
            <span>{st.name.split(' · ')[0]}</span>
          </button>
        )
      })}
      {focus &&
        !picking &&
        !meters &&
        ![...unique.keys()].some((n) => data.points[n][0] === focus[0] && data.points[n][1] === focus[1]) && (
          <MapPin
            size={35}
            fill="#da4836"
            color="white"
            style={{
              ...px(focus),
              position: 'absolute',
              transform: 'translate(-50%,-100%)',
              pointerEvents: 'none',
            }}
          />
        )}
      <div className="fx-rider" style={px(meters ? position(trip, meters) : start)}>
        <Bike />
        <b>{rider.name}</b>
      </div>
      <div className="fx-maptools">
        <button aria-label="切换地图配色" onClick={() => theme(!night)}>
          <Layers />
        </button>
        <button aria-label="放大地图" onClick={() => magnify(1.3)}>
          <Plus />
        </button>
        <button aria-label="缩小地图" onClick={() => magnify(1 / 1.3)}>
          <Minus />
        </button>
        <button aria-label="显示完整路线" onClick={reset}>
          <LocateFixed />
        </button>
      </div>
      <div className="fx-credit">
        <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">
          © OpenStreetMap contributors
        </a>{' '}
        ·{' '}
        <a href="/media/swift-route/shanghai.json" target="_blank" rel="noreferrer">
          ODbL 路网
        </a>{' '}
        · 模拟配送
      </div>
    </div>
  )
}
