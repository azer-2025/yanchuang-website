import { useMemo, useRef, useState } from 'react'
import { Minus, Plus, Check, X, ArrowRight, LocateFixed } from 'lucide-react'
import {
  colors,
  rates,
  amount,
  seatLabel,
  seats,
  unavailable,
  when,
  zones,
  type Order,
  type EventInfo,
  type Seat,
} from './tickets'
import { art } from './program'
export default function Venue({
  event,
  date,
  change,
  orders,
  now,
  checkout,
}: {
  event: EventInfo
  date: string
  change: (s: string) => void
  orders: Order[]
  now: number
  checkout: (s: Seat[]) => void
}) {
  const [selected, set] = useState<Seat[]>([]),
    [zoom, scale] = useState(1),
    [zone, filter] = useState(-1),
    [hint, message] = useState('')
  const board = useRef<HTMLDivElement>(null)
  const busy = useMemo(() => unavailable(event, date, orders, now), [event, date, orders, now])
  function pick(s: Seat) {
    if (busy.has(s.id)) return
    message('')
    if (selected.includes(s)) set(selected.filter((x) => x !== s))
    else if (selected.length === 4) message('每个订单限选 4 张，请先取消一个座位。')
    else set([...selected, s])
  }
  function magnify(z: number) {
    const el = board.current!
    const x = (el.scrollLeft + el.clientWidth / 2) / el.scrollWidth,
      y = (el.scrollTop + el.clientHeight / 2) / el.scrollHeight
    scale(z)
    requestAnimationFrame(() => {
      el.scrollLeft = x * el.scrollWidth - el.clientWidth / 2
      el.scrollTop = y * el.scrollHeight - el.clientHeight / 2
    })
  }
  return (
    <div className="sw-grid">
      <section className="sw-box sw-map">
        <div className="sw-row">
          <h2>选择座位</h2>
          <div className="sw-tools">
            <button aria-label="缩小" disabled={zoom === 1} onClick={() => magnify(zoom - 0.5)}>
              <Minus />
            </button>
            <button aria-label="还原" onClick={() => magnify(1)}>
              {zoom === 1 ? <LocateFixed /> : zoom * 100 + '%'}
            </button>
            <button disabled={zoom >= 4} aria-label="放大" onClick={() => magnify(zoom + 0.5)}>
              <Plus />
            </button>
          </div>
        </div>
        <div className="sw-tools sw-legend">
          {zones.map((z, i) => (
            <button aria-pressed={zone === i} key={z} onClick={() => filter(i === zone ? -1 : i)}>
              <i style={{ background: colors[i] }} />
              {z} · ¥{event.price + rates[i]}
            </button>
          ))}
          <small>
            <i />
            已售 / 锁定
          </small>
        </div>
        <div className="sw-board" ref={board}>
          <svg width={zoom * 100 + '%'} viewBox="0 0 800 470" aria-label="弧形场馆选座图">
            <defs>
              <linearGradient id="sw-floor" x2="0" y2="1">
                <stop stopColor="#6f7287" />
                <stop offset="1" stopColor="#282935" />
              </linearGradient>
            </defs>
            <path d="M268 25H532L514 75Q400 96 286 75Z" fill="url(#sw-floor)" stroke="#fff4" />
            <text x="400" y="59" textAnchor="middle" fill="white" fontSize="16" letterSpacing="7">
              STAGE
            </text>
            <path
              d="M40 231 A410 410 0 0 0 760 231M115 194 A326 326 0 0 0 685 194"
              fill="none"
              stroke="#fff2"
              strokeWidth="2"
              strokeDasharray="6 6"
            />
            {['A', 'B', 'C', 'D'].map((v, i) => (
              <text
                key={v}
                x={[290, 510, 141, 83][i]}
                y={[106, 106, 151, 190][i]}
                fill={colors[i]}
                textAnchor="middle"
                fontSize="17"
                fontWeight="700"
              >
                {v}
              </text>
            ))}
            {seats.map((s) => {
              const blocked = busy.has(s.id),
                on = selected.includes(s),
                off = zone !== -1 && s.zone !== zone && !on
              return (
                <g
                  key={s.id}
                  transform={'translate(' + s.x + ' ' + s.y + ') rotate(' + s.angle + ')'}
                  role="button"
                  aria-disabled={blocked || off}
                  aria-pressed={on}
                  aria-label={seatLabel(s)}
                  opacity={off ? 0.13 : 1}
                  onClick={() => !off && pick(s)}
                >
                  <title>
                    {seatLabel(s)} · {blocked ? '不可选' : '¥' + (event.price + rates[s.zone])}
                  </title>
                  <rect width="17" height="17" x="-8.5" y="-8.5" fill="transparent" />
                  <rect
                    className="sw-seat"
                    width="13"
                    height="13"
                    rx="4"
                    x="-6.5"
                    y="-6.5"
                    fill={on ? 'white' : blocked ? '#343441' : colors[s.zone]}
                  />
                  {on ? (
                    <path d="M-4 0l3 3 5-6" stroke="#15141b" fill="none" strokeWidth="2" />
                  ) : (
                    <path d="M-5 4H5" stroke="#0003" strokeWidth="2" />
                  )}
                </g>
              )
            })}
          </svg>
        </div>
        <div className="sw-row">
          <small>点选色块筛选分区，可放大后滑动查看。</small>
          <select
            aria-label="按排座选座"
            value=""
            onChange={(e) => {
              const s = seats.find((x) => x.id === e.target.value)
              if (s) pick(s)
            }}
          >
            <option value="">按排座选择</option>
            {seats
              .filter((x) => !busy.has(x.id) && (zone === -1 || x.zone === zone))
              .map((s) => (
                <option key={s.id} value={s.id}>
                  {selected.includes(s) ? '✓ ' : ''}
                  {seatLabel(s)}
                </option>
              ))}
          </select>
        </div>
      </section>
      <section className="sw-box sw-stack">
        <div className="sw-mini">
          <img src={art(event.photo)} alt="" />
          <div>
            <h2>{event.title}</h2>
            <p>{event.artist}</p>
            <small>
              {event.city} · {event.venue}
            </small>
          </div>
        </div>
        <h3>演出场次</h3>
        {event.dates.map((d) => (
          <button
            className="sw-line"
            aria-pressed={date === d}
            key={d}
            onClick={() => {
              if (date !== d) {
                set([])
                message('')
                change(d)
              }
            }}
          >
            {when(d)}
            {date === d && <Check />}
          </button>
        ))}
        <div className="sw-row">
          <h3>已选座位</h3>
          <small>{selected.length} / 4</small>
        </div>
        {!selected.length && <p>请在场馆图中选择座位。</p>}
        {selected.map((s) => (
          <button className="sw-line" key={s.id} onClick={() => pick(s)}>
            <i style={{ background: colors[s.zone] }} />
            {seatLabel(s)}　¥{event.price + rates[s.zone]}
            <X />
          </button>
        ))}
        {hint && <p role="alert">{hint}</p>}
        <div className="sw-row sw-total">
          票款合计 <b>¥{amount(event, selected)}</b>
        </div>
        <button className="sw-primary" disabled={!selected.length} onClick={() => checkout(selected)}>
          确认选座 <ArrowRight />
        </button>
        <small>确认后为你保留座位 5 分钟。仅供模拟购票。</small>
      </section>
    </div>
  )
}
