import { useState } from 'react'
import { Plus } from 'lucide-react'
import Hardware, { parts, railAt } from './Hardware'

const base = ['day', 'night', 'on-day', 'on-night']
const shade = ['blind-day', 'blind-night', 'on-blind-day', 'on-blind-night']
const photos = [...base, ...shade].map((name) => new URL(`./lab/${name}.webp`, import.meta.url).href)

// Blend the four fixed-camera light passes. The cloth has its own cropped set, so
// the lit patch on the shade stays in place as its bottom edge moves.
function Lighting({
  night,
  led,
  offset,
  onReady,
}: {
  night: number
  led: number
  offset: number
  onReady?: () => void
}) {
  const frame = (i: number) => (
    <img
      src={photos[i + offset]}
      alt=""
      draggable={false}
      onLoad={i === 0 ? onReady : undefined}
      onError={i === 0 ? onReady : undefined}
      style={{ opacity: i % 2 ? night : 1 }}
    />
  )
  return (
    <>
      {frame(0)}
      {frame(1)}
      <div className="hc-lit" style={{ opacity: led }}>
        {frame(2)}
        {frame(3)}
      </div>
    </>
  )
}

export default function Residence({
  values,
  position,
  focus,
  inspect,
}: {
  values: number[]
  position: number
  focus: number | null
  inspect: (key: number) => void
}) {
  const [ready, setReady] = useState(false)
  const [light, , lux] = values
  const night = 1 - Math.min(1, Math.max(0, (lux - 20) / 480))
  const selected = focus === null ? null : parts[focus]
  const zoom = focus === 1 || focus === 4 || focus === 5 ? 2.7 : 2.05
  // Clamp camera travel to keep the edge of the render outside the close-up.
  const travel = (coordinate: number) =>
    Math.max(-0.41, Math.min(0.41, ((0.5 - coordinate) * zoom) / (zoom - 1))) * (zoom - 1) * 100
  const camera = selected
    ? `translate(${travel(selected.x / 2400)}%, ${travel(selected.y / 1350)}%) scale(${zoom})`
    : 'none'
  const { y1, y2, left, right } = railAt(position)
  // Extrapolate the oblique hem to both edges of the 700 x 600 cropped layer.
  const cut = (x: number) => (y1 + ((x - left) * (y2 - y1)) / (right - left) - 320) / 6
  const lighting = { night, led: light / 100 }
  return (
    <div className="hc-stage">
      <div className="hc-ambient" aria-hidden="true">
        <Lighting {...lighting} offset={0} />
      </div>
      <div className="hc-frame">
        <div className="hc-photo" data-loading={!ready} style={{ transform: camera }}>
          <div
            className="hc-lighting"
            style={{ filter: `brightness(${1 + Math.max(0, lux - 500) / 5300})` }}
          >
            <Lighting {...lighting} offset={0} onReady={() => setReady(true)} />
            <div
              hidden={!ready}
              className="hc-cloth"
              style={{ clipPath: `polygon(0 0,100% 0,100% ${cut(1780)}%,0 ${cut(1080)}%)` }}
            >
              <Lighting {...lighting} offset={4} />
            </div>
          </div>
          {ready && <Hardware values={values} position={position} />}
          {ready &&
            !selected &&
            parts.slice(0, 4).map(({ title, x, y }, i) => (
              <button
                key={title}
                className="hc-point"
                aria-label={`查看${title}`}
                style={{ left: `${x / 24}%`, top: `${y / 13.5}%` }}
                onClick={() => inspect(i)}
              >
                <Plus />
                <span>{title}</span>
              </button>
            ))}
        </div>
      </div>
    </div>
  )
}
