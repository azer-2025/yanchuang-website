import { useEffect, useRef, useState } from 'react'

// Measured in the 2400 × 1350 camera of design/Habitat-Lab.blend.
export const parts = [
  {
    title: 'STM32 主控板',
    model: 'STM32F103C8T6',
    x: 591,
    y: 812,
    text: '核心板通过 I²C 读取窗边照度，比较设定阈值，再分别控制步进电机和台灯。',
  },
  {
    title: '光照传感器',
    model: 'BH1750FVI',
    x: 1056,
    y: 603,
    text: '固定在窗框左侧，避开卷帘遮挡，采集环境照度。拖动“窗边照度”，模拟阳光照射或遮住探头。',
  },
  {
    title: '卷帘电机',
    model: '28BYJ-48 · 5 V',
    x: 970,
    y: 317,
    text: '步进电机带动卷轴收放帘布。上下两个微动开关标记行程终点，触发后电机停止。',
  },
  {
    title: 'LED 台灯',
    model: 'AO3400A · PWM',
    x: 2066,
    y: 567,
    text: '主控输出 PWM 信号，经 MOSFET 调节 LED 亮度。环境偏暗时自动补光，也可手动调整。',
  },
  {
    title: '电机驱动',
    model: 'ULN2003A',
    x: 827,
    y: 671,
    text: '驱动板把单片机的四路控制信号转换成线圈电流。切换通电顺序，让卷帘向上或向下运动。',
  },
  {
    title: 'OLED 显示屏',
    model: 'SSD1306 · 0.96 英寸',
    x: 524,
    y: 640,
    text: '显示照度、窗帘开度和台灯亮度。开度为 100% 时卷帘完全收起，0% 时完全放下。',
  },
]

// Interrupting a movement starts from the current position, even on rapid remote updates.
export function useCurtain(target: number) {
  const [position, show] = useState(target)
  const current = useRef(target)
  useEffect(() => {
    const start = performance.now()
    const from = current.current
    if (from === target) return
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) {
      current.current = target
      show(target)
      return
    }
    let frame: number
    const tick = (now: number) => {
      const t = Math.max(0, Math.min(1, (now - start) / (Math.abs(from - target) * 15)))
      current.current = t === 1 ? target : from + (target - from) * t
      show(current.current)
      if (t < 1) frame = requestAnimationFrame(tick)
    }
    frame = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(frame)
  }, [target])
  return position
}

// Camera-space endpoints on the two guide rails, shared by the cloth mask and hem.
export function railAt(position: number) {
  const drop = 1 - position / 100
  return { left: 1100 + 5 * drop, right: 1759 - 32 * drop, y1: 359 + 497 * drop, y2: 393 + 520 * drop }
}

export default function Hardware({ values, position }: { values: number[]; position: number }) {
  const [brightness, target, lux, auto] = values
  const { left, right, y1, y2 } = railAt(position)
  return (
    <svg className="hc-instruments" viewBox="0 0 2400 1350" aria-hidden="true">
      <defs>
        <linearGradient id="hc-rail" x2="0" y2="1">
          <stop stopColor="#41382c" />
          <stop offset=".28" stopColor="#e7ddc8" />
          <stop offset=".48" stopColor="#bfb9ac" />
          <stop offset="1" stopColor="#534d45" />
        </linearGradient>
      </defs>
      <g opacity={Math.min(1, 0.4 + lux / 700 + brightness / 350)}>
        <rect
          transform={`matrix(1 ${(y2 - y1) / (right - left)} 0 1 ${left - 2} ${y1 - 4})`}
          width={right - left + 4}
          height="11"
          rx="2"
          fill="url(#hc-rail)"
        />
      </g>
      <g
        transform="translate(445,598) rotate(-1.8)"
        fill="#9be8ff"
        fontFamily="Consolas, monospace"
        fontWeight="bold"
      >
        <text y="32" fontSize="34">
          {lux} lx
        </text>
        <text y="58" fontSize="19">
          OPEN {Math.round(position)}%
        </text>
        <text y="81" fontSize="18">
          LED {brightness}% {auto ? 'AUTO' : 'MAN'}
        </text>
      </g>
      {position !== target &&
        [0, 1, 2, 3].map((i) => (
          <circle
            className="hc-phase"
            key={i}
            cx={783 - i * 0.5}
            cy={702 - 19 * i}
            r="6"
            fill="#ffac72"
            style={{ animationDelay: `${i * (target > position ? 0.07 : -0.07)}s` }}
          />
        ))}
      <circle cx="1061" cy="394" r="6.5" fill={position === 100 ? '#ffb084' : '#531b12'} />
      <circle cx="1068" cy="840" r="6.5" fill={position === 0 ? '#ffb084' : '#531b12'} />
    </svg>
  )
}
