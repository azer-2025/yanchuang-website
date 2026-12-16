import { useEffect, useRef, useState } from 'react'
import {
  AudioLines,
  MapPin,
  Search,
  Ticket,
  Heart,
  ArrowLeft,
  ChevronRight,
  ChevronLeft,
  ChevronDown,
  ArrowRight,
  UserRound,
  Settings2,
  Clock3,
  Mic2,
  X,
  ArrowUpRight,
  Disc3,
} from 'lucide-react'
import { art, cities, genres, shows } from './program'
import { type EventInfo, type Seat, type Order, type Status, book, transition, status, when } from './tickets'
import Venue from './Venue'
import { Wallet, Management, OrderPage } from './BoxOffice'
import './sound.css'

type Page = 'home' | 'browse' | 'detail' | 'artist' | 'venue' | 'wallet' | 'order' | 'me' | 'admin'
export default function SoundWave() {
  const [events, save] = useState(shows),
    [orders, store] = useState<Order[]>([]),
    [likes, like] = useState<string[]>([])
  const [page, set] = useState<Page>('home'),
    [city, locationFilter] = useState('全国'),
    [genre, filter] = useState('全部'),
    [term, search] = useState(''),
    [sort, orderBy] = useState('推荐')
  const [index, slide] = useState(0),
    [id, select] = useState(shows[0].id),
    [date, pick] = useState(''),
    [oid, open] = useState(''),
    [now, tick] = useState(Date.now),
    [message, warn] = useState('')
  const root = useRef<HTMLDivElement>(null),
    input = useRef<HTMLInputElement>(null),
    backTo = useRef<{ page: Page; y: number }>({ page: 'home', y: 0 })
  const event = events.find((e) => e.id === id)!,
    current = orders.find((o) => o.id === oid)
  const published = events.filter((e) => e.published),
    local = published.filter((e) => city === '全国' || city === e.city)
  const highlights = local.filter((e) => ['2', '23', '5', '19', '15'].includes(e.photo)),
    slides = highlights.length ? highlights : local.slice(0, 4)
  const hero = slides[index % slides.length]
  const items = local.filter(
    (e) =>
      (genre === '全部' || e.genre === genre) &&
      [e.artist, e.title, e.english, e.venue, e.city, e.genre]
        .join(' ')
        .toLowerCase()
        .includes(term.trim().toLowerCase()),
  )
  if (sort === '时间') items.sort((a, b) => a.dates[0].localeCompare(b.dates[0]))
  if (sort === '低价') items.sort((a, b) => a.price - b.price)
  const pending = orders.some((o) => status(o, now) === '待付款')
  useEffect(() => {
    if (!pending) return
    const timer = setInterval(() => tick(Date.now()), 1000)
    return () => clearInterval(timer)
  }, [pending])
  function go(p: Page, y = 0) {
    warn('')
    tick(Date.now())
    set(p)
    if (root.current) root.current.scrollTop = y
  }
  function home() {
    filter('全部')
    search('')
    go('home')
  }
  function browse(g = '全部', q = '') {
    filter(g)
    search(q)
    go('browse')
  }
  function detail(e: EventInfo) {
    if (page !== 'artist' && page !== 'detail') backTo.current = { page, y: root.current?.scrollTop || 0 }
    select(e.id)
    pick(e.dates[0])
    go('detail')
  }
  function reserve(e: EventInfo) {
    if (page !== 'detail') {
      backTo.current = { page, y: root.current?.scrollTop || 0 }
      select(e.id)
      pick(e.dates[0])
    }
    go('venue')
  }
  function back() {
    if (page === 'venue') go('detail')
    else if (page === 'artist') go('detail')
    else if (page === 'detail') {
      const target = backTo.current
      go(target.page)
      requestAnimationFrame(() => {
        if (root.current) root.current.scrollTop = target.y
      })
    } else if (page === 'order') go('wallet')
    else if (page === 'admin') go('me')
    else home()
  }
  function toggle(e: EventInfo) {
    like(likes.includes(e.id) ? likes.filter((x) => x !== e.id) : [...likes, e.id])
  }
  function favorite(e: EventInfo) {
    return (
      <button
        className="sw-favorite"
        aria-label={(likes.includes(e.id) ? '取消收藏' : '收藏') + e.title}
        aria-pressed={likes.includes(e.id)}
        onClick={() => toggle(e)}
      >
        <Heart fill={likes.includes(e.id) ? 'currentColor' : 'none'} />
      </button>
    )
  }
  function view(o: Order) {
    open(o.id)
    go('order')
  }
  function create(list: Seat[]) {
    try {
      const o = book(event, date, list, orders, Date.now())
      store([o, ...orders])
      view(o)
    } catch (e) {
      warn(e instanceof Error ? e.message : '选座失败')
    }
  }
  function change(next: Status) {
    const time = Date.now()
    store((all) => all.map((o) => (o.id === oid ? transition(o, next, time) : o)))
    tick(time)
  }
  function cards(list: EventInfo[]) {
    return list.length ? (
      <div className="sw-cards">
        {list.map((e) => (
          <article key={e.id}>
            <button className="sw-card" onClick={() => detail(e)}>
              <div className={'sw-cover sw-photo-' + e.photo}>
                <img src={art(e.photo)} loading="lazy" alt="" />
                <span>{e.genre}</span>
                <div>
                  <strong>{e.english}</strong>
                  <em>{e.title}</em>
                </div>
              </div>
              <h3>
                {e.artist} · {e.title}
              </h3>
              <p>
                {e.city}　{e.dates[0].slice(0, 10).replaceAll('-', '.')}
              </p>
              <b>
                ¥{e.price} <small>起</small>
              </b>
            </button>
            {favorite(e)}
          </article>
        ))}
      </div>
    ) : (
      <div className="sw-empty">
        <Disc3 />
        <p>没有匹配的演出</p>
        <button
          className="sw-ghost"
          onClick={() => {
            locationFilter('全国')
            browse()
          }}
        >
          浏览全部演出
        </button>
      </div>
    )
  }
  const nav = ['发现', ...genres]
  const searchActive = page === 'browse' && term !== ''
  return (
    <div className="sw" ref={root}>
      <header className="sw-nav">
        <button className="sw-logo" onClick={home} aria-label="声浪首页">
          <AudioLines strokeWidth={3} />
          声浪 <b>SOUNDWAVE</b>
        </button>
        <label className="sw-location">
          <MapPin />
          <select
            aria-label="选择城市"
            value={city}
            onChange={(e) => {
              locationFilter(e.target.value)
              slide(0)
              if (page !== 'browse') home()
            }}
          >
            {['全国', ...cities].map((c) => (
              <option key={c}>{c}</option>
            ))}
          </select>
          <ChevronDown />
        </label>
        <nav>
          {nav.map((n, i) => (
            <button
              key={n}
              aria-current={
                (i === 0 ? page === 'home' : page === 'browse' && genre === n) ? 'page' : undefined
              }
              onClick={() => (i ? browse(n) : home())}
            >
              {n}
            </button>
          ))}
        </nav>
        <div className="sw-tools">
          <button
            aria-label="搜索演出"
            onClick={() => {
              browse()
              requestAnimationFrame(() => input.current?.focus())
            }}
          >
            <Search />
          </button>
          <button className="sw-wallet" aria-label="我的票夹" onClick={() => go('wallet')}>
            <Ticket />
            <span>我的票夹</span>
            {orders.some((o) => status(o, now) === '待付款') && <i />}
          </button>
          <button className="sw-user" aria-label="个人中心" onClick={() => go('me')}>
            <UserRound />
          </button>
        </div>
      </header>
      {page === 'home' && hero && (
        <section key={hero.id} className="sw-hero">
          <img className="sw-backdrop" src={art(hero.photo)} alt="" fetchPriority="high" />
          <div className="sw-hero-text">
            <div className="sw-kicker">
              <i />
              巡演精选 <span>/</span> LIVE 2027
            </div>
            <h1>{hero.title}</h1>
            <div className="sw-english">
              {hero.english} <span>TOUR</span>
            </div>
            <p>
              {hero.artist}　·　{hero.city} {hero.venue}　·　{hero.dates[0].slice(0, 10).replaceAll('-', '.')}
            </p>
            <div className="sw-tools">
              <button className="sw-primary" onClick={() => reserve(hero)}>
                <Ticket />
                立即购票
              </button>
              <button className="sw-ghost" onClick={() => detail(hero)}>
                演出详情 <ArrowUpRight />
              </button>
              {favorite(hero)}
            </div>
          </div>
          {slides.length > 1 && (
            <div className="sw-pager">
              <b>0{(index % slides.length) + 1}</b>
              <div>
                {slides.map((e, i) => (
                  <button
                    key={e.id}
                    aria-label={'切换到' + e.title}
                    aria-current={hero === e ? 'true' : undefined}
                    onClick={() => slide(i)}
                  />
                ))}
              </div>
              <span>0{slides.length}</span>
              <button aria-label="上一场" onClick={() => slide((index + slides.length - 1) % slides.length)}>
                <ChevronLeft />
              </button>
              <button aria-label="下一场" onClick={() => slide((index + 1) % slides.length)}>
                <ChevronRight />
              </button>
            </div>
          )}
        </section>
      )}
      <main className={'sw-content sw-' + page} key={page}>
        {page !== 'home' && (
          <button className="sw-back" onClick={back}>
            <ArrowLeft />
            {page === 'order' ? '我的票夹' : page === 'venue' || page === 'artist' ? '演出详情' : '返回'}
          </button>
        )}
        {message && <p role="alert">{message}</p>}
        {page === 'home' && (
          <>
            <div className="sw-row sw-heading">
              <h2>
                热门演出 <small>HOT SHOWS</small>
              </h2>
              <button onClick={() => browse()}>
                全部演出 <ChevronRight />
              </button>
            </div>
            {cards(
              local
                .filter((e) => e !== hero)
                .slice(0, 6)
                .concat(local.length <= 6 && hero ? [hero] : []),
            )}
            <div className="sw-row sw-heading">
              <h2>
                近期档期 <small>CALENDAR</small>
              </h2>
            </div>
            {local
              .slice()
              .sort((a, b) => a.dates[0].localeCompare(b.dates[0]))
              .slice(0, 5)
              .map((e) => (
                <button className="sw-schedule" key={e.id} onClick={() => detail(e)}>
                  <strong>{e.dates[0].slice(5, 10).replace('-', '.')}</strong>
                  <img src={art(e.photo)} alt="" />
                  <b>
                    {e.title} · {e.artist}
                  </b>
                  <span>
                    {e.city}　{e.venue}
                  </span>
                  <em>¥{e.price} 起</em>
                  <ArrowUpRight />
                </button>
              ))}
            <div className="sw-row sw-heading">
              <h2>
                {local.length > 6 ? '更多现场' : '其他城市'} <small>EXPLORE</small>
              </h2>
            </div>
            {cards(
              local.length > 6
                ? local
                    .filter((e) => e !== hero)
                    .slice(6)
                    .concat(hero ? [hero] : [])
                : published.filter((e) => !local.includes(e)).slice(0, 6),
            )}
          </>
        )}
        {page === 'browse' && (
          <div className="sw-stack">
            <div className="sw-row">
              <h1>{searchActive ? '搜索结果' : genre === '全部' ? '探索演出' : genre}</h1>
              <label className="sw-search">
                <Search />
                <input
                  placeholder="搜索演出、艺人或场馆"
                  aria-label="演出关键词"
                  value={term}
                  ref={input}
                  onChange={(e) => search(e.target.value)}
                />
                {term && (
                  <button onClick={() => search('')} aria-label="清除">
                    <X />
                  </button>
                )}
              </label>
            </div>
            <div className="sw-row">
              <div className="sw-tools">
                {['全部', ...genres].map((g) => (
                  <button key={g} className="sw-chip" aria-pressed={g === genre} onClick={() => filter(g)}>
                    {g}
                  </button>
                ))}
              </div>
              <div className="sw-tools">
                <small>{items.length} 场演出</small>
                <select value={sort} aria-label="排序" onChange={(e) => orderBy(e.target.value)}>
                  <option value="推荐">综合推荐</option>
                  <option value="时间">日期优先</option>
                  <option value="低价">价格从低到高</option>
                </select>
              </div>
            </div>
            {cards(items)}
          </div>
        )}
        {page === 'detail' && (
          <>
            <div className="sw-feature">
              <img src={art(event.photo)} alt={event.title} />
              <div className="sw-stack">
                <div className="sw-kicker">
                  {event.genre} / {event.english}
                </div>
                <h1>{event.title}</h1>
                <button className="sw-artist-link" onClick={() => go('artist')}>
                  <Mic2 />
                  {event.artist}
                  <ChevronRight />
                </button>
                <p>
                  <MapPin />
                  {event.city} · {event.venue}
                </p>
                <p>
                  <Clock3 />约 {event.duration} 分钟
                </p>
                <div className="sw-tools">
                  {event.dates.map((d) => (
                    <button key={d} className="sw-chip" aria-pressed={date === d} onClick={() => pick(d)}>
                      {when(d)}
                    </button>
                  ))}
                </div>
                <div className="sw-tools">
                  <button className="sw-primary" onClick={() => reserve(event)}>
                    选座购票　¥{event.price} 起 <ArrowRight />
                  </button>
                  {favorite(event)}
                </div>
              </div>
            </div>
            <div className="sw-grid sw-copy">
              <section>
                <h2>演出介绍</h2>
                <p>{event.description}</p>
              </section>
              <section>
                <h2>购票须知</h2>
                <p>
                  每单限购 4 张。下单后锁座 5
                  分钟，模拟支付后可在票夹中查看、整单退票。此为虚构演出，电子票不具入场效力。
                </p>
              </section>
            </div>
          </>
        )}
        {page === 'artist' && (
          <>
            <div className="sw-profile">
              <img src={art(event.photo)} alt="" />
              <div>
                <h1>{event.artist}</h1>
                <p>{event.bio}</p>
              </div>
            </div>
            <div className="sw-heading">
              <h2>在售演出</h2>
            </div>
            {cards(published.filter((e) => e.artist === event.artist))}
          </>
        )}
        {page === 'venue' && (
          <Venue event={event} date={date} change={pick} orders={orders} now={now} checkout={create} />
        )}
        {page === 'order' && current && (
          <OrderPage key={current.id} order={current} now={now} change={change} wallet={() => go('wallet')} />
        )}
        {page === 'wallet' && <Wallet orders={orders} now={now} open={view} discover={home} />}
        {page === 'me' && (
          <>
            <div className="sw-row">
              <div>
                <h1>我的声浪</h1>
                <p>体验账户 · 退出后清除本次记录</p>
              </div>
              <div className="sw-tools">
                <button className="sw-ghost" onClick={() => go('wallet')}>
                  <Ticket />
                  我的订单（{orders.length}）
                </button>
                <button className="sw-ghost" onClick={() => go('admin')}>
                  <Settings2 />
                  演出管理
                </button>
              </div>
            </div>
            <div className="sw-heading">
              <h2>收藏的演出</h2>
            </div>
            {likes.length ? (
              cards(published.filter((e) => likes.includes(e.id)))
            ) : (
              <p>点击海报上的爱心，把想看的演出留在这里。</p>
            )}
          </>
        )}
        {page === 'admin' && (
          <Management
            events={events}
            orders={orders}
            now={now}
            update={(e) =>
              save((old) =>
                old.some((x) => x.id === e.id) ? old.map((x) => (x.id === e.id ? e : x)) : [e, ...old],
              )
            }
          />
        )}
      </main>
      <footer>
        <span>声浪 SOUNDWAVE　/　模拟票务系统</span>
        <span>
          艺人和演出均为虚构　·　
          <a href="/media/sound-wave/credits.txt" target="_blank" rel="noreferrer">
            现场照片来源
          </a>
        </span>
      </footer>
    </div>
  )
}
