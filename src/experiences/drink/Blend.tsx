import { useEffect, useState } from 'react'
import {
  Citrus,
  Play,
  Pause,
  StepForward,
  Square,
  Download,
  Minus,
  Plus,
  Factory,
  CircuitBoard,
  ClipboardList,
  RefreshCw,
} from 'lucide-react'
import { Line } from './Line'
import {
  fruits,
  colors,
  capacity,
  cycle,
  recipes,
  stages,
  starts,
  needs,
  shortage,
  read,
  type Plan,
} from './process'
import './blend.css'
type Batch = { plan: Plan; time: string; done: number; used: number[]; reason: string }
const full = [capacity, capacity, capacity]
const nameOf = (p: Plan) => Object.keys(recipes).find((k) => String(recipes[k]) === String(p.mix)) || '自定义'
export default function Blend() {
  const [plan, configure] = useState<Plan>({ mix: recipes.橙光, count: 3, size: 350 }),
    [stock, setStock] = useState(full),
    [elapsed, setTime] = useState(0),
    [running, run] = useState(false),
    [speed, rate] = useState(1),
    [tab, page] = useState(0),
    [logs, save] = useState<Batch[]>([]),
    [message, say] = useState(''),
    [complete, completed] = useState(false)
  const s = read(plan, elapsed),
    locked = running || elapsed > 0,
    remaining = stock.map((n, i) => +(n - s.used[i]).toFixed(2)),
    sum = plan.mix.reduce((a, b) => a + b),
    gap = shortage(plan, stock),
    low = gap.findIndex((n) => n > 0)

  const shown = complete ? plan.count * cycle : elapsed
  const warning =
    sum !== 100
      ? '配比总和须为 100%，当前 ' + sum + '%'
      : low >= 0
        ? fruits[low] + '还缺 ' + gap[low] + ' mL，请补料或减少瓶数'
        : ''
  function change(p: Partial<Plan>) {
    if (locked) return
    configure({ ...plan, ...p })
    say('')
    completed(false)
  }
  function finish(seconds: number) {
    const state = read(plan, seconds)
    completed(state.end)
    const reason = state.end ? '已完成' : '已中止'
    run(false)
    setTime(0)
    setStock(stock.map((x, i) => +(x - state.used[i]).toFixed(2)))
    save((old) => [
      { plan, time: new Date().toLocaleTimeString('zh-CN'), done: state.done, used: state.used, reason },
      ...old,
    ])
    say('批次 ' + reason + ' · 出瓶 ' + state.done + ' 瓶')
  }
  function advance(seconds: number) {
    say('')
    completed(false)
    if (seconds >= plan.count * cycle) finish(plan.count * cycle)
    else setTime(seconds)
  }
  useEffect(() => {
    if (!running) return
    const start = performance.now()
    let frame = 0
    function tick(now: number) {
      const t = elapsed + (Math.max(0, now - start) * speed) / 1000
      advance(t)
      if (t < plan.count * cycle) frame = requestAnimationFrame(tick)
    }
    frame = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(frame)
  }, [running, speed])
  function download() {
    const a = document.createElement('a')
    a.href = URL.createObjectURL(
      new Blob(
        [
          '\ufeff时间,状态,配方,比例,容量mL,计划瓶数,实际出瓶,鲜橙mL,葡萄mL,青柠mL\n' +
            logs
              .map((l) =>
                [
                  l.time,
                  l.reason,
                  nameOf(l.plan),
                  l.plan.mix.join('/'),
                  l.plan.size,
                  l.plan.count,
                  l.done,
                  ...l.used,
                ].join(','),
              )
              .join('\n'),
        ],
        { type: 'text/csv' },
      ),
    )
    a.download = '果序-批次记录.csv'
    a.click()
    setTimeout(() => URL.revokeObjectURL(a.href), 1000)
  }
  const inputs = [
    ['瓶到位', s.t >= 1 && s.t < 7],
    ['计量完成', s.stage >= 2],
    ['混合完成', s.stage >= 3],
    ['灌装到量', s.stage >= 4],
    ['瓶盖到位', s.t >= 8.5],
    ['原料充足', low < 0],
  ] as const
  const outputs = [
    ['输送电机', s.stage === 0 || (s.t >= 7 && s.t < 8) || s.stage === 5],
    ...fruits.map((f, i) => [f + '阀', s.stage === 1 && plan.mix[i] > 0]),
    ['搅拌电机', s.stage === 2],
    ['灌装阀', s.t >= 5.35 && s.t < 6.65],
    ['压盖气缸', s.t >= 8 && s.t < 9],
  ]
  return (
    <div className="fs">
      <header>
        <strong>
          <Citrus />
          果序 <em>BlendWorks</em>
        </strong>
        <nav>
          {['生产线', 'PLC 信号', '批次记录'].map((n, i) => {
            const Icon = [Factory, CircuitBoard, ClipboardList][i]
            return (
              <button key={n} onClick={() => page(i)} aria-pressed={tab === i}>
                <Icon />
                {n}
              </button>
            )
          })}
        </nav>
        <small>01 号线 · 本地仿真</small>
      </header>
      <main>
        <article>
          <div className="fs-top">
            <h1>果饮调配与灌装</h1>
            <b>
              {running ? '运行中' : locked ? '已暂停' : complete ? '已完成' : warning ? '等待调整' : '待机'}
            </b>
          </div>
          <section className="fs-plant">
            <div className="fs-steps">
              {stages.map((n, i) => (
                <span key={n} data-active={locked && s.stage === i}>
                  <span className="fs-index">0{i + 1}　</span>
                  {n}
                </span>
              ))}
            </div>
            <Line
              running={running}
              locked={locked}
              plan={plan}
              stock={remaining}
              s={complete ? read(plan, shown) : s}
            />
            <div className="fs-metrics">
              <div>
                完成出瓶
                <strong>
                  {complete ? plan.count : s.done} / {plan.count} 瓶
                </strong>
              </div>
              <div>
                本瓶灌装<strong>{Math.round(s.bottle)} mL</strong>
              </div>
              <div>
                批次进度<strong>{Math.floor(((shown / plan.count) * 100) / cycle)}%</strong>
              </div>
              <div>
                仿真时间<strong>{shown.toFixed(1)} s</strong>
              </div>
            </div>
            <progress value={shown} max={plan.count * cycle} />
          </section>
          <div className="fs-run">
            <button
              className="fs-start"
              disabled={!!warning}
              onClick={() => {
                say('')
                completed(false)
                run(!running)
              }}
            >
              {running ? <Pause /> : <Play />}
              {running ? '暂停' : locked ? '继续' : '启动生产'}
            </button>
            <button
              disabled={running || !!warning}
              onClick={() => advance(s.done * cycle + starts[s.stage + 1])}
            >
              <StepForward />
              单步
            </button>
            <button disabled={!locked} onClick={() => finish(elapsed)}>
              <Square />
              中止
            </button>
            <select aria-label="仿真速度" value={speed} onChange={(e) => rate(+e.target.value)}>
              {[0.5, 1, 2, 4].map((v) => (
                <option key={v} value={v}>
                  {v}×
                </option>
              ))}
            </select>
          </div>
          <div role="status">
            {message && warning
              ? message + ' · ' + warning
              : warning ||
                message ||
                (locked
                  ? '第 ' + (s.done + 1) + ' 瓶 · ' + stages[s.stage]
                  : '单步可逐段检查工序，启动生产后自动连续灌装。')}
          </div>
        </article>
        <aside key={tab}>
          {tab === 0 ? (
            <>
              <div className="fs-top">
                <h2>配方设置</h2>
                <small>
                  {nameOf(plan)} · {sum}%
                </small>
              </div>
              <div className="fs-options fs-recipes">
                {Object.entries(recipes).map(([n, m]) => (
                  <button
                    key={n}
                    disabled={locked}
                    aria-pressed={nameOf(plan) === n}
                    onClick={() => change({ mix: m })}
                  >
                    <i className={'fs-fruit fruit-' + Object.keys(recipes).indexOf(n)} aria-hidden="true" />
                    {n}
                  </button>
                ))}
              </div>
              {fruits.map((n, i) => (
                <label key={n}>
                  <span>
                    <i style={{ background: colors[i] }} />
                    {n}
                    <b>{plan.mix[i]}%</b>
                  </span>
                  <input
                    type="range"
                    aria-label={n}
                    disabled={locked}
                    style={{
                      background:
                        'linear-gradient(to right,' +
                        colors[i] +
                        ' ' +
                        plan.mix[i] +
                        '%,#eceef0 ' +
                        plan.mix[i] +
                        '%)',
                    }}
                    value={plan.mix[i]}
                    onChange={(e) => change({ mix: plan.mix.map((v, j) => (i === j ? +e.target.value : v)) })}
                  />
                </label>
              ))}
              <h3>单瓶容量</h3>
              <div className="fs-options fs-sizes">
                <i style={{ transform: 'translateX(' + [250, 350, 500].indexOf(plan.size) * 100 + '%)' }} />
                {[250, 350, 500].map((size) => (
                  <button
                    key={size}
                    disabled={locked}
                    aria-pressed={plan.size === size}
                    onClick={() => change({ size })}
                  >
                    {size} mL
                  </button>
                ))}
              </div>
              <div className="fs-top fs-count">
                <h3>计划瓶数</h3>
                <button
                  aria-label="减少瓶数"
                  disabled={locked || plan.count === 1}
                  onClick={() => change({ count: plan.count - 1 })}
                >
                  <Minus />
                </button>
                <b>{plan.count}</b>
                <button
                  aria-label="增加瓶数"
                  disabled={locked || plan.count === 20}
                  onClick={() => change({ count: plan.count + 1 })}
                >
                  <Plus />
                </button>
              </div>
              <div className="fs-top">
                <h3>批次用料</h3>
                <button
                  disabled={locked || stock.every((n) => n === capacity)}
                  onClick={() => {
                    completed(false)
                    setStock(full)
                    say('三路原料均已补满')
                  }}
                >
                  <RefreshCw />
                  补满原料
                </button>
              </div>
              {needs(plan).map((n, i) => (
                <div className="fs-item" key={i}>
                  {fruits[i]}
                  <small>余 {Math.round(remaining[i])} mL</small>
                  <b>{n} mL</b>
                </div>
              ))}
            </>
          ) : tab === 1 ? (
            <>
              <h2>PLC 信号监视</h2>
              <p>暂停时保留输入快照。待执行的输出指令标为预览，恢复运行后生效。</p>
              {[inputs, outputs].map((group, j) => (
                <div key={j}>
                  <h3>{j ? '输出指令 Q' : '输入状态 I'}</h3>
                  {group.map(([n, on], i) => (
                    <div key={i} className="fs-item">
                      <code>
                        {j ? 'Q' : 'I'}0.{i}
                      </code>
                      {n}
                      <b data-on={!!on && (locked || n === '原料充足')}>
                        {on && (locked || n === '原料充足') ? (j && !running ? '预览' : 'ON') : 'OFF'}
                      </b>
                    </div>
                  ))}
                </div>
              ))}
            </>
          ) : (
            <>
              <div className="fs-top">
                <h2>批次记录 · {logs.length}</h2>
                <button disabled={!logs.length} onClick={download}>
                  <Download />
                  导出
                </button>
              </div>
              <p>累计出瓶 {logs.reduce((a, l) => a + l.done, 0)} 瓶。中止时按已计量的原料扣减库存。</p>
              {logs.map((l, i) => (
                <section key={i}>
                  <div className="fs-top">
                    <b>
                      #{logs.length - i}　{nameOf(l.plan)}
                    </b>
                    <small>
                      {l.reason} · {l.time}
                    </small>
                  </div>
                  <p>
                    {l.plan.size} mL × {l.done} / {l.plan.count} 瓶<br />
                    {fruits.map((f, k) => f + ' ' + l.used[k]).join(' · ')} mL
                  </p>
                  <button
                    disabled={locked}
                    onClick={() => {
                      change(l.plan)
                      page(0)
                    }}
                  >
                    复用配方
                  </button>
                </section>
              ))}
            </>
          )}
        </aside>
      </main>
    </div>
  )
}
