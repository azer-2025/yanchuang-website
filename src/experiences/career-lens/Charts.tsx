import { useState, useId } from 'react'
import {
  ArrowUpRight,
  ArrowDownRight,
  UsersRound,
  Building2,
  Wallet,
  BriefcaseBusiness,
  ChevronRight,
} from 'lucide-react'
import { type Job, metrics, fmt, group, fields, cities, locations } from './model'
export const colors = ['#516cf6', '#8a65ec', '#20b8ac', '#ffa652', '#ef739a']
export function Panel({
  title,
  children,
  actions,
}: {
  title: string
  children: React.ReactNode
  actions?: React.ReactNode
}) {
  return (
    <section className="cl-panel">
      <div className="cl-flex">
        <h2>{title}</h2>
        {actions}
      </div>
      {children}
    </section>
  )
}
export function Segments({
  items,
  index,
  choose,
}: {
  items: string[]
  index: number
  choose: (i: number) => void
}) {
  return (
    <div className="cl-segments">
      {items.map((name, i) => (
        <button key={name} aria-pressed={i === index} onClick={() => choose(i)}>
          {name}
        </button>
      ))}
    </div>
  )
}
function points(data: number[], max: number, min = 0) {
  const xy = data.map((v, i) => [
    (100 * i) / Math.max(data.length - 1, 1),
    100 - ((v - min) * 100) / Math.max(1, max - min),
  ])
  const d = xy.reduce((s, [x, y], i) => {
    if (!i) return 'M0 ' + y
    const [px, py] = xy[i - 1],
      m = (px + x) / 2
    return s + ' C' + m + ' ' + py + ' ' + m + ' ' + y + ' ' + x + ' ' + y
  }, '')
  return { d, xy }
}
function Curve({
  values,
  max,
  min = 0,
  color,
}: {
  values: number[]
  max: number
  min?: number
  color: string
}) {
  const id = useId(),
    { d } = points(values, max, min)
  return (
    <svg aria-hidden="true" viewBox="0 0 100 100" preserveAspectRatio="none">
      <defs>
        <linearGradient x1="0" y1="0" x2="0" y2="1" id={id}>
          <stop stopColor={color} stopOpacity=".26" />
          <stop offset="1" stopColor={color} stopOpacity=".01" />
        </linearGradient>
      </defs>
      <path d={d + ' L100 100 H0 Z'} fill={'url(#' + id + ')'} />
      <path
        d={d}
        stroke={color}
        fill="none"
        strokeWidth="2.6"
        strokeLinecap="round"
        vectorEffect="non-scaling-stroke"
      />
    </svg>
  )
}
export function Indicators({ series, select }: { series: number[][]; select: (i: number) => void }) {
  return (
    <div className="cl-kpis">
      {['招聘需求人数', '平均月薪', '招聘企业', '岗位记录'].map((title, i) => {
        const Icon = [UsersRound, Wallet, Building2, BriefcaseBusiness][i],
          values = series.map((row) => row[i]),
          v = values.at(-1)!,
          prev = values.at(-2)!
        const diff = prev ? ((v - prev) * 100) / prev : 0
        const Arrow = diff < 0 ? ArrowDownRight : ArrowUpRight
        const color = [colors[0], colors[1], colors[2], colors[3]][i]
        return (
          <button className="cl-panel" key={title} onClick={() => select(i)}>
            <span>
              <i style={{ color, background: color + '19' }}>
                <Icon size={17} />
              </i>
              {title}
            </span>
            <b>
              {i === 1 ? '¥' : ''}
              {fmt(v)}
            </b>
            <span>
              {prev ? (
                <em className={diff < 0 ? 'negative' : ''}>
                  <Arrow size={14} />
                  {Math.abs(diff).toFixed(1)}%
                </em>
              ) : (
                '—'
              )}{' '}
              较上月
            </span>
            <div className="cl-spark">
              <Curve
                color={color}
                values={values}
                max={Math.max(...values) + 1}
                min={Math.min(...values) * 0.95}
              />
            </div>
          </button>
        )
      })}
    </div>
  )
}
export function Trend({
  series,
  labels,
  unit,
  select,
}: {
  series: number[]
  labels: string[]
  unit: string
  select?: (i: number) => void
}) {
  const [hover, mark] = useState<number>()
  const top = Math.max(...series, 1),
    step = 10 ** Math.max(0, Math.floor(Math.log10(top)) - 1)
  const max = Math.ceil(top / 4 / step) * step * 4
  const { xy } = points(series, max)
  const active = hover ?? series.length - 1
  return (
    <div className="cl-plot" onMouseLeave={() => mark(undefined)}>
      {[0, 1, 2, 3, 4].map((n) => (
        <div className="cl-gridline" key={n} style={{ top: n * 25 + '%' }}>
          <small>{fmt(((4 - n) * max) / 4)}</small>
        </div>
      ))}
      <Curve values={series} max={max} color={colors[0]} />
      {xy.map(([x, y], i) => (
        <button
          key={i}
          disabled={!select}
          aria-label={labels[i] + ' ' + fmt(series[i]) + unit}
          style={{ left: x + '%', width: 100 / Math.max(series.length - 1, 1) + '%' }}
          onFocus={() => mark(i)}
          onMouseEnter={() => mark(i)}
          onClick={() => select?.(i)}
        >
          <i style={{ top: y + '%' }} className={i === active ? 'on' : ''} />
          <small>{labels[i]}</small>
        </button>
      ))}
      {xy[active] && (
        <strong
          style={{
            left: xy[active][0] + '%',
            top: xy[active][1] + '%',
            transform: 'translate(-' + xy[active][0] + '%,-145%)',
          }}
        >
          {fmt(series[active])} {unit}
        </strong>
      )}
    </div>
  )
}
export function Distribution({ jobs, choose }: { jobs: Job[]; choose: (field: string) => void }) {
  const total = metrics(jobs)[0]
  const rows = group(jobs, 'field')
  const [active, set] = useState('')
  let offset = 0
  const current = rows.find((x) => x.name === active)
  return (
    <div className="cl-distribution">
      <div className="cl-ring">
        <svg viewBox="0 0 130 130">
          {rows.map((item) => {
            const width = (item.count * 100) / total,
              at = offset
            offset += width
            return (
              <circle
                key={item.name}
                cx="65"
                cy="65"
                r="53"
                pathLength="100"
                transform="rotate(-90 65 65)"
                stroke={colors[fields.indexOf(item.name)]}
                fill="none"
                strokeDasharray={Math.max(width * 0.88, width - 0.64) + ' 100'}
                strokeDashoffset={-at}
                strokeWidth={active === item.name ? 21 : 17}
                onMouseEnter={() => set(item.name)}
                onMouseLeave={() => set('')}
                onClick={() => choose(item.name)}
              />
            )
          })}
        </svg>
        <div>
          <b>{fmt(current?.count ?? total)}</b>
          <small>{current?.name || '需求人数'}</small>
        </div>
      </div>
      <div>
        {rows.map((item) => (
          <button
            key={item.name}
            onMouseEnter={() => set(item.name)}
            onMouseLeave={() => set('')}
            onClick={() => choose(item.name)}
          >
            <i style={{ background: colors[fields.indexOf(item.name)] }} />
            {item.name}
            <b>{((item.count * 100) / total).toFixed(1)}%</b>
          </button>
        ))}
      </div>
    </div>
  )
}
export function Bars({
  rows,
  choose,
  unit = '人',
}: {
  rows: { name: string; count: number }[]
  choose: (name: string) => void
  unit?: string
}) {
  const max = Math.max(1, ...rows.map((r) => r.count))
  return (
    <div className="cl-bars">
      {rows.map(({ name, count }, i) => (
        <button key={name} onClick={() => choose(name)}>
          <small>{String(i + 1).padStart(2, '0')}</small>
          <span>{name}</span>
          <div>
            <i style={{ width: (count * 100) / max + '%' }} />
          </div>
          <b>
            {fmt(count)} {unit}
          </b>
        </button>
      ))}
    </div>
  )
}
export function Ranking({ jobs, choose }: { jobs: Job[]; choose: (s: string) => void }) {
  return (
    <div className="cl-ranking">
      {group(jobs, 'role')
        .slice(0, 6)
        .map(({ name, count, pay, set }, i) => (
          <button key={name} onClick={() => choose(name)}>
            <small>{i + 1}</small>
            <b>{name}</b>
            <span>{set[0].field}</span>
            <span>{fmt(count)} 人</span>
            <em>¥{fmt(pay)}</em>
            <ChevronRight size={15} />
          </button>
        ))}
    </div>
  )
}
export function CityMap({ jobs, choose }: { jobs: Job[]; choose: (s: string) => void }) {
  const rows = group(jobs, 'city')
  const pos = cities.map((_, i) => {
    const [lng, lat] = locations[i]
    return [50 + (lng - 104) * 26, 40 + (40 - lat) * 18]
  })
  return (
    <svg className="cl-map" viewBox="0 0 575 415" aria-label="城市需求热力分布示意">
      <defs>
        <pattern id="cl-dots" width="9" height="9" patternUnits="userSpaceOnUse">
          <circle cx="2" cy="2" r="1.1" fill="#6184cc" opacity=".38" />
        </pattern>
        <radialGradient id="cl-heat">
          <stop stopColor="#ffd683" />
          <stop offset=".4" stopColor="#57cddb" stopOpacity=".7" />
          <stop offset="1" stopColor="#4368ff" stopOpacity="0" />
        </radialGradient>
      </defs>
      <rect width="575" height="415" fill="url(#cl-dots)" />
      {rows.map(({ name, count }) => {
        const [x, y] = pos[cities.indexOf(name)]
        return (
          <circle key={name} cx={x} cy={y} r={Math.sqrt(count / rows[0].count) * 75} fill="url(#cl-heat)" />
        )
      })}
      {rows.map(({ name, count }) => {
        const i = cities.indexOf(name),
          [x, y] = pos[i],
          left = [4, 6, 9, 11].includes(i)
        return (
          <g key={name} onClick={() => choose(name)} style={{ cursor: 'pointer' }}>
            <title>
              {name} · {count} 人
            </title>
            <circle cx={x} cy={y} r="5" fill="#526bff" stroke="white" strokeWidth="2" />
            <text
              x={x + (left ? -12 : 12)}
              y={y + (i === 10 ? -13 : 5)}
              fill="currentColor"
              textAnchor={left ? 'end' : 'start'}
              fontSize="15"
            >
              {name}
            </text>
          </g>
        )
      })}
    </svg>
  )
}
