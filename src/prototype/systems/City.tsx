import { Detection } from './Detection'
import { useState } from 'react'
import type { Screen } from './Workspace'
import { Stats } from './Stats'
const names = ['A', 'B'].flatMap((v) => Array.from({ length: 6 }, (_, i) => v + '0' + (i + 1)))
export function Parking({ tab, go }: Screen) {
  const [busy, set] = useState([0, 2, 3, 5, 7, 10]),
    [spot, select] = useState(1),
    [logs, log] = useState<string[]>([]),
    [scene, change] = useState(0)
  const full = busy.includes(spot)
  function update() {
    set(full ? busy.filter((i) => i !== spot) : [...busy, spot])
    log([names[spot] + (full ? ' 驶离 ' : ' 入场 ') + new Date().toLocaleTimeString(), ...logs])
    go(2)
  }
  return (
    <>
      <Stats
        items={[
          ['空闲车位', 12 - busy.length],
          ['占用车位', busy.length],
          ['利用率', Math.round((busy.length / 12) * 100) + '%'],
        ]}
      />
      {tab === 2 ? (
        <section>
          <h2>通行流水</h2>
          {logs.length ? logs.map((x, i) => <p key={i}>{x}</p>) : '暂无记录'}
          <button onClick={() => go(1)}>调度车辆</button>
        </section>
      ) : (
        <div className="split">
          <section>
            <div className="row">
              <h2>地下一层 · A / B 区</h2>
              <small>模拟车位数据</small>
            </div>
            <svg className="stage" viewBox="0 0 600 360">
              <rect width="600" height="360" fill="#162739" />
              <path d="M0 180H600" stroke="#71879a" strokeDasharray="20 15" strokeWidth="2" />
              {names.map((n, i) => {
                const occupied = busy.includes(i)
                return (
                  <g
                    key={i}
                    style={{ cursor: 'pointer' }}
                    onClick={() => select(i)}
                    transform={'translate(' + (34 + (i % 6) * 90) + ' ' + (i < 6 ? 18 : 216) + ')'}
                  >
                    <rect
                      width="80"
                      height="126"
                      rx="9"
                      fill={occupied ? '#663747' : '#174d4d'}
                      stroke={spot === i ? 'white' : occupied ? '#fa7d8e' : '#56e2be'}
                      strokeWidth={spot === i ? 4 : 1}
                    />
                    {occupied && (
                      <g transform="translate(17 9)">
                        <rect
                          width="46"
                          height="82"
                          rx="13"
                          fill={['#9ba8b8', '#f7f9fa', '#4785be'][i % 3]}
                        />
                        <path d="M5 18H41L37 30H9ZM5 66H41L37 56H9Z" fill="#162739" />
                        <path d="M4 73h8m22 0h8" stroke="#f45049" strokeWidth="4" />
                      </g>
                    )}
                    <text x="40" y={occupied ? 114 : 68} fill="white" textAnchor="middle">
                      {n}
                    </text>
                  </g>
                )
              })}
              {tab === 1 && !full && (
                <path
                  d={'M0 180H' + (74 + (spot % 6) * 90) + 'V' + (spot < 6 ? 106 : 250)}
                  fill="none"
                  stroke="#5bbaff"
                  strokeWidth="7"
                  strokeLinecap="round"
                />
              )}
            </svg>
            <p>绿色为空位，红色为占用。点击车位查看详情。</p>
          </section>
          <section>
            <h2>
              {names[spot]} · {full ? '已有车辆' : '可停放'}
            </h2>
            <select aria-label="选择车位" value={spot} onChange={(e) => select(+e.target.value)}>
              {names.map((n, i) => (
                <option value={i} key={i}>
                  {n}
                </option>
              ))}
            </select>
            {tab === 0 && (
              <button
                onClick={() => {
                  const next = scene ? [0, 2, 3, 5, 7, 10] : [1, 2, 4, 5, 6, 9, 11]
                  change(1 - scene)
                  set(next)
                  select(names.findIndex((_, i) => !next.includes(i)))
                }}
              >
                切换模拟监控样本
              </button>
            )}
            {tab === 0 && (
              <Detection
                apply={(result) => {
                  set(result)
                  select(
                    Math.max(
                      0,
                      names.findIndex((_, i) => !result.includes(i)),
                    ),
                  )
                }}
              />
            )}
            <button
              disabled={busy.length === 12}
              onClick={() => {
                select(names.findIndex((_, i) => !busy.includes(i)))
                go(1)
              }}
            >
              推荐入口附近空位
            </button>
            {tab === 0 && !full ? (
              <button className="primary" onClick={() => go(1)}>
                停车引导
              </button>
            ) : (
              <button className="primary" onClick={update}>
                {full ? '车辆出场' : '确认入场'}
              </button>
            )}
          </section>
        </div>
      )}
    </>
  )
}
