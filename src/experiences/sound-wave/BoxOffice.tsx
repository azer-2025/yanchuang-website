import { useState } from 'react'
import {
  ArrowUpRight,
  Check,
  CreditCard,
  Ticket,
  Clock3,
  ChevronLeft,
  ChevronRight,
  Plus,
} from 'lucide-react'
import { QR } from '../../prototype/systems/QR'
import { art, genres, cities, venues, photos } from './program'
import {
  type EventInfo,
  type Order,
  type Status,
  when,
  status,
  amount,
  seatLabel,
  lifetime,
  unavailable,
  seats,
} from './tickets'

export function OrderPage({
  order,
  now,
  change,
  wallet,
}: {
  order: Order
  now: number
  change: (s: Status) => void
  wallet: () => void
}) {
  const [index, select] = useState(0),
    [confirming, confirm] = useState(false)
  const e = order.event,
    state = status(order, now),
    due = state === '待付款',
    paid = state === '已出票'
  const total = amount(e, order.seats)
  const remaining = Math.max(0, Math.ceil((order.created + lifetime - now) / 1000))
  return (
    <div className="sw-order sw-grid">
      <section className="sw-box sw-stack">
        <div className="sw-row">
          <h2>{due ? '确认订单' : state}</h2>
          <small>订单号　{order.id}</small>
        </div>
        <div className="sw-mini">
          <img src={art(e.photo)} alt="" />
          <div>
            <h2>
              {e.artist} · {e.title}
            </h2>
            <p>{when(order.date)}</p>
            <small>
              {e.city} · {e.venue}
            </small>
          </div>
        </div>
        {order.seats.map((s) => (
          <div className="sw-row" key={s.id}>
            <span>{seatLabel(s)}</span>¥{amount(e, [s])}
          </div>
        ))}
        <div className="sw-row sw-total">
          <span>
            {order.seats.length} 张 · {state === '已退票' ? '已退金额' : '订单金额'}
          </span>
          <b>¥{total}</b>
        </div>
        <p>下单时间　{new Date(order.created).toLocaleString('zh-CN')}</p>
        {!due && (
          <button className="sw-ghost" onClick={wallet}>
            返回我的票夹
          </button>
        )}
        {paid && !confirming && (
          <button className="sw-subtle" onClick={() => confirm(true)}>
            申请整单退票
          </button>
        )}
        {paid && confirming && (
          <>
            <p>确认退回全部 {order.seats.length} 张票？电子票将立即失效，座位重新开放。</p>
            <div className="sw-tools">
              <button className="sw-primary" onClick={() => change('已退票')}>
                确认退票
              </button>
              <button className="sw-ghost" onClick={() => confirm(false)}>
                保留电子票
              </button>
            </div>
          </>
        )}
      </section>
      {due ? (
        <section className="sw-box sw-stack">
          <h2>模拟收银台</h2>
          <div className="sw-row">
            <Clock3 />
            席位保留中{' '}
            <b>
              {Math.floor(remaining / 60)}:{String(remaining % 60).padStart(2, '0')}
            </b>
          </div>
          <div className="sw-line" aria-pressed="true">
            <CreditCard />
            体验账户
            <Check />
          </div>
          <p>本次体验不会扣款，无需输入个人信息。完成模拟支付后，每个座位生成一张独立电子票。</p>
          <button className="sw-primary" onClick={() => change('已出票')}>
            模拟支付 ¥{total}
          </button>
          <button className="sw-subtle" onClick={() => change('已取消')}>
            取消订单并释放座位
          </button>
        </section>
      ) : paid ? (
        <section className="sw-pass" key={index}>
          <div
            style={{
              backgroundImage: 'linear-gradient(0deg,#161625 2%,transparent),url(' + art(e.photo) + ')',
            }}
          >
            <div className="sw-row">
              <b>SOUNDWAVE</b>
              <span>体验票</span>
            </div>
            <h2>{e.title}</h2>
            <span>{e.artist}</span>
          </div>
          <div>
            <strong>{when(order.date)}</strong>
            <p>
              {e.city} · {e.venue}
            </p>
            <h3>{seatLabel(order.seats[index])}</h3>
          </div>
          <div className="sw-stub">
            <QR value={'SOUNDWAVE-DEMO:' + order.id + ':' + order.seats[index].id} />
            <small>仅供体验 · 不可入场</small>
            <div className="sw-row">
              <button aria-label="上一张票" disabled={!index} onClick={() => select(index - 1)}>
                <ChevronLeft />
              </button>
              {index + 1} / {order.seats.length}
              <button
                aria-label="下一张票"
                disabled={index === order.seats.length - 1}
                onClick={() => select(index + 1)}
              >
                <ChevronRight />
              </button>
            </div>
          </div>
        </section>
      ) : (
        <section className="sw-box sw-empty">
          <Ticket />
          <h2>{state}</h2>
          <p>当前订单的座位已释放。</p>
        </section>
      )}
    </div>
  )
}
export function Wallet({
  orders,
  now,
  open,
  discover,
}: {
  orders: Order[]
  now: number
  open: (o: Order) => void
  discover: () => void
}) {
  const [tab, set] = useState('全部订单')
  const list = orders.filter(
    (o) =>
      tab === '全部订单' ||
      (tab === '已关闭' ? ['已取消', '已退票', '已超时'].includes(status(o, now)) : status(o, now) === tab),
  )
  return (
    <div className="sw-stack">
      <h1>我的票夹</h1>
      <div className="sw-tools">
        {['全部订单', '待付款', '已出票', '已关闭'].map((k) => (
          <button className="sw-chip" aria-pressed={tab === k} key={k} onClick={() => set(k)}>
            {k}
          </button>
        ))}
      </div>
      {!list.length && (
        <div className="sw-box sw-empty">
          <Ticket />
          <h2>这里还没有订单</h2>
          <button className="sw-primary" onClick={discover}>
            探索演出
          </button>
        </div>
      )}
      {list.map((o) => (
        <button className="sw-box sw-row sw-record" key={o.id} onClick={() => open(o)}>
          <div className="sw-mini">
            <img src={art(o.event.photo)} alt="" />
            <div>
              <h3>
                {o.event.title} · {o.event.artist}
              </h3>
              <p>{when(o.date)}</p>
              <small>
                {o.event.city} · {o.event.venue}
              </small>
            </div>
          </div>
          <span>
            {o.seats.length} 张　¥{amount(o.event, o.seats)}
          </span>
          <span>
            {status(o, now)} <ArrowUpRight />
          </span>
        </button>
      ))}
    </div>
  )
}
export function Management({
  events,
  orders,
  now,
  update,
}: {
  events: EventInfo[]
  orders: Order[]
  now: number
  update: (e: EventInfo) => void
}) {
  const [draft, edit] = useState<EventInfo>(),
    [error, report] = useState('')
  const paid = orders.filter((o) => status(o, now) === '已出票')
  const fresh = () =>
    edit({
      ...events[0],
      id: crypto.randomUUID(),
      title: '',
      artist: '',
      english: 'LIVE SHOW',
      city: cities[0],
      venue: venues[0],
      description: '',
      bio: '',
      published: true,
      dates: ['2027-05-01T19:30'],
    })
  if (draft) {
    const locked = orders.some((o) => o.event.id === draft.id)
    return (
      <form
        className="sw-box sw-stack"
        onSubmit={(ev) => {
          ev.preventDefault()
          if (
            draft.dates.length !== new Set(draft.dates).size ||
            !draft.title.trim() ||
            !draft.artist.trim() ||
            !draft.venue.trim()
          ) {
            report('请填写演出、艺人和场馆，并检查场次是否重复。')
            return
          }
          update({ ...draft, dates: [...draft.dates].sort() })
          edit(undefined)
          report('')
        }}
      >
        <h2>{events.some((e) => e.id === draft.id) ? '编辑演出' : '新增演出'}</h2>
        {locked && <p>本场已有订单，场次、城市、场馆与票价已锁定。历史订单保留原始信息。</p>}
        <div className="sw-fields">
          {(['title', 'artist', 'venue', 'description', 'bio'] as const).map((k, i) => (
            <label key={k}>
              {['演出名称', '艺人', '场馆', '演出介绍', '艺人简介'][i]}
              <input
                maxLength={i < 3 ? 30 : 250}
                disabled={locked && k === 'venue'}
                required
                value={draft[k]}
                onChange={(e) => edit({ ...draft, [k]: e.target.value })}
              />
            </label>
          ))}
          {(['city', 'genre'] as const).map((k) => (
            <label key={k}>
              {k === 'city' ? '城市' : '演出类型'}
              <select
                disabled={locked && k === 'city'}
                value={draft[k]}
                onChange={(e) => edit({ ...draft, [k]: e.target.value })}
              >
                {(k === 'city' ? cities : genres).map((v) => (
                  <option key={v}>{v}</option>
                ))}
              </select>
            </label>
          ))}
          <label>
            起售价（元）
            <input
              type="number"
              min="1"
              max="10000"
              disabled={locked}
              required
              value={draft.price || ''}
              onChange={(e) => edit({ ...draft, price: +e.target.value })}
            />
          </label>
          {draft.dates.map((d, i) => (
            <label key={i}>
              场次 {i + 1}
              <input
                type="datetime-local"
                disabled={locked}
                min="2027-01-01T00:00"
                max="2027-12-31T23:59"
                value={d}
                required
                onChange={(e) =>
                  edit({ ...draft, dates: draft.dates.map((v, n) => (i === n ? e.target.value : v)) })
                }
              />
            </label>
          ))}
        </div>
        {!locked && (
          <div className="sw-tools">
            <button
              type="button"
              className="sw-ghost"
              onClick={() => edit({ ...draft, dates: [...draft.dates, ''] })}
            >
              增加场次
            </button>
            {draft.dates.length > 1 && (
              <button type="button" onClick={() => edit({ ...draft, dates: draft.dates.slice(0, -1) })}>
                移除末场
              </button>
            )}
          </div>
        )}
        <h3>演出海报</h3>
        <div className="sw-tools">
          {photos.map((p) => (
            <button
              className="sw-thumb"
              type="button"
              key={p}
              aria-label={'海报 ' + p}
              aria-pressed={draft.photo === p}
              onClick={() => edit({ ...draft, photo: p })}
            >
              <img src={art(p)} alt="" />
            </button>
          ))}
        </div>
        {error && <p role="alert">{error}</p>}
        <div className="sw-tools">
          <button className="sw-primary">保存演出</button>
          <button
            type="button"
            onClick={() => {
              edit(undefined)
              report('')
            }}
          >
            取消
          </button>
        </div>
      </form>
    )
  }
  return (
    <div className="sw-stack">
      <div className="sw-row">
        <h1>演出管理</h1>
        <button className="sw-primary" onClick={fresh}>
          <Plus />
          新增演出
        </button>
      </div>
      <p>
        本地体验后台 · 已上架 {events.filter((e) => e.published).length} 场演出 · 本次出票{' '}
        {paid.reduce((n, o) => n + o.seats.length, 0)} 张 · 模拟收入 ¥
        {paid.reduce((n, o) => n + amount(o.event, o.seats), 0)}
      </p>
      {events.map((e) => (
        <section className="sw-box sw-row" key={e.id}>
          <div>
            <h3>
              {e.title} · {e.city}
            </h3>
            {e.dates.map((d) => (
              <p key={d}>
                {when(d)}　余 {seats.length - unavailable(e, d, orders, now).size} 座
              </p>
            ))}
          </div>
          <div className="sw-tools">
            <button className="sw-ghost" onClick={() => edit(e)}>
              编辑
            </button>
            <button
              className="sw-chip"
              aria-pressed={e.published}
              onClick={() => update({ ...e, published: !e.published })}
            >
              {e.published ? '下架' : '上架'}
            </button>
          </div>
        </section>
      ))}
    </div>
  )
}
