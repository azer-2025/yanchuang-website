import { useState, useEffect } from 'react'
import {
  Box,
  Play,
  Pause,
  RotateCcw,
  Plus,
  Minus,
  ChevronUp,
  ChevronDown,
  Trash2,
  Route,
  Repeat2,
  History,
  Save,
  Download,
  SlidersHorizontal,
} from 'lucide-react'
import { Robot } from './Robot'
import { pose, tip, names, limits, sample, duration, zero } from './motion'
import './studio.css'
type Run = { points: number[][]; stamp: string; speed: number }
const label = (i: number) => 'P' + String(i + 1).padStart(2, '0')
export default function Studio() {
  const [points, store] = useState(sample),
    [angles, set] = useState(sample[0]),
    [time, seek] = useState(0),
    [playing, play] = useState(false),
    [speed, rate] = useState(1),
    [loop, repeat] = useState(false),
    [view, look] = useState({ id: 0 }),
    [show, trace] = useState(true),
    [tab, page] = useState(0),
    [logs, log] = useState<Run[]>([]),
    [dirty, mark] = useState(false)
  const last = points.length - 1,
    index = Math.round(time),
    pos = tip(angles)
  function jump(t: number) {
    seek(t)
    set(last ? pose(points, t) : points[0])
    mark(false)
  }
  function load(p: number[][], i = 0) {
    play(false)
    store(p)
    set(p[i])
    seek(i)
    mark(false)
  }
  function adjust(v: number[]) {
    play(false)
    mark(true)
    set(v)
  }
  function change(i: number, n: number) {
    adjust(angles.map((v, j) => (i === j ? Math.max(-limits[i], Math.min(limits[i], n)) : v)))
  }
  function swap(i: number, j: number) {
    const p = points.slice()
    ;[p[i], p[j]] = [p[j], p[i]]
    load(p, j)
  }
  useEffect(() => {
    if (!playing) return
    let frame = 0,
      prev = performance.now(),
      t = time
    function tick(now: number) {
      t += (Math.max(0, now - prev) * speed) / (duration * 1000)
      prev = now
      if (t >= last) {
        log((old) => [{ points, speed, stamp: new Date().toLocaleTimeString('zh-CN') }, ...old].slice(0, 30))
        if (!loop) {
          jump(last)
          play(false)
          return
        }
        t %= last
      }
      jump(t)
      frame = requestAnimationFrame(tick)
    }
    frame = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(frame)
  }, [playing, speed, loop, points])
  function download() {
    const link = document.createElement('a')
    link.href = URL.createObjectURL(
      new Blob(
        [
          '\ufeff时间秒,J1,J2,J3,J4,J5,J6,X毫米,Y毫米,Z毫米\n' +
            points
              .map((q, i) =>
                [
                  i * duration,
                  ...q,
                  ...tip(q)
                    .toArray()
                    .map((v) => Math.round(v * 1000)),
                ].join(','),
              )
              .join('\n'),
        ],
        { type: 'text/csv' },
      ),
    )
    link.download = '轴迹-姿态.csv'
    link.click()
    setTimeout(() => URL.revokeObjectURL(link.href), 1000)
  }
  return (
    <div className="ax">
      <header>
        <strong>
          <Box />
          轴迹 <em>AXIS / 06</em>
        </strong>
        <span>六自由度机械手</span>
        <small>
          <i />
          {playing ? '仿真运行中' : dirty ? '姿态未记录' : '仿真就绪'}
        </small>
      </header>
      <main>
        <article>
          <div className="ax-stage">
            <Robot angles={angles} points={points} show={show} view={view} />
            <div className="ax-tools">
              {['轴测图', '正视图', '俯视图'].map((n, i) => (
                <button key={n} aria-pressed={view.id === i} onClick={() => look({ id: i })}>
                  {n}
                </button>
              ))}
              <button aria-label="显示轨迹" aria-pressed={show} onClick={() => trace(!show)}>
                <Route />
              </button>
            </div>
            <div className="ax-pos">
              <small>末端坐标 · mm</small>
              {pos.toArray().map((v, i) => (
                <span key={i}>
                  <b>{'XYZ'[i]}</b>
                  {Math.round(v * 1000)}
                </span>
              ))}
            </div>
            <small className="ax-tip">拖动旋转 · 滚轮缩放</small>
          </div>
          <section>
            <div className="ax-row">
              <button
                className="ax-main"
                disabled={!last}
                onClick={() => {
                  if (!playing && (dirty || time >= last)) jump(0)
                  play(!playing)
                }}
              >
                {playing ? <Pause /> : <Play />}
                {playing ? '暂停' : time > 0 && time < last && !dirty ? '继续' : '运行'}
              </button>
              <button
                aria-label="回到起点"
                onClick={() => {
                  play(false)
                  jump(0)
                }}
              >
                <RotateCcw />
              </button>
              <button aria-label="循环播放" aria-pressed={loop} onClick={() => repeat(!loop)}>
                <Repeat2 />
              </button>
              <output>
                {(time * duration).toFixed(1)} / {last * duration} s
              </output>
              <select aria-label="播放速度" value={speed} onChange={(e) => rate(+e.target.value)}>
                {[0.25, 0.5, 1, 1.5, 2].map((n) => (
                  <option value={n} key={n}>
                    {n}×
                  </option>
                ))}
              </select>
            </div>
            <input
              type="range"
              aria-label="轨迹时间轴"
              min={0}
              max={last}
              step={0.001}
              disabled={!last}
              value={time}
              onChange={(e) => {
                play(false)
                jump(+e.target.value)
              }}
            />
            <div className="ax-ticks">
              {points.map((_, i) => (
                <button
                  key={i}
                  aria-label={'前往' + label(i)}
                  aria-pressed={i === index && !dirty}
                  onClick={() => load(points, i)}
                >
                  {points.length < 9 ? label(i) : '◆'}
                </button>
              ))}
            </div>
          </section>
        </article>
        <aside>
          <nav>
            {['关节控制', '轨迹编排', '运行记录'].map((n, i) => {
              const Icon = [SlidersHorizontal, Route, History][i]
              return (
                <button key={n} onClick={() => page(i)} aria-pressed={tab === i}>
                  <Icon />
                  {n}
                </button>
              )
            })}
          </nav>
          <div className="ax-body" key={tab}>
            {tab === 0 ? (
              <>
                <div className="ax-row">
                  <h2>关节角度</h2>
                  <button onClick={() => adjust(zero)}>全部归零</button>
                </div>
                {names.map((n, i) => (
                  <div className="ax-axis" key={n}>
                    <div className="ax-row">
                      <b>J{i + 1}</b>
                      {n}
                      <output>{+angles[i].toFixed(1)}°</output>
                    </div>
                    <div className="ax-row">
                      <button aria-label={n + '减一度'} onClick={() => change(i, angles[i] - 1)}>
                        <Minus />
                      </button>
                      <input
                        aria-label={n}
                        type="range"
                        min={-limits[i]}
                        max={limits[i]}
                        value={angles[i]}
                        onChange={(e) => change(i, +e.target.value)}
                      />
                      <button aria-label={n + '加一度'} onClick={() => change(i, angles[i] + 1)}>
                        <Plus />
                      </button>
                    </div>
                  </div>
                ))}
                <div className="ax-row">
                  <button
                    disabled={playing}
                    onClick={() =>
                      load(
                        points.map((q, i) => (i === index ? angles : q)),
                        index,
                      )
                    }
                  >
                    <Save />
                    替换 {label(index)}
                  </button>
                  <button
                    className="ax-main"
                    disabled={playing || last >= 23}
                    onClick={() => load([...points, angles], last + 1)}
                  >
                    <Plus />
                    {last >= 23 ? '已满 24 点' : '记录姿态'}
                  </button>
                </div>
              </>
            ) : tab === 1 ? (
              <>
                <div className="ax-row">
                  <h2>轨迹点 · {points.length}</h2>
                  <button onClick={download}>
                    <Download />
                    导出
                  </button>
                </div>
                <p>相邻姿态间隔 2 秒。点击姿态可回到关节面板微调。</p>
                <div className="ax-list">
                  {points.map((p, i) => (
                    <div key={i} className="ax-row">
                      <button
                        aria-pressed={index === i}
                        onClick={() => {
                          load(points, i)
                          page(0)
                        }}
                      >
                        {label(i)} · {i * duration}s
                      </button>
                      <button aria-label={'上移' + label(i)} disabled={!i} onClick={() => swap(i, i - 1)}>
                        <ChevronUp />
                      </button>
                      <button
                        aria-label={'下移' + label(i)}
                        disabled={i === last}
                        onClick={() => swap(i, i + 1)}
                      >
                        <ChevronDown />
                      </button>
                      <button
                        aria-label={'删除' + label(i)}
                        disabled={!last}
                        onClick={() =>
                          load(
                            points.filter((_, k) => k !== i),
                            Math.min(i, last - 1),
                          )
                        }
                      >
                        <Trash2 />
                      </button>
                    </div>
                  ))}
                </div>
                <div className="ax-row">
                  <button onClick={() => load(sample)}>恢复示例</button>
                  <button onClick={() => load([angles])}>以当前姿态新建</button>
                </div>
              </>
            ) : (
              <>
                <h2>运行记录</h2>
                <p>保留本次体验最近 30 条完成记录。</p>
                {!logs.length && <p>运行轨迹至终点后，可在这里恢复动作。</p>}
                {logs.map((r, i) => (
                  <div className="ax-row" key={i}>
                    {r.stamp} · {r.points.length} 点 · {r.speed}×
                    <button
                      onClick={() => {
                        load(r.points)
                        rate(r.speed)
                        page(1)
                      }}
                    >
                      恢复轨迹
                    </button>
                  </div>
                ))}
              </>
            )}
          </div>
        </aside>
      </main>
    </div>
  )
}
