import { useState } from 'react'
import { QR } from './QR'
import type { Screen } from './Workspace'
const events = [
  ['潮汐回声', '电子现场', '海湾音乐厅', '#2d6cd7', '#07163e'],
  ['日落之前', '独立流行', '中央剧场', '#f27748', '#681a43'],
  ['星际漫游', '交响音乐会', '星光艺术中心', '#865af4', '#1b1038'],
]
type Pass = { event: number; date: string; seats: number[]; id: number }
export function Concert({ tab, go }: Screen) {
  const [event, pick] = useState(0),
    [date, time] = useState('周五 19:30'),
    [seats, set] = useState<number[]>([]),
    [passes, save] = useState<Pass[]>([])
  const booked = passes.filter((p) => p.event === event && p.date === date).flatMap((p) => p.seats)
  const name = (i: number) => Math.floor(i / 8) + 1 + ' 排 ' + ((i % 8) + 1) + ' 座'
  const cost = (list: number[]) => list.reduce((n, i) => n + (i < 16 ? 480 : 280), 0)
  if (tab === 0)
    return (
      <>
        <p>本周精选 · 选择演出后查看场次和座位</p>
        <div
          className="stats"
          style={{ gridTemplateColumns: 'repeat(auto-fit,minmax(min(250px,100%),1fr))' }}
        >
          {events.map(([title, kind, venue, a, b], i) => (
            <section
              key={title}
              className="poster"
              style={{ background: 'linear-gradient(155deg,' + a + ',' + b + ')' }}
            >
              <svg viewBox="0 0 320 480" preserveAspectRatio="xMidYMid slice">
                {Array.from({ length: 60 }, (_, j) => (
                  <ellipse
                    key={j}
                    cx={165 + Math.sin(j / 19) * 35}
                    cy={140 + j}
                    rx={150 - j * 1.9}
                    ry={50 + j * 0.45}
                    transform={'rotate(' + (i * 44 + j * 1.6) + ' 160 170)'}
                    stroke="#ffffff80"
                    strokeWidth="1.4"
                    fill="none"
                  />
                ))}
              </svg>
              <span>
                {kind} / 0{i + 1}
              </span>
              <h2>{title}</h2>
              <span>{venue} · ¥280 起</span>
              <button
                style={{ background: 'white', color: b }}
                onClick={() => {
                  pick(i)
                  set([])
                  go(1)
                }}
              >
                选择场次 ↗
              </button>
            </section>
          ))}
        </div>
      </>
    )
  if (tab === 2)
    return (
      <section>
        <h2>电子票 · {passes.length} 笔订单</h2>
        {!passes.length && '还没有电子票'}
        {passes.map((p) => (
          <div key={p.id} className="ticket">
            <QR value={'DEMO-' + p.id} />
            <div>
              <h2>
                {events[p.event][0]} · {p.date}
              </h2>
              {events[p.event][2]}
              <br />
              {p.seats.map(name).join('、')}
              <br />¥{cost(p.seats)} · 体验票，不可入场
            </div>
            <button style={{ color: '#14263c' }} onClick={() => save(passes.filter((x) => x !== p))}>
              退票
            </button>
          </div>
        ))}
        <button onClick={() => go(0)}>浏览演出</button>
      </section>
    )
  return (
    <div className="split">
      <section>
        <h2>
          {events[event][0]} · {events[event][2]}
        </h2>
        <div className="tools">
          {['周五 19:30', '周六 20:00'].map((v) => (
            <button
              key={v}
              aria-pressed={v === date}
              onClick={() => {
                time(v)
                set([])
              }}
            >
              {v}
            </button>
          ))}
        </div>
        <div
          style={{
            textAlign: 'center',
            borderTop: '4px solid var(--accent)',
            borderRadius: '50%',
            padding: 15,
          }}
        >
          舞台
        </div>
        <div className="seats">
          {Array.from({ length: 48 }, (_, i) => (
            <button
              key={i}
              disabled={booked.includes(i) || i % 11 === 0}
              aria-label={name(i)}
              aria-pressed={seats.includes(i)}
              onClick={() => set(seats.includes(i) ? seats.filter((x) => x !== i) : [...seats, i])}
            >
              {booked.includes(i) || i % 11 === 0 ? '×' : (i % 8) + 1}
            </button>
          ))}
        </div>
        <p>前两排 ¥480 · 其余 ¥280 · × 已售</p>
      </section>
      <section>
        <h2>订单确认</h2>
        {date}
        <p>{seats.map(name).join('、') || '请在左侧选择座位'}</p>
        <h2>合计 ¥{cost(seats)}</h2>
        <button
          className="primary"
          disabled={!seats.length}
          onClick={() => {
            save([{ event, seats, date, id: Date.now() }, ...passes])
            set([])
            go(2)
          }}
        >
          模拟出票
        </button>
        <p>不产生真实支付。</p>
      </section>
    </div>
  )
}
