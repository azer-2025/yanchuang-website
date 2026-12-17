import { useEffect, useMemo, useRef, useState, type CSSProperties } from 'react'
import {
  ArrowLeft,
  ArrowUpRight,
  Blinds,
  ChevronRight,
  CloudSun,
  Cpu,
  LampDesk,
  Moon,
  Settings2,
  Smartphone,
  Sun,
  SunDim,
  X,
} from 'lucide-react'
import { QR } from '../../prototype/systems/QR'
import { presets, actual, keys, min, max, unit } from './controls'
import { useRoom } from './useRoom'
import { parts, useCurtain } from './Hardware'
import Residence from './Residence'
import './habitat.css'

const scenes = Object.entries(presets).map(([name, state], i) => ({
  name,
  state,
  Icon: [Sun, CloudSun, SunDim, Moon][i],
}))
const sheets = ['硬件清单', '联动设置', '手机遥控']

export default function Habitat() {
  const { v, edit, room, phones, connect, busy, error } = useRoom()
  const a = useMemo(() => actual(v), [v])
  const [light, target, lux, auto, night, fill, shade] = a
  const position = useCurtain(target)
  const [focus, inspect] = useState<number | null>(null)
  const [sheet, open] = useState(0)
  const dialog = useRef<HTMLDialogElement>(null)
  const selected = focus === null ? null : parts[focus]
  const status =
    position !== target
      ? target > position
        ? '正在收起卷帘'
        : '正在放下卷帘'
      : !auto
        ? '手动控制'
        : night
          ? '夜间关帘，台灯照明'
          : lux >= shade
            ? '强光遮阳，卷帘关闭'
            : lux < fill
              ? '光线偏暗，台灯补光'
              : '自然采光，台灯关闭'

  useEffect(() => {
    if (focus === null) return
    const back = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !dialog.current?.open) {
        event.preventDefault()
        inspect(null)
      }
    }
    document.addEventListener('keydown', back)
    return () => document.removeEventListener('keydown', back)
  }, [focus])

  function show(index: number) {
    open(index)
    dialog.current?.showModal()
  }
  function change(i: number, value: number) {
    if (i < 2) edit({ 0: light, 1: target, 3: 0, [i]: value })
    else if (i === 2) edit({ 2: value, 4: 0 })
    else edit({ [i]: value })
  }
  function range(i: number) {
    const Icon = [LampDesk, Blinds, Sun][i]
    return (
      <label className="hc-range" key={i}>
        <span>
          {Icon && <Icon />}
          {keys[i]}
          <b>
            {i === 1 ? Math.round(position) : a[i]}
            <small>{unit(i)}</small>
          </b>
        </span>
        <input
          type="range"
          min={min[i]}
          max={max[i]}
          value={a[i]}
          disabled={busy}
          aria-label={keys[i]}
          style={{ '--pct': `${(100 * (a[i] - min[i])) / (max[i] - min[i])}%` } as CSSProperties}
          onChange={(e) => change(i, +e.target.value)}
        />
      </label>
    )
  }

  return (
    <div className="habitat" data-focus={!!selected}>
      <Residence values={a} position={position} focus={focus} inspect={inspect} />
      <header>
        <div className="hc-brand">
          <Cpu />
          栖境 <strong>Habitat</strong>
          <span>交互仿真</span>
        </div>
        <div className="hc-menu">
          {sheets.map((name, i) => {
            const Icon = [Cpu, Settings2, Smartphone][i]
            return (
              <button key={name} onClick={() => show(i)} aria-label={name} title={name}>
                <Icon />
                <span>{i === 2 && phones ? `${phones} 台在线` : name}</span>
              </button>
            )
          })}
        </div>
      </header>
      {selected ? (
        <section className="hc-caption" data-right={selected.x < 900} aria-live="polite">
          <button onClick={() => inspect(null)}>
            <ArrowLeft /> 返回全景
          </button>
          <h1>{selected.title}</h1>
          <strong>{selected.model}</strong>
          <p>{selected.text}</p>
        </section>
      ) : (
        <div className="hc-title">
          <h1>窗帘与照明联动</h1>
          <p>
            STM32F103C8T6 <span>·</span> 光照实验台
          </p>
        </div>
      )}
      <main className="hc-deck">
        <div className="hc-toolbar">
          <div className="hc-presets" role="group" aria-label="模拟光照场景">
            {scenes.map(({ name, state, Icon }) => (
              <button
                key={name}
                disabled={busy}
                aria-pressed={!!auto && lux === state[2] && night === state[4]}
                onClick={() => edit({ 2: state[2], 3: 1, 4: state[4] })}
              >
                <Icon />
                {name}
              </button>
            ))}
          </div>
          <span className="hc-status" role="status">
            {status}
          </span>
          <button
            className="hc-auto"
            role="switch"
            aria-checked={!!auto}
            disabled={busy}
            onClick={() => edit(auto ? { 0: light, 1: target, 3: 0 } : { 3: 1 })}
          >
            自动联动
            <i />
          </button>
        </div>
        <div className="hc-inputs">{[2, 1, 0].map(range)}</div>
      </main>
      <dialog
        ref={dialog}
        className="hc-sheet"
        onCancel={(e) => e.stopPropagation()}
        aria-labelledby="hc-heading"
      >
        <div className="hc-heading">
          <h2 id="hc-heading">{sheets[sheet]}</h2>
          <button aria-label="关闭" onClick={() => dialog.current?.close()}>
            <X />
          </button>
        </div>
        {sheet === 0 &&
          parts.map(({ title, model }, i) => (
            <button
              className="hc-part"
              key={model}
              onClick={() => {
                dialog.current?.close()
                inspect(i)
              }}
            >
              {title}
              <span>{model}</span>
              <ChevronRight />
            </button>
          ))}
        {sheet === 1 && (
          <>
            <p>
              调节自动模式的触发条件。低于补光阈值时台灯调到
              80%，达到遮阳阈值时放下卷帘。夜间模式优先关帘，台灯调到 90%。
            </p>
            {range(5)}
            {range(6)}
            <p>直接调节窗帘或台灯会切换到手动控制。选择光照场景可恢复自动联动。</p>
            <button className="hc-action" disabled={busy} onClick={() => edit({ 5: 300, 6: 1000 })}>
              恢复默认阈值
            </button>
          </>
        )}
        {sheet === 2 && (
          <div className="hc-remote">
            <p>
              {phones
                ? '手机已连接，可以直接控制实验台。'
                : '手机与电脑连接同一 Wi-Fi，扫码后可调节光照、卷帘和台灯。配对有效期为 30 分钟。'}
            </p>
            {room && (
              <>
                <QR value={room} />
                <a href={room} target="_blank" rel="noreferrer">
                  在新窗口打开遥控器 <ArrowUpRight />
                </a>
              </>
            )}
            <button className="hc-action" disabled={busy} onClick={connect}>
              {room ? '断开连接' : busy ? '连接中…' : '生成遥控二维码'}
            </button>
            {error && <p role="status">{error}</p>}
          </div>
        )}
      </dialog>
    </div>
  )
}
