import { useRef, useEffect, useLayoutEffect, useState } from 'react'
import { Maximize2, Minimize2, X, RotateCcw } from 'lucide-react'
import { devices, machine, type Frame } from './machine'
import { fruits, stages } from './process'
export function Line(props: Frame) {
  const host = useRef<HTMLDivElement>(null),
    api = useRef<ReturnType<typeof machine> | null>(null)
  const [id, select] = useState(-1),
    [view, choose] = useState(0),
    [wide, expand] = useState(false),
    [error, fail] = useState(false)
  useLayoutEffect(() => {
    try {
      api.current = machine(host.current!, select)
      api.current.view(0)
    } catch {
      fail(true)
    }
    return () => {
      api.current?.dispose()
      api.current = null
    }
  }, [])
  useLayoutEffect(() => {
    api.current?.update(props)
  }, [props])
  useEffect(() => {
    if (!wide) return
    function escape(e: KeyboardEvent) {
      if (e.key === 'Escape') {
        e.preventDefault()
        e.stopPropagation()
        expand(false)
      }
    }
    window.addEventListener('keydown', escape, true)
    return () => window.removeEventListener('keydown', escape, true)
  }, [wide])
  const { s, plan, stock, locked, running } = props
  const detail =
    id < 0
      ? ''
      : id < 3
        ? stock[id].toFixed(1) + ' / 3000 mL · 配比 ' + plan.mix[id] + '%'
        : id === 3
          ? Math.round(s.mixer) + ' mL · ' + (s.stage === 2 && running ? '搅拌中' : '静止')
          : id === 4
            ? Math.round(s.bottle) + ' / ' + plan.size + ' mL'
            : id === 5
              ? s.t >= 8.5
                ? '瓶盖到位'
                : s.t >= 8
                  ? '压盖中'
                  : '等待移瓶'
              : id === 6
                ? '已出瓶 ' + s.done + ' / ' + plan.count
                : id === 7
                  ? locked
                    ? stages[s.stage]
                    : '待机'
                  : (s.stage === 1 && running && plan.mix[id - 8] ? '开启' : '关闭') +
                    ' · 本批用量 ' +
                    s.used[id - 8] +
                    ' mL'
  return (
    <div className="fs-machine" data-wide={wide}>
      <div className="fs-model" ref={host}>
        {error && '无法加载三维模型，请启用 WebGL 后刷新'}
      </div>
      {fruits.map((name, i) => (
        <button className="fs-tank-label" key={name} onClick={() => select(i)}>
          {name} · {Math.round(stock[i])} mL
        </button>
      ))}
      <div className="fs-views">
        {['全景', '正视', '俯视', '灌装特写'].map((n, i) => (
          <button
            key={n}
            aria-pressed={view === i}
            onClick={() => {
              choose(i)
              api.current?.view(i)
            }}
          >
            {n}
          </button>
        ))}
      </div>
      <div className="fs-zoom">
        <button aria-label="重置视角" onClick={() => api.current?.view(view)}>
          <RotateCcw />
        </button>
        <button aria-label={wide ? '退出全屏' : '全屏观察'} onClick={() => expand(!wide)}>
          {wide ? <Minimize2 /> : <Maximize2 />}
        </button>
      </div>
      {id < 0 ? (
        <small className="fs-hint">拖动旋转 · 滚轮缩放 · 点击设备查看参数</small>
      ) : (
        <div className="fs-detail">
          <b>{devices[id]}</b>
          {detail}
          <button aria-label="关闭参数" onClick={() => select(-1)}>
            <X />
          </button>
        </div>
      )}
    </div>
  )
}
