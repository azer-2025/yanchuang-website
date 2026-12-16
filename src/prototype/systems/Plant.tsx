import { useState, useEffect } from 'react'
import type { Screen } from './Workspace'
import { Stats } from './Stats'
const flavors = ['鲜橙', '葡萄', '青柠']
const colors = ['#ff9a2d', '#9048da', '#6db44d']
const recipes = [
  [60, 20, 20],
  [10, 80, 10],
  [35, 15, 50],
]
export function Plant({ tab, go }: Screen) {
  const [mix, set] = useState(recipes[0]),
    [size, volume] = useState(350),
    [tick, step] = useState(0),
    [running, run] = useState(false),
    [logs, log] = useState<string[]>([]),
    [stock, update] = useState([1000, 1000, 1000])
  const needed = mix.map((x) => (size * x) / 100),
    low = stock.some((x, i) => x < needed[i]),
    invalid = mix.reduce((a, b) => a + b) !== 100
  const locked = running || (tick > 0 && tick < 100)
  useEffect(() => {
    if (!running) return
    const id = setTimeout(() => {
      if (tick === 99) {
        run(false)
        update(stock.map((x, i) => x - needed[i]))
        log([new Date().toLocaleTimeString() + ' · ' + mix.join(' / ') + ' · ' + size + ' mL', ...logs])
      }
      step(tick + 1)
    }, 65)
    return () => clearTimeout(id)
  }, [running, tick])
  if (tab === 1)
    return (
      <section>
        <h2>配比 · 总和 {mix.reduce((a, b) => a + b)}%</h2>
        <div className="tools">
          {recipes.map((r, i) => (
            <button disabled={locked} key={i} onClick={() => set(r)}>
              {flavors[i]}特调
            </button>
          ))}
        </div>
        {mix.map((x, i) => (
          <label key={i}>
            {flavors[i]} {x}% · {needed[i]} mL
            <input
              type="range"
              disabled={locked}
              value={x}
              onChange={(e) => set(mix.map((y, k) => (k === i ? +e.target.value : y)))}
            />
          </label>
        ))}
        <select
          aria-label="灌装容量"
          disabled={locked}
          value={size}
          onChange={(e) => volume(+e.target.value)}
        >
          {[250, 350, 500].map((x) => (
            <option value={x} key={x}>
              {x} mL
            </option>
          ))}
        </select>
        {invalid && '配比总和必须为 100%'}
        <button className="primary" disabled={invalid} onClick={() => go(0)}>
          返回生产线
        </button>
      </section>
    )
  if (tab === 2)
    return (
      <section>
        <h2>合格批次 · {logs.length}</h2>
        {!logs.length && '尚未生产'}
        {logs.map((s, i) => (
          <p key={i}>{s}</p>
        ))}
        <button onClick={() => go(0)}>查看产线</button>
      </section>
    )
  const fill = Math.max(0, Math.min(1, (tick - 60) / 35))
  return (
    <>
      <Stats items={flavors.map((v, i) => [v + ' · 余量', stock[i] + ' mL'])} />
      <div className="split">
        <section>
          <svg className="stage" viewBox="0 0 540 390" style={{ background: '#17233a' }}>
            {colors.map((color, i) => (
              <g key={i} transform={'translate(' + (60 + i * 150) + ' 24)'}>
                <path
                  d={'M60 120 V146 H' + (210 - i * 150) + ' V176'}
                  fill="none"
                  stroke={running && tick < 35 && mix[i] ? color : '#556884'}
                  strokeWidth="9"
                />
                <rect width="120" height="120" rx="26" fill="#334768" />
                <rect x="8" y={110 - stock[i] / 10} width="104" height={stock[i] / 10} fill={color} rx="18" />
                <text x="60" y="70" textAnchor="middle" fill="white" fontSize="20">
                  {mix[i]}%
                </text>
              </g>
            ))}
            <rect x="190" y="190" width="160" height="62" rx="22" fill="#536a8a" />
            <text fill="white" x="270" y="227" textAnchor="middle">
              混合罐 · {size} mL
            </text>
            <path d="M270 252V271" stroke="#a9bace" strokeWidth="20" />
            {fill > 0 && fill < 1 && (
              <path d="M270 271V342" stroke={colors[mix.indexOf(Math.max(...mix))]} strokeWidth="6" />
            )}
            <rect x="35" y="352" width="470" height="22" rx="10" fill="#556884" />
            <g transform={'translate(' + Math.max(0, tick - 95) * 30 + ' 0)'}>
              <rect x="241" y="282" width="58" height="69" rx="12" fill="#ffffff25" stroke="white" />
              <rect
                x="245"
                y={347 - 60 * fill}
                width="50"
                height={60 * fill}
                rx="9"
                fill={colors[mix.indexOf(Math.max(...mix))]}
              />
            </g>
          </svg>
        </section>
        <section>
          <h2>
            {tick === 100
              ? '批次完成'
              : tick === 0
                ? '待机'
                : tick < 35
                  ? '原液注入'
                  : tick < 60
                    ? '搅拌混合'
                    : tick < 95
                      ? '定量灌装'
                      : '输送出料'}{' '}
            · {tick}%
          </h2>
          <div className="track">
            <i style={{ width: tick + '%' }} />
          </div>
          <p>
            已灌装 {Math.round(fill * size)} / {size} mL
          </p>
          <button onClick={() => go(1)}>配置配方与容量</button>
          {low && <button onClick={() => update([1000, 1000, 1000])}>原料不足 · 补充原料</button>}
          <button
            className="primary"
            disabled={invalid || low}
            onClick={() => {
              if (tick === 100) step(0)
              run(!running)
            }}
          >
            {running ? '暂停' : locked ? '继续生产' : '启动生产'}
          </button>
          {locked && (
            <button
              onClick={() => {
                run(false)
                step(0)
              }}
            >
              取消本批
            </button>
          )}
          <button onClick={() => go(2)}>生产记录 · {logs.length}</button>
        </section>
      </div>
    </>
  )
}
