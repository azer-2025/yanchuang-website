import { SystemSkeleton } from '../../prototype/systems/Skeleton'
import { useEffect, useMemo, useRef, useState } from 'react'
import {
  MapPinned,
  Bike,
  FlaskConical,
  BarChart3,
  Store as Shop,
  ReceiptText,
  Search,
  Plus,
  Play,
  Pause,
  SkipForward,
  Route,
  Clock3,
  ArrowRight,
  X,
  ChevronRight,
  Check,
  MapPin,
  LocateFixed,
  Utensils,
  Coffee,
  Leaf,
  ShoppingBag,
  CupSoda,
  RotateCcw,
  History,
  ClipboardList,
  ChevronDown,
  Download,
} from 'lucide-react'
import {
  compare,
  graph,
  dist,
  defaults,
  km,
  strategies,
  type Point,
  type District,
  type Trip,
} from './routing'
import {
  initial,
  automatic,
  atDistance,
  stopsFor,
  type Order,
  type Store,
  type Rider,
  type Run,
} from './model'
import { MapView } from './Map'
import { Lab } from './Lab'
import './dispatch.css'

const nav = ['配送地图', '订单中心', '骑手管理', '商家管理', '算法实验室', '运营统计']
const icons = [MapPinned, ReceiptText, Bike, Shop, FlaskConical, BarChart3]
const categories = ['全部', '待分配', '待取餐', '配送中', '已送达', '已取消']
type Flight = { run: Run; meters: number; replay: boolean; playing: boolean }
type Editor = { type: 'order'; item: Order } | { type: 'shop'; item: Store } | { type: 'rider'; item: Rider }
const speedMps = 5
const minutes = (d: number) => Math.ceil(d / speedMps / 60)
export default function SwiftRoute() {
  const [data, ready] = useState<District>(),
    [error, fail] = useState(false),
    [attempt, retry] = useState(0)
  useEffect(() => {
    const ctrl = new AbortController()
    fetch('/media/swift-route/shanghai.json', { signal: ctrl.signal })
      .then((r) => {
        if (!r.ok) throw Error()
        return r.json()
      })
      .then(ready)
      .catch(() => {
        if (!ctrl.signal.aborted) fail(true)
      })
    return () => ctrl.abort()
  }, [attempt])
  if (!data && !error) return <SystemSkeleton id="route" />
  if (!data)
    return (
      <div className="fx fx-loading">
        <button
          onClick={() => {
            fail(false)
            retry(attempt + 1)
          }}
        >
          地图加载失败，点击重试
        </button>
      </div>
    )
  return <Dispatch data={data} />
}
function Dispatch({ data }: { data: District }) {
  const g = useMemo(() => graph(data), [data]),
    seed = useMemo(() => initial(g), [g])
  const [orders, update] = useState(seed.orders),
    [stores, save] = useState(seed.stores),
    [riders, team] = useState(seed.riders),
    [history, log] = useState<Run[]>([])
  const [tab, page] = useState(0),
    [riderId, choose] = useState(1),
    [method, select] = useState(0),
    [config, configure] = useState(defaults)
  const [editor, edit] = useState<Editor>(),
    [picking, pick] = useState(false),
    [spot, focus] = useState<Point>(),
    [query, search] = useState(''),
    [category, filter] = useState('全部')
  const [flight, fly] = useState<Flight>(),
    [speed, setSpeed] = useState(2),
    [note, notify] = useState(''),
    [expanded, expand] = useState(false),
    [active, inspect] = useState(0)
  const itinerary = useRef<HTMLDialogElement>(null)
  const dialog = useRef<HTMLDialogElement>(null)
  const rider = riders.find((r) => r.id === riderId)!
  const shop = (o: Order) => stores.find((s) => s.id === o.store)!
  const assigned = useMemo(
    () => orders.filter((o) => o.rider === riderId && o.state === '待取餐'),
    [orders, riderId],
  )
  const stops = useMemo(() => stopsFor(assigned, stores), [assigned, stores])
  const results = useMemo(() => compare(g, rider.node, stops, config), [g, rider.node, stops, config])
  const original = useMemo(() => g.path(rider.node, stops), [g, rider.node, stops])
  const trip = flight?.run.trip || results[method]?.trip || original
  const meters = flight?.meters || 0
  const shown = flight && !flight.replay ? atDistance(orders, trip, meters) : orders
  const pending = shown.filter((o) => o.state === '待分配'),
    finished = shown.filter((o) => o.state === '已送达')
  const list = shown.filter(
    (o) =>
      (category === '全部' || category === o.state) &&
      [o.id, shop(o).name, o.address, o.food]
        .join(' ')
        .toLowerCase()
        .includes(query.trim().replace(/^#/, '').toLowerCase()),
  )

  const count = (r: Rider) =>
    shown.filter((o) => o.rider === r.id && ['待取餐', '配送中'].includes(o.state)).length
  const map = tab === 0 || picking
  const dark = document.querySelector('.sys-frame')?.getAttribute('data-dark') === 'true'
  useEffect(() => {
    if (!note) return
    const t = setTimeout(() => notify(''), 2900)
    return () => clearTimeout(t)
  }, [note])
  useEffect(() => {
    const el = dialog.current!
    if (editor && !picking) el.showModal()
    else el.close()
  }, [!!editor, picking])
  function done(run: Run, replay: boolean) {
    itinerary.current?.close()
    if (!replay) {
      update((old) => atDistance(old, run.trip, run.trip.distance))
      team((old) => old.map((r) => (r.id === run.rider ? { ...r, node: run.trip.stops.at(-1)!.node } : r)))
      log((old) => [run, ...old])
      notify('本批配送完成，已写入运营统计')
      filter('全部')
    } else notify('回放结束，订单状态保持不变')
    fly(undefined)
    inspect(0)
  }
  useEffect(() => {
    if (!flight?.playing) return
    const started = performance.now(),
      start = flight.meters,
      { run, replay } = flight
    let frame = 0,
      last = 0
    function tick(now: number) {
      const value = start + (Math.max(0, now - started) / 1000) * speed * 105
      if (value >= run.trip.distance) {
        done(run, replay)
        return
      }
      if (now - last > 45) {
        last = now
        fly({ run, replay, meters: value, playing: true })
      }
      frame = requestAnimationFrame(tick)
    }
    frame = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(frame)
  }, [flight?.playing, flight?.run, speed])
  function go(n: number) {
    if (n === 4 && flight) {
      notify('配送或回放期间不能切换算法')
      return
    }
    page(n)
    search('')
    filter('全部')
    inspect(0)
    expand(false)
  }
  function setRider(id: number) {
    if (flight) return notify('请先结束当前批次')
    choose(id)
    select(0)
    inspect(0)
    focus(undefined)
  }
  function dispatch() {
    if (flight) {
      fly({ ...flight, playing: !flight.playing })
      return
    }
    if (!assigned.length) return
    inspect(0)
    fly({
      run: {
        trip,
        rider: riderId,
        strategy: strategies[method],
        original: original.distance,
        time: new Date().toLocaleTimeString('zh-CN'),
      },
      meters: 0,
      playing: true,
      replay: false,
    })
  }
  function assign() {
    const next = automatic(orders, stores, riders, g)
    const n = pending.length - next.filter((o) => o.state === '待分配').length
    const first = next.find((o) => pending.some((p) => p.id === o.id) && o.rider)
    if (first && !assigned.length) setRider(first.rider)
    update(next)
    filter('全部')
    notify(n ? '已按取餐距离与骑手负载分配 ' + n + ' 单' : '没有可用骑手或订单')
  }
  function newOrder() {
    notify('')
    edit({
      type: 'order',
      item: {
        id: Math.max(...orders.map((o) => o.id)) + 1,
        rider: 0,
        state: '待分配',
        store: stores[0].id,
        address: '',
        node: -1,
        fee: 8,
        food: stores[0].food,
        urgent: false,
      },
    })
  }
  function submit(d: Editor) {
    const item = d.item
    if (item.node < 0) return notify('请先选择地点或在地图标点')
    if (d.type === 'order') {
      const o = d.item
      if (!o.food.trim() || !o.address.trim()) return notify('请填写餐品和地址')
      if (o.node === shop(o).node) return notify('收货点与商家不能相同')
      if (
        o.rider &&
        orders.filter((x) => x.id !== o.id && x.rider === o.rider && x.state === '待取餐').length >= 8
      )
        return notify('骑手每批最多配送 8 单')
      const changed: Order = { ...o, state: o.rider ? '待取餐' : '待分配' }
      update(
        orders.some((x) => x.id === o.id)
          ? orders.map((x) => (x.id === o.id ? changed : x))
          : [changed, ...orders],
      )
      if (o.rider) setRider(o.rider)
      expand(false)
      filter('全部')
      search('')
    } else if (d.type === 'shop') {
      if (!d.item.name.trim() || !d.item.food.trim()) return notify('请填写商家信息')
      save([...stores, d.item])
    } else {
      if (!d.item.name.trim()) return notify('请填写骑手姓名')
      team([...riders, d.item])
    }
    edit(undefined)
    notify('已保存')
    inspect(0)
  }
  function cancel(o: Order) {
    if (!confirm('取消订单 #' + o.id + '？')) return
    update(orders.map((x) => (x.id === o.id ? { ...x, state: '已取消' } : x)))
    inspect(0)
  }
  function itemCard(o: Order) {
    const Icon = [Leaf, Coffee, Utensils, ShoppingBag, CupSoda][(o.store - 1) % 5]
    const open = active === o.id
    return (
      <section className="fx-order" key={o.id} data-open={open} data-own={o.rider === riderId}>
        <button
          className="fx-item"
          onClick={() => {
            inspect(open ? 0 : o.id)
            if (!flight) focus(open ? undefined : [...data.points[o.node]])
          }}
        >
          <i data-color={o.store % 5}>
            <Icon />
          </i>
          <span>
            <strong>{shop(o).name}</strong>
            <small>
              #{o.id}　·　¥{o.fee} 配送费
            </small>
          </span>
          <em data-status={o.state}>{o.state}</em>
          <p>
            <MapPin />
            {o.address}
          </p>
          {o.urgent ? <b>加急</b> : <ChevronRight />}
        </button>
        {open && (
          <div className="fx-extra">
            <p>
              {o.food} · {riders.find((r) => r.id === o.rider)?.name || '未指派'}
            </p>
            {!flight && ['待取餐', '待分配'].includes(o.state) && (
              <div className="fx-tools">
                <button onClick={() => edit({ type: 'order', item: o })}>编辑 / 派单</button>
                <button onClick={() => cancel(o)}>取消订单</button>
              </div>
            )}
          </div>
        )}
      </section>
    )
  }
  function fields(d: Editor) {
    const item = d.item
    return (
      <form
        onSubmit={(e) => {
          e.preventDefault()
          submit(d)
        }}
      >
        <div className="fx-row">
          <h2>
            {d.type === 'order'
              ? orders.some((o) => o.id === item.id)
                ? '编辑订单'
                : '新建订单'
              : d.type === 'shop'
                ? '新增商家'
                : '新增骑手'}
          </h2>
          <button type="button" aria-label="关闭" onClick={() => edit(undefined)}>
            <X />
          </button>
        </div>
        {d.type === 'order' ? (
          <>
            <label>
              取餐商家
              <select
                value={d.item.store}
                onChange={(e) => {
                  const s = stores.find((x) => x.id === +e.target.value)!
                  edit({ type: 'order', item: { ...d.item, store: s.id, food: s.food } })
                }}
              >
                {stores.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
            </label>
            <label>
              餐品
              <input
                required
                maxLength={42}
                value={d.item.food}
                onChange={(e) => edit({ ...d, item: { ...d.item, food: e.target.value } })}
              />
            </label>
            <label>
              配送地址
              <input
                maxLength={46}
                required
                placeholder="手动填写后在地图标点，或选择下方地点"
                value={d.item.address}
                onChange={(e) => edit({ ...d, item: { ...d.item, address: e.target.value } })}
              />
            </label>
            <div className="fx-row">
              <label>
                配送费（元）
                <input
                  type="number"
                  min="1"
                  max="999"
                  required
                  value={d.item.fee || ''}
                  onChange={(e) => edit({ ...d, item: { ...d.item, fee: +e.target.value } })}
                />
              </label>
              <label>
                派单骑手
                <select
                  value={d.item.rider}
                  onChange={(e) => edit({ ...d, item: { ...d.item, rider: +e.target.value } })}
                >
                  <option value={0}>暂不分配</option>
                  {riders
                    .filter((r) => r.online)
                    .map((r) => (
                      <option key={r.id} value={r.id}>
                        {r.name} · {count(r)} 单
                      </option>
                    ))}
                </select>
              </label>
            </div>
            <label className="fx-check">
              <input
                type="checkbox"
                checked={d.item.urgent}
                onChange={(e) => edit({ ...d, item: { ...d.item, urgent: e.target.checked } })}
              />
              加急订单
            </label>
          </>
        ) : d.type === 'shop' ? (
          <>
            <label>
              商家名称
              <input
                maxLength={28}
                required
                value={d.item.name}
                onChange={(e) => edit({ ...d, item: { ...d.item, name: e.target.value } })}
              />
            </label>
            <label>
              主打餐品
              <input
                required
                maxLength={32}
                value={d.item.food}
                onChange={(e) => edit({ ...d, item: { ...d.item, food: e.target.value } })}
              />
            </label>
          </>
        ) : (
          <label>
            骑手姓名
            <input
              required
              maxLength={10}
              value={d.item.name}
              onChange={(e) => edit({ ...d, item: { ...d.item, name: e.target.value } })}
            />
          </label>
        )}
        <div className="fx-row">
          <label>
            路网位置
            <select
              value={item.node}
              onChange={(e) => {
                const p = seed.places.find((x) => x.node === +e.target.value)!
                edit({
                  ...d,
                  item: { ...item, node: p.node, ...(d.type === 'order' ? { address: p.name } : {}) },
                } as Editor)
              }}
            >
              {!seed.places.some((p) => p.node === item.node) && (
                <option disabled value={item.node}>
                  {item.node < 0 ? '选择地点' : '地图标记点'}
                </option>
              )}
              {seed.places.map((p) => (
                <option key={p.name} value={p.node}>
                  {p.name}
                </option>
              ))}
            </select>
          </label>
          <button type="button" onClick={() => pick(true)}>
            <MapPin />
            地图选点
          </button>
        </div>
        {note && <p role="alert">{note}</p>}
        <button className="fx-green" type="submit">
          保存
        </button>
      </form>
    )
  }
  const orderTools = (
    <>
      <div className="fx-row">
        <h2>
          配送订单 <small>{list.length}</small>
        </h2>
        <button className="fx-green" disabled={!!flight} onClick={newOrder}>
          <Plus />
          新建订单
        </button>
      </div>
      <label className="fx-search">
        <Search />
        <input placeholder="搜索订单号、商家、地址" value={query} onChange={(e) => search(e.target.value)} />
      </label>
      <div className="fx-tabs">
        {(map ? ['全部', '待分配', '待取餐', '配送中'] : categories).map((x) => (
          <button key={x} aria-pressed={category === x} onClick={() => filter(x)}>
            {x}
          </button>
        ))}
      </div>
    </>
  )
  const auto = (
    <button className="fx-auto" disabled={!!flight || !pending.length} onClick={assign}>
      <Route />
      智能派单 · {pending.length} 笔待分配
    </button>
  )
  const timeSaved = original.distance - trip.distance
  return (
    <div className="fx" data-tab={tab}>
      <header>
        <button className="fx-brand" onClick={() => go(0)}>
          <i>
            <Bike />
          </i>
          蜂行 <span>SwiftRoute</span>
        </button>
        <nav>
          {nav.map((name, i) => {
            const Icon = icons[i]
            return (
              <button key={name} aria-current={tab === i ? 'page' : undefined} onClick={() => go(i)}>
                <Icon />
                {name}
              </button>
            )
          })}
        </nav>
        <div className="fx-region">
          <MapPin />
          上海 · 黄浦 <b>模拟</b>
        </div>
      </header>
      {map ? (
        <main className="fx-stage">
          <MapView
            data={data}
            trip={trip}
            meters={meters}
            rider={rider}
            riders={riders}
            stores={stores}
            focus={spot}
            dark={dark}
            showStores={!picking}
            picking={picking}
            onRider={(id) => {
              if (!picking) setRider(id)
            }}
            onOrder={(id) => {
              if (picking) return
              search('')
              filter('全部')
              inspect(id)
              expand(true)
              setTimeout(
                () =>
                  document.querySelector('.fx-order[data-open=true]')?.scrollIntoView({ block: 'nearest' }),
                100,
              )
            }}
            onPick={(p) => {
              if (!editor) return
              const node = g.nearest(p)
              if (dist(p, data.points[node]) > 240) return notify('请在街道附近选择位置')
              edit({
                ...editor,
                item: {
                  ...editor.item,
                  node,
                  ...(editor.type === 'order'
                    ? { address: (editor.item.node === node && editor.item.address) || '地图选点 ' + node }
                    : {}),
                },
              } as Editor)
              pick(false)
            }}
          />
          {picking ? (
            <div className="fx-picking">
              点击街道选择位置<button onClick={() => pick(false)}>返回表单</button>
            </div>
          ) : (
            <>
              <aside className="fx-float fx-panel" data-expanded={expanded}>
                <button className="fx-collapse" onClick={() => expand(!expanded)}>
                  <ClipboardList />
                  配送订单 · {orders.length}
                  <ChevronDown />
                </button>
                {orderTools}
                <div className="fx-list">{list.length ? list.map(itemCard) : <p>暂无匹配的订单</p>}</div>
                {auto}
              </aside>
              <div className="fx-float fx-status">
                {[
                  ['在线骑手', riders.filter((r) => r.online).length],
                  ['待分配', pending.length],
                  ['配送中', shown.filter((o) => o.state === '配送中').length],
                  ['已送达', finished.length],
                ].map(([k, v]) => (
                  <button
                    key={k}
                    onClick={() => {
                      go(k === '在线骑手' ? 2 : 1)
                      if (k !== '在线骑手') filter(String(k))
                    }}
                  >
                    <small>{k}</small>
                    <b>{v}</b>
                  </button>
                ))}
              </div>
              <section className="fx-float fx-player">
                <div className="fx-row">
                  <div className="fx-tools">
                    <i className="fx-avatar">{rider.name[0]}</i>
                    <select
                      aria-label="调度骑手"
                      disabled={!!flight}
                      value={riderId}
                      onChange={(e) => setRider(+e.target.value)}
                    >
                      {riders
                        .filter((r) => r.online || r.id === riderId)
                        .map((r) => (
                          <option key={r.id} value={r.id}>
                            {r.name} · {count(r)} 单
                          </option>
                        ))}
                    </select>
                  </div>
                  <button
                    className="fx-journey"
                    aria-label="取送顺序"
                    disabled={!trip.stops.length}
                    onClick={() => itinerary.current?.showModal()}
                  >
                    {km(trip.distance - meters)} <small>约 {minutes(trip.distance - meters)} 分钟</small>
                    <ChevronRight />
                  </button>
                  <button className="fx-lab-link" disabled={!!flight} onClick={() => go(4)}>
                    <FlaskConical />
                    {flight?.replay ? '历史回放' : strategies[method]}
                    <ChevronRight />
                  </button>
                </div>
                <div className="fx-progress">
                  <i style={{ width: (meters / Math.max(1, trip.distance)) * 100 + '%' }} />
                </div>
                <div className="fx-row">
                  <small>
                    {flight
                      ? (flight.replay ? '回放 · ' : '配送 · ') +
                        trip.arrival.filter((d) => d <= meters).length +
                        ' / ' +
                        trip.stops.length +
                        ' 站'
                      : !assigned.length
                        ? '请先分配订单'
                        : timeSaved >= 0
                          ? '比原序缩短 ' + km(timeSaved)
                          : '比原序多 ' + km(-timeSaved)}
                  </small>
                  <div className="fx-tools">
                    <select value={speed} aria-label="播放速度" onChange={(e) => setSpeed(+e.target.value)}>
                      {[1, 2, 5, 10].map((v) => (
                        <option value={v} key={v}>
                          {v}×
                        </option>
                      ))}
                    </select>
                    {flight && (
                      <button
                        title="跳至结束"
                        aria-label="跳至结束"
                        onClick={() => done(flight.run, flight.replay)}
                      >
                        <SkipForward />
                      </button>
                    )}
                    <button className="fx-green" disabled={!flight && !assigned.length} onClick={dispatch}>
                      {flight?.playing ? <Pause /> : <Play />}
                      {flight ? (flight.playing ? '暂停' : '继续') : '开始配送'}
                    </button>
                  </div>
                </div>
              </section>
            </>
          )}
        </main>
      ) : (
        <article key={tab} className="fx-main">
          <div className="fx-row">
            <h1>{nav[tab]}</h1>
            <div className="fx-tools">
              {tab === 2 && (
                <button
                  className="fx-green"
                  disabled={!!flight}
                  onClick={() =>
                    edit({ type: 'rider', item: { id: riders.length + 1, name: '', node: -1, online: true } })
                  }
                >
                  <Plus />
                  新增骑手
                </button>
              )}
              {tab === 3 && (
                <button
                  className="fx-green"
                  disabled={!!flight}
                  onClick={() =>
                    edit({ type: 'shop', item: { id: stores.length + 1, name: '', food: '', node: -1 } })
                  }
                >
                  <Plus />
                  新增商家
                </button>
              )}
              <button onClick={() => go(0)}>
                <MapPinned />
                返回地图
              </button>
            </div>
          </div>
          {flight && <p>当前正在{flight.replay ? '回放' : '配送'}，结束后可继续编辑或派单。</p>}
          {tab === 1 && (
            <section className="fx-paper">
              {orderTools}
              {auto}
              <div className="fx-cards">{list.map(itemCard)}</div>
              {!list.length && <p>暂无匹配订单</p>}
            </section>
          )}
          {tab === 2 && (
            <div className="fx-cards">
              {riders.map((r) => (
                <section key={r.id} className="fx-paper">
                  <div className="fx-row">
                    <i className="fx-avatar">{r.name[0]}</i>
                    <h2>{r.name}</h2>
                    <b>{r.online ? '在线' : '休息中'}</b>
                  </div>
                  <p>
                    负责 {count(r)} 单 / 8 单　已送达 {finished.filter((o) => o.rider === r.id).length} 单
                  </p>
                  <div className="fx-tools">
                    <button
                      disabled={!!flight || !r.online}
                      onClick={() => {
                        setRider(r.id)
                        go(0)
                      }}
                    >
                      <LocateFixed />
                      查看路线
                    </button>
                    <button
                      disabled={
                        !!flight || count(r) > 0 || (r.online && riders.filter((x) => x.online).length === 1)
                      }
                      onClick={() => {
                        if (riderId === r.id && r.online)
                          setRider(riders.find((x) => x.online && x.id !== r.id)!.id)
                        team(riders.map((x) => (x === r ? { ...r, online: !r.online } : x)))
                      }}
                    >
                      {r.online ? '下线' : '上线'}
                    </button>
                  </div>
                </section>
              ))}
            </div>
          )}
          {tab === 3 && (
            <div className="fx-cards">
              {stores.map((s) => (
                <section className="fx-paper" key={s.id}>
                  <Shop />
                  <h2>{s.name}</h2>
                  <p>
                    {s.food} · 累计 {orders.filter((o) => o.store === s.id && o.state !== '已取消').length} 单
                  </p>
                  <button
                    onClick={() => {
                      go(1)
                      search(s.name)
                    }}
                  >
                    查看商家订单
                    <ArrowRight />
                  </button>
                </section>
              ))}
            </div>
          )}
          {tab === 4 && (
            <>
              <div className="fx-row">
                <select aria-label="实验骑手" value={riderId} onChange={(e) => setRider(+e.target.value)}>
                  {riders
                    .filter((r) => r.online)
                    .map((r) => (
                      <option key={r.id} value={r.id}>
                        {r.name} · {count(r)} 单
                      </option>
                    ))}
                </select>
                <span>原序距离 {km(original.distance)}</span>
              </div>
              <Lab
                key={riderId}
                results={results}
                count={assigned.length}
                config={config}
                save={configure}
                method={method}
                apply={(i) => {
                  select(i)
                  go(0)
                }}
              />
            </>
          )}
          {tab === 5 && (
            <>
              <div className="fx-cards">
                {[
                  ['完成订单', finished.length + ' 单'],
                  ['配送里程', km(history.reduce((n, h) => n + h.trip.distance, 0))],
                  ['累计配送费', '¥' + finished.reduce((n, o) => n + o.fee, 0)],
                ].map(([title, v]) => (
                  <section className="fx-paper" key={title}>
                    <small>{title}</small>
                    <h1>{v}</h1>
                  </section>
                ))}
              </div>
              <section className="fx-paper">
                <h2>配送记录</h2>
                {!history.length && <p>完成配送后可在此查看批次、里程和轨迹回放。</p>}
                {history.map((r, i) => (
                  <div className="fx-row fx-log" key={i}>
                    <strong>
                      {riders.find((x) => x.id === r.rider)?.name} · {r.strategy}
                    </strong>
                    <span>
                      {r.time}　{r.trip.stops.length / 2} 单
                    </span>
                    <span>
                      {km(r.trip.distance)} · 原序 {km(r.original)}
                    </span>
                    <button
                      disabled={!!flight}
                      onClick={() => {
                        setRider(r.rider)
                        fly({ run: r, replay: true, playing: true, meters: 0 })
                        go(0)
                      }}
                    >
                      <History />
                      轨迹回放
                    </button>
                  </div>
                ))}
              </section>
              <p>
                配送时间按 18 km/h
                匀速估算，动画做时间压缩。路网按双向简化，不含限行、红灯、实时交通等因素，仅作教学模拟。
              </p>
            </>
          )}
        </article>
      )}
      <dialog ref={itinerary} aria-label="配送路线明细" onCancel={(e) => e.stopPropagation()}>
        <div className="fx-itinerary">
          <div className="fx-row">
            <h2>取送顺序</h2>
            <button aria-label="关闭路线" onClick={() => itinerary.current?.close()}>
              <X />
            </button>
          </div>
          <p>
            {rider.name} · {flight?.run.strategy || strategies[method]} · 全程 {km(trip.distance)}
          </p>
          {trip.stops.map((s, i) => (
            <div key={i} className="fx-step">
              <i data-pick={s.pickup}>{i + 1}</i>
              <div>
                <strong>{s.name}</strong>
                <p>
                  {s.pickup ? '取餐' : '送达'} · #{s.order}
                </p>
              </div>
              <b>{flight && trip.arrival[i] <= meters ? '已到达' : km(trip.arrival[i])}</b>
            </div>
          ))}
          <small>距离从起点累计，送达时间按 18 km/h 估算。</small>
        </div>
      </dialog>
      <dialog
        ref={dialog}
        onCancel={(e) => {
          e.stopPropagation()
          edit(undefined)
        }}
      >
        {editor && fields(editor)}
      </dialog>
      {note && (!editor || picking) && (
        <div role="status" className="fx-toast">
          {note}
        </div>
      )}
    </div>
  )
}
