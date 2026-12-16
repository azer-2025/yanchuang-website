import { useState, useEffect } from 'react'
import { FlaskConical, ArrowRight, Play, Pause } from 'lucide-react'
import { km, type defaults, type compare } from './routing'
const palette = ['#01966a', '#7475da', '#e9a329', '#9ba8b6']
export function Lab({
  results,
  config,
  save,
  apply,
  method,
  count,
}: {
  results: ReturnType<typeof compare>
  config: typeof defaults
  save: (v: typeof defaults) => void
  apply: (i: number) => void
  method: number
  count: number
}) {
  const [form, set] = useState(config),
    [step, seek] = useState(config.rounds),
    [running, play] = useState(false)
  const frames = results[0]?.snapshots || []
  const values = results.slice(0, 2).flatMap((r) => r.snapshots.map((s) => s.distance))
  const max = Math.max(...values),
    min = Math.min(...values)
  useEffect(() => {
    if (!running) return
    if (step >= frames.length) {
      play(false)
      return
    }
    const t = setTimeout(() => seek(step + 1), 90)
    return () => clearTimeout(t)
  }, [step, frames.length, running])
  return (
    <div className="fx-lab">
      <section className="fx-paper">
        <h2>参数配置</h2>
        <p>使用同一名骑手、相同的 {count} 笔订单与取送点，按总路程比较。</p>
        {(['ants', 'rounds', 'decay'] as const).map((key, i) => (
          <label key={key}>
            <span>
              {['蚂蚁数 / 种群规模', '迭代次数', '信息素挥发率'][i]}{' '}
              <b>
                {form[key]}
                {i === 2 ? '%' : ''}
              </b>
            </span>
            <input
              type="range"
              min={[8, 10, 5][i]}
              max={[64, 100, 90][i]}
              step={[4, 5, 5][i]}
              value={form[key]}
              onChange={(e) => set({ ...form, [key]: +e.target.value })}
            />
          </label>
        ))}
        <button
          className="fx-green"
          disabled={!results.length}
          onClick={() => {
            save(form)
            seek(1)
            play(true)
          }}
        >
          <FlaskConical />
          运行对比实验
        </button>
        <p>
          固定随机种子。每个订单先取后送。遗传算法使用交叉与交换变异，贪心每次选最近的可达点。随机基准为一次可行序列。
        </p>
      </section>
      <section className="fx-paper">
        {!results.length ? (
          '请先给当前骑手分配订单。'
        ) : (
          <>
            <div className="fx-row">
              <h2>最短路程收敛曲线</h2>
              <button
                onClick={() => {
                  if (step === frames.length) seek(1)
                  play(!running)
                }}
              >
                {running ? <Pause /> : <Play />}第 {step} 轮
              </button>
            </div>
            <div className="fx-curve">
              <small>{km(max)}</small>
              <svg viewBox="0 0 600 150" preserveAspectRatio="none">
                {[5, 40, 75, 110, 145].map((y) => (
                  <path
                    key={y}
                    d={'M0 ' + y + 'H600'}
                    stroke="currentColor"
                    opacity=".12"
                    strokeDasharray="5 5"
                  />
                ))}
                {results.slice(0, 2).map((r, i) => (
                  <polyline
                    key={i}
                    fill="none"
                    stroke={palette[i]}
                    strokeWidth="3"
                    points={r.snapshots
                      .slice(0, step)
                      .map((v, k) =>
                        [
                          (600 * k) / (frames.length - 1),
                          145 - (138 * (v.distance - min)) / Math.max(1, max - min),
                        ].join(','),
                      )
                      .join(' ')}
                  />
                ))}
              </svg>
              <small>{km(min)}</small>
            </div>
            <input
              aria-label="查看迭代"
              type="range"
              value={step}
              min={1}
              max={frames.length}
              onChange={(e) => {
                play(false)
                seek(+e.target.value)
              }}
            />
            {results.map((r, i) => (
              <div key={r.name} className="fx-result">
                <strong>
                  <i style={{ background: palette[i] }} />
                  {r.name}
                </strong>
                <b>{km(r.snapshots[Math.min(step, r.snapshots.length) - 1].distance)}</b>
                <small>{r.ms.toFixed(2)} ms</small>
                <button
                  disabled={step < frames.length}
                  className={method === i ? 'fx-green' : ''}
                  onClick={() => apply(i)}
                >
                  {method === i ? '当前路线' : '应用路线'}
                  <ArrowRight />
                </button>
              </div>
            ))}
            <p>计时只统计求解过程，不含路网预计算。曲线显示每轮历史最优值，运行结束后可应用方案。</p>
          </>
        )}
      </section>
    </div>
  )
}
