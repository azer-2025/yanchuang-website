import { useState, useMemo, useLayoutEffect, useRef } from 'react'
import {
  ScanLine,
  SquareParking,
  Camera,
  Route,
  History,
  ChevronRight,
  MapPin,
  ArrowRight,
  CarFront,
  Scan,
  ZoomIn,
  ZoomOut,
  Download,
  Zap,
  Check,
  PanelTop,
  Navigation,
  LogOut,
  Search,
} from 'lucide-react'
import { bays, seed, x, y, scene, best, code, path } from './lot'
import { decode, scan } from './vision'
import './park.css'
const tabs = ['车位监控', '图像识别', '停车引导', '出入记录']
const zones = ['A 区 · 北广场', 'B 区 · 商业街', 'C 区 · 南广场']
const modes = ['全部车位', '仅看空位', '充电车位']
const time = (n: number) => new Date(n).toLocaleTimeString('zh-CN', { hour12: false })
type Visit = { zone: number; i: number; plate: string; start: number; end?: number }
function Frame({ image }: { image: HTMLCanvasElement }) {
  const ref = useRef<HTMLCanvasElement>(null)
  useLayoutEffect(() => {
    const c = ref.current!
    c.width = image.width
    c.height = image.height
    c.getContext('2d')!.drawImage(image, 0, 0)
  }, [image])
  return <canvas ref={ref} />
}
export default function ParkVision() {
  const [tab, page] = useState(0),
    [zone, setZone] = useState(0),
    [selected, select] = useState(2)
  const [visits, save] = useState<Visit[]>(() =>
    seed.flatMap((row, zone) =>
      row.map((i, j) => ({
        zone,
        i,
        plate: '沪' + 'ABC'[zone] + '·' + (81650 + zone * 135 + i * 27),
        start: Date.now() - (10 + j * 13 + zone * 4) * 60000,
      })),
    ),
  )
  const [mode, filter] = useState(0),
    [east, side] = useState(false),
    [charging, charge] = useState(false),
    [plate, type] = useState(''),
    [zoom, scale] = useState(false)
  const [query, search] = useState(''),
    [status, show] = useState(0),
    [msg, say] = useState('')
  const [pair, files] = useState<(HTMLCanvasElement | undefined)[]>([]),
    [scores, result] = useState<number[]>(),
    [threshold, limit] = useState(22),
    [changes, correct] = useState<Record<number, boolean>>({}),
    [pending, wait] = useState(false)
  const [sample, swap] = useState(false),
    [source, upload] = useState(false)
  const active = useMemo(() => visits.filter((v) => v.zone === zone && !v.end), [zone, visits])
  const busy = useMemo(() => active.map((v) => v.i), [active])
  const current = active.find((v) => v.i === selected)
  const image = useMemo(() => scene(busy, zone), [busy, zone])
  const next = useMemo(
    () =>
      scene(
        bays.filter((i) => seed[zone].includes((i + 2) % 12)),
        zone,
      ),
    [zone],
  )
  const preview = source ? pair[1] : sample ? next : image
  const flagged = (i: number) => changes[i] ?? (scores?.[i] ?? 0) >= threshold
  const detected = bays.filter(flagged)
  const free = 12 - busy.length,
    guide = tab === 2,
    vision = tab === 1
  const route = path(selected, east)
  const choice = best(busy, east, charging)
  const available = !current && (!charging || selected % 6 === 5)
  const records = visits
    .filter(
      (v) =>
        (!status || (status === 1 ? !v.end : !!v.end)) &&
        (code(v.zone, v.i) + v.plate).includes(query.toUpperCase().trim()),
    )
    .sort((a, b) => (b.end ?? b.start) - (a.end ?? a.start))
  function clearScan() {
    result(undefined)
    correct({})
    say('')
  }
  function go(n: number) {
    if (pending) return
    say('')
    page(n)
    scale(false)
    filter(0)
    if (n === 2) {
      charge(false)
      if (current) select(Math.max(0, best(busy, east, false)))
    }
    if (n === 1) {
      clearScan()
      files([])
      upload(false)
      swap(false)
    }
  }
  function update(ids: number[], name = '识别入场') {
    const now = Date.now()
    save([
      ...visits.map((v) => (v.zone === zone && !v.end && !ids.includes(v.i) ? { ...v, end: now } : v)),
      ...ids.filter((i) => !busy.includes(i)).map((i) => ({ zone, i, start: now, plate: name })),
    ])
  }
  async function detect() {
    clearScan()
    wait(true)
    try {
      const empty = source ? pair[0] : scene([], zone)
      if (!empty || !preview) throw Error('请先选择空场和当前两张图片')
      result(await scan(empty, preview, source))
    } catch (e) {
      say(e instanceof Error ? e.message : '识别失败，请重试')
    } finally {
      wait(false)
    }
  }
  function exportRecords() {
    const lines = records.map((v) =>
      [
        code(v.zone, v.i),
        v.plate,
        new Date(v.start).toLocaleString('zh-CN'),
        v.end ? new Date(v.end).toLocaleString('zh-CN') : '在场',
      ].join(','),
    )
    const a = document.createElement('a')
    a.href = URL.createObjectURL(
      new Blob(['\uFEFF车位,车辆,入场,出场\n' + lines.join('\n')], { type: 'text/csv;charset=utf-8' }),
    )
    a.download = '泊视-出入记录.csv'
    a.click()
    setTimeout(() => URL.revokeObjectURL(a.href), 1000)
  }
  const selectedCode = code(zone, selected)
  const list = vision ? detected : busy
  return (
    <div className="pv">
      <header>
        <strong>
          <SquareParking />
          泊视 <em>ParkVision</em>
        </strong>
        <nav>
          {tabs.map((name, i) => {
            const Icon = [PanelTop, ScanLine, Route, History][i]
            return (
              <button key={name} disabled={pending} aria-pressed={tab === i} onClick={() => go(i)}>
                <Icon />
                {name}
              </button>
            )
          })}
        </nav>
        <small>
          <i />
          本地模拟
        </small>
      </header>
      <main key={tab}>
        <div className="pv-title">
          <div>
            <small>
              <MapPin />
              上海 · 云河中心
            </small>
            <h1>{['停车场总览', '车位状态识别', '智能停车引导', '车辆出入记录'][tab]}</h1>
          </div>
          {tab === 3 ? (
            <button className="pv-fill" disabled={!records.length} onClick={exportRecords}>
              <Download />
              导出 CSV
            </button>
          ) : (
            <div className="pv-zones">
              {zones.map((z, j) => (
                <button
                  key={z}
                  disabled={pending}
                  aria-pressed={j === zone}
                  onClick={() => {
                    setZone(j)
                    clearScan()
                    select(
                      Math.max(
                        0,
                        best(
                          visits.filter((v) => v.zone === j && !v.end).map((v) => v.i),
                          east,
                          guide && charging,
                        ),
                      ),
                    )
                  }}
                >
                  {z}
                </button>
              ))}
            </div>
          )}
        </div>
        {tab === 3 ? (
          <section className="pv-log">
            <div className="pv-bar">
              <label>
                <Search />
                <input placeholder="搜索车牌或车位" value={query} onChange={(e) => search(e.target.value)} />
              </label>
              <select value={status} onChange={(e) => show(+e.target.value)} aria-label="车辆状态">
                <option value="0">全部 · {visits.length}</option>
                <option value="1">在场</option>
                <option value="2">已离场</option>
              </select>
            </div>
            {records.map((v, k) => (
              <div className="pv-record" key={k}>
                <b>{code(v.zone, v.i)}</b>
                <span>{v.plate}</span>
                <small>入场 {time(v.start)}</small>
                <small>{v.end ? '离场 ' + time(v.end) : '停车中'}</small>
                <button
                  onClick={() => {
                    setZone(v.zone)
                    select(v.i)
                    go(0)
                  }}
                >
                  查看车位
                  <ChevronRight />
                </button>
              </div>
            ))}
            {!records.length && <p>没有符合条件的出入记录</p>}
          </section>
        ) : (
          <div className="pv-grid">
            <section className="pv-view">
              <div className="pv-bar">
                <b>
                  <Camera />
                  CAM 0{zone + 1} <span>/</span> {vision && source ? '本地图片' : zones[zone].slice(5)}
                </b>
                {!vision && !guide ? (
                  <label>
                    <select aria-label="筛选车位" value={mode} onChange={(e) => filter(+e.target.value)}>
                      {modes.map((m, i) => (
                        <option key={m} value={i}>
                          {m}
                        </option>
                      ))}
                    </select>
                  </label>
                ) : (
                  <small>
                    {guide
                      ? east
                        ? '东入口'
                        : '西入口'
                      : pending
                        ? '检测中'
                        : scores
                          ? '检测完成'
                          : '待检测'}
                  </small>
                )}
                <button aria-label={zoom ? '缩小画面' : '放大画面'} onClick={() => scale(!zoom)}>
                  {zoom ? <ZoomOut /> : <ZoomIn />}
                </button>
              </div>
              <div className="pv-scroll">
                <div className="pv-scene" data-zoom={zoom}>
                  {vision && !preview ? <p>请导入当前画面</p> : <Frame image={vision ? preview! : image} />}
                  {guide && available && (
                    <svg viewBox="0 0 960 600">
                      <path
                        d={route.line}
                        fill="none"
                        stroke="#142c34"
                        strokeWidth="15"
                        strokeLinejoin="round"
                      />
                      <path
                        d={route.line}
                        fill="none"
                        stroke="#baff50"
                        strokeWidth="7"
                        strokeDasharray="14 8"
                        strokeLinejoin="round"
                      />
                    </svg>
                  )}
                  {(!vision || preview) &&
                    bays.map((i) => {
                      const taken = list.includes(i),
                        custom = vision && source
                      const dim = (mode === 1 && taken) || (mode === 2 && i % 6 !== 5)
                      return (
                        <button
                          key={i}
                          disabled={pending || (vision && !scores)}
                          aria-label={
                            code(zone, i) + (vision && !scores ? ' 待检测' : taken ? ' 已占用' : ' 空闲')
                          }
                          className="pv-bay"
                          data-kind={vision && !scores ? 'unknown' : taken ? 'taken' : 'free'}
                          data-dim={dim}
                          aria-pressed={!vision && selected === i}
                          style={{
                            left: (custom ? 80 + (i % 6) * 160 : x(i)) / 9.6 + '%',
                            top: (custom ? (i < 6 ? 150 : 450) : y(i)) / 6 + '%',
                            width: custom ? '15%' : '10.6%',
                            height: custom ? '46%' : '29%',
                          }}
                          onClick={() => {
                            say('')
                            if (vision) correct({ ...changes, [i]: !taken })
                            else select(i)
                          }}
                        >
                          <b>{code(zone, i)}</b>
                          {vision && scores ? (
                            <span>{i in changes ? '已校正' : scores[i] + '%'}</span>
                          ) : !taken && !vision ? (
                            <strong>{i % 6 === 5 ? <Zap /> : 'P'}</strong>
                          ) : null}
                        </button>
                      )
                    })}
                  {pending && <div className="pv-scan" />}
                </div>
              </div>
              <div className="pv-key">
                <small>
                  <i />
                  空闲
                </small>
                <small>
                  <i />
                  占用
                </small>
                <small>
                  <i />
                  {vision ? '待检测' : '当前选择'}
                </small>
                <small>
                  {vision ? (
                    '变化像素占比'
                  ) : (
                    <>
                      <Zap />
                      充电车位
                    </>
                  )}
                </small>
              </div>
            </section>
            <aside>
              {!vision && !guide && (
                <>
                  <section className="pv-summary">
                    <h2>
                      区域概况 <small>{'ABC'[zone]} 区</small>
                    </h2>
                    <div className="pv-stats">
                      <div>
                        <small>空闲车位</small>
                        <strong>
                          {String(free).padStart(2, '0')} <em>/ 12</em>
                        </strong>
                      </div>
                      <div
                        className="pv-ring"
                        style={{
                          background: 'conic-gradient(#a8f45e ' + (free / 12) * 100 + '%, #324253 0)',
                        }}
                      >
                        <b>
                          {Math.round((free / 12) * 100)}%<small>空闲率</small>
                        </b>
                      </div>
                    </div>
                    <div className="pv-row">
                      <span>
                        <CarFront />
                        已停车辆
                      </span>
                      <b>{busy.length} 辆</b>
                    </div>
                    <div className="pv-row">
                      <span>
                        <Zap />
                        空闲充电位
                      </span>
                      <b>{[5, 11].filter((i) => !busy.includes(i)).length} 个</b>
                    </div>
                  </section>
                  <section>
                    <h2>
                      <span>车位详情</span>
                      <small>{current ? '已占用' : '空闲'}</small>
                    </h2>
                    <h3>
                      {selectedCode}
                      <small>{selected % 6 === 5 ? '充电' : '标准'}车位</small>
                    </h3>
                    {current ? (
                      <>
                        <p>
                          {current.plate} · {time(current.start)} 入场
                        </p>
                        <button
                          className="pv-fill"
                          onClick={() => {
                            update(busy.filter((i) => i !== selected))
                            say(selectedCode + ' 已完成离场')
                          }}
                        >
                          <LogOut />
                          确认离场
                        </button>
                      </>
                    ) : (
                      <button
                        className="pv-fill"
                        onClick={() => {
                          charge(false)
                          go(2)
                          select(selected)
                        }}
                      >
                        <Navigation />
                        引导至此车位
                      </button>
                    )}
                    <button className="pv-alt" onClick={() => go(1)}>
                      <Scan />
                      识别车位状态
                      <ArrowRight />
                    </button>
                  </section>
                </>
              )}
              {vision && (
                <section>
                  <h2>图像来源</h2>
                  <div className="pv-zones">
                    {['示例画面', '本地图片'].map((n, i) => (
                      <button
                        disabled={pending}
                        key={n}
                        aria-pressed={+source === i}
                        onClick={() => {
                          clearScan()
                          if (source !== !!i) files([])
                          upload(!!i)
                        }}
                      >
                        {n}
                      </button>
                    ))}
                  </div>
                  {source ? (
                    <>
                      <p>同一机位、相近光照，裁成两排各六个等宽车位。每张不超过 8 MB，仅在本机处理。</p>
                      {['空场参考图', '当前画面'].map((n, i) => (
                        <label className="pv-file" key={n}>
                          {n}
                          <input
                            type="file"
                            accept="image/*"
                            disabled={pending}
                            onChange={async (e) => {
                              const f = e.target.files?.[0]
                              if (!f) return
                              clearScan()
                              wait(true)
                              const copy = [...pair]
                              copy[i] = undefined
                              try {
                                copy[i] = await decode(f)
                              } catch (err) {
                                say((err as Error).message)
                              } finally {
                                files(copy)
                                wait(false)
                              }
                            }}
                          />
                        </label>
                      ))}
                    </>
                  ) : (
                    <>
                      <p>OpenCV 对比空场与当前画面，按每个车位内变化的像素比例判断占用。</p>
                      <button
                        className="pv-alt"
                        disabled={pending}
                        onClick={() => {
                          swap(!sample)
                          clearScan()
                        }}
                      >
                        {sample ? '恢复当前场景' : '切换模拟车流'}
                      </button>
                    </>
                  )}
                  <button className="pv-fill" disabled={pending} onClick={detect}>
                    <ScanLine />
                    {pending ? '处理中…' : '开始识别'}
                  </button>
                  {scores && (
                    <>
                      <div className="pv-row">
                        占用阈值 <b>{threshold}%</b>
                      </div>
                      <input
                        aria-label="占用阈值"
                        type="range"
                        min="5"
                        max="90"
                        value={threshold}
                        onChange={(e) => limit(+e.target.value)}
                      />
                      <p>
                        空闲 {12 - detected.length} · 占用 {detected.length}
                        。点击框可纠正误判。同步将更新本区车位及出入记录。
                      </p>
                      <button
                        className="pv-alt"
                        onClick={() => {
                          update(detected)
                          go(0)
                          select(Math.max(0, best(detected, east, false)))
                          say('已同步 ' + zones[zone])
                        }}
                      >
                        <Check />
                        确认同步
                      </button>
                    </>
                  )}
                </section>
              )}
              {guide && (
                <section>
                  <h2>入口与偏好</h2>
                  <div className="pv-zones">
                    {['西入口', '东入口'].map((n, i) => (
                      <button
                        key={n}
                        aria-pressed={+east === i}
                        onClick={() => {
                          side(!!i)
                          say('')
                          select(Math.max(0, best(busy, !!i, charging)))
                        }}
                      >
                        {n}
                      </button>
                    ))}
                  </div>
                  <label className="pv-row">
                    仅充电车位
                    <input
                      type="checkbox"
                      checked={charging}
                      onChange={() => {
                        charge(!charging)
                        say('')
                        select(Math.max(0, best(busy, east, !charging)))
                      }}
                    />
                  </label>
                  <button
                    className="pv-alt"
                    disabled={choice < 0}
                    onClick={() => {
                      select(choice)
                      say('')
                    }}
                  >
                    {choice < 0 ? '暂无匹配空位' : '推荐最近空位 · ' + code(zone, choice)}
                  </button>
                  <h3>
                    {selectedCode}
                    <small>{current ? '已占用' : available ? route.meters + ' m' : '非充电位'}</small>
                  </h3>
                  <p>
                    {available
                      ? (east ? '东' : '西') + '入口直行，在 ' + selectedCode + ' 前' + route.turn + '驶入。'
                      : '请从图中选择符合要求的空位。'}
                  </p>
                  <input
                    aria-label="车牌号"
                    placeholder="输入车牌号，例如 沪A12345"
                    maxLength={9}
                    value={plate}
                    onChange={(e) => {
                      type(e.target.value.toUpperCase())
                      say('')
                    }}
                  />
                  <button
                    className="pv-fill"
                    disabled={!available}
                    onClick={() => {
                      const id = plate.replace(/[· ]/g, '')
                      if (!/^[\u4e00-\u9fa5][A-Z][A-Z0-9]{5,6}$/.test(id))
                        return say('请输入有效的普通或新能源车牌号')
                      if (visits.some((v) => !v.end && v.plate.replace('·', '') === id))
                        return say('该车辆已在场')
                      update([...busy, selected], id)
                      type('')
                      go(0)
                      say(id + ' 已停入 ' + selectedCode)
                    }}
                  >
                    <Check />
                    确认入场
                  </button>
                </section>
              )}
              {msg && <p role="status">{msg}</p>}
            </aside>
          </div>
        )}
      </main>
    </div>
  )
}
