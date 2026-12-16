import { SceneSkeleton } from '../../prototype/systems/Skeleton'
import { lazy, Suspense, useState } from 'react'
import {
  House,
  Sun,
  Film,
  Moon,
  DoorOpen,
  Smartphone,
  ZoomIn,
  ZoomOut,
  RotateCcw,
  Lightbulb,
  Blinds,
  AirVent,
  Tv,
  SlidersHorizontal,
  BedDouble,
  Droplets,
  Thermometer,
} from 'lucide-react'
import { QR } from '../../prototype/systems/QR'
import { presets, actual, mode, keys, min, max, unit } from './controls'
import { useRoom } from './useRoom'
import './habitat.css'
const Scene = lazy(() => import('./Residence'))
const rooms = ['全屋', '客厅', '卧室', '餐厨', '书房', '阳台', '卫浴']
export default function Habitat() {
  const { v, edit, room, phones, connect, busy, error } = useRoom(),
    a = actual(v)
  const [tab, open] = useState(0),
    [camera, move] = useState({ step: 0 }),
    [area, view] = useState(0)
  const tabs = ['设备', '环境', '手机遥控']
  const icons = [
    Lightbulb,
    Blinds,
    Sun,
    AirVent,
    Tv,
    Thermometer,
    Droplets,
    SlidersHorizontal,
    Thermometer,
    BedDouble,
  ]
  return (
    <div className="habitat" data-night={v[2] < 35}>
      <header>
        <strong>
          <House />
          栖境 <em>Habitat</em>
        </strong>
        <button onClick={() => open(2)}>
          <Smartphone />
          {phones ? phones + ' 台已连接' : room ? '等待扫码' : '连接手机'}
        </button>
      </header>
      <main>
        <article>
          <div className="hh-head">
            <div>
              <h1>{area ? rooms[area] : '我的家'}</h1>
              <small>模拟住宅 · {mode(v)}模式</small>
            </div>
            <div className="hh-stats">
              <span>
                <Thermometer />
                {v[5]}°C
              </span>
              <span>
                <Droplets />
                {v[6]}%
              </span>
              <span>
                <Sun />
                {v[2]}%
              </span>
            </div>
          </div>
          <div className="hh-stage">
            <Suspense fallback={<SceneSkeleton />}>
              <Scene values={a} camera={camera} area={area} />
            </Suspense>
            <div className="hh-tools">
              {[ZoomIn, ZoomOut, RotateCcw].map((Icon, i) => (
                <button
                  key={i}
                  aria-label={['放大', '缩小', '重置视角'][i]}
                  onClick={() => move({ step: [1, -1, 0][i] })}
                >
                  <Icon />
                </button>
              ))}
            </div>
          </div>
          <div className="hh-views">
            {rooms.map((n, i) => (
              <button
                key={n}
                aria-pressed={area === i}
                onClick={() => {
                  view(i)
                  move({ step: 0 })
                }}
              >
                {n}
              </button>
            ))}
          </div>
        </article>
        <aside>
          <div className="hh-title">
            <h2>生活场景</h2>
            <small>{v[7] ? '自动联动' : '手动控制'}</small>
          </div>
          <div className="hh-modes">
            {Object.entries(presets).map(([n, p], i) => {
              const Icon = [Sun, Film, Moon, DoorOpen][i]
              return (
                <button key={n} disabled={busy} aria-pressed={mode(v) === n} onClick={() => edit({ ...p })}>
                  <Icon />
                  {n}
                </button>
              )
            })}
          </div>
          <nav>
            {tabs.map((n, i) => (
              <button key={n} aria-pressed={tab === i} onClick={() => open(i)}>
                {n}
              </button>
            ))}
          </nav>
          <section key={tab} className={tab === 0 ? 'hh-tiles' : undefined}>
            {tab === 2 ? (
              <div className="hh-remote">
                <h2>{phones ? '手机已连接' : room ? '扫码控制住宅' : '双屏联动'}</h2>
                <p>手机和电脑连接同一 Wi-Fi，用手机浏览器扫描二维码。退出体验或 30 分钟后连接失效。</p>
                {room && (
                  <>
                    <QR value={room} />
                    <a href={room} target="_blank" rel="noreferrer">
                      在新窗口打开遥控器
                    </a>
                  </>
                )}
                <button disabled={busy} onClick={connect}>
                  {room ? '断开连接' : busy ? '连接中…' : '生成遥控二维码'}
                </button>
              </div>
            ) : (
              (tab ? [7, 2, 5, 6, 8] : [0, 9, 1, 8, 3, 4]).map((i) => {
                const Icon = icons[i],
                  locked = !!v[7] && (i === 0 || i === 3),
                  toggle = max[i] === 1
                return (
                  <div key={i} className="hh-row" data-device={i} data-on={!!a[i]}>
                    <div>
                      <Icon />
                      {keys[i]}
                      {locked && <small>自动</small>}
                      {toggle ? (
                        <button
                          role="switch"
                          aria-checked={!!a[i]}
                          aria-label={keys[i]}
                          disabled={locked || busy}
                          onClick={() => edit({ [i]: 1 - a[i] })}
                        />
                      ) : (
                        <output>
                          {a[i]}
                          {unit(i)}
                        </output>
                      )}
                    </div>
                    {!toggle && (
                      <input
                        type="range"
                        aria-label={keys[i]}
                        min={min[i]}
                        max={max[i]}
                        disabled={locked || busy}
                        value={a[i]}
                        onChange={(e) => edit({ [i]: +e.target.value })}
                      />
                    )}
                  </div>
                )
              })
            )}
            {tab === 1 && (
              <p>
                联动开启后，光照低于 35% 时客厅灯光调至 85%，否则调至 15%。室温高于设定温度或湿度超过 70%
                时开启空调。切换生活场景将恢复手动控制。
              </p>
            )}
            {error && <p role="status">{error}</p>}
          </section>
        </aside>
      </main>
    </div>
  )
}
