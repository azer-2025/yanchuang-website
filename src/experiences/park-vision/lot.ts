export const bays = Array.from({ length: 12 }, (_, i) => i)
export const code = (zone: number, i: number) => 'ABC'[zone] + String(i + 1).padStart(2, '0')
export const seed = [
  [0, 1, 3, 4, 7, 8, 10],
  [0, 2, 3, 5, 6, 8, 9, 10, 11],
  [1, 3, 6, 7, 9],
]
export const x = (i: number) => 180 + (i % 6) * 120
export const y = (i: number) => (i < 6 ? 157 : 443)
export function path(i: number, east: boolean) {
  const dx = Math.abs(x(i) - (east ? 940 : 20))
  return {
    meters: Math.round((dx + 143) / 44),
    line: 'M' + (east ? 940 : 20) + ' 300 H' + x(i) + ' V' + y(i),
    turn: i < 6 !== east ? '左转' : '右转',
  }
}
export function best(busy: number[], east: boolean, charging: boolean) {
  return (
    bays
      .filter((i) => !busy.includes(i) && (!charging || i % 6 === 5))
      .sort((a, b) => path(a, east).meters - path(b, east).meters)[0] ?? -1
  )
}
export function scene(busy: number[], zone: number) {
  const canvas = document.createElement('canvas')
  canvas.width = 1920
  canvas.height = 1200
  const c = canvas.getContext('2d')!
  c.scale(2, 2)
  function box(a: number, b: number, w: number, h: number, color: string | CanvasGradient, r = 0) {
    c.fillStyle = color
    c.beginPath()
    c.roundRect(a, b, w, h, r)
    c.fill()
  }
  function grad(a: number, w: number, ...colors: string[]) {
    const g = c.createLinearGradient(a, 0, a + w, 0)
    colors.forEach((s, i) => g.addColorStop(i / (colors.length - 1), s))
    return g
  }
  box(0, 0, 960, 600, '#333b45')
  let v = 92
  const rand = () => (v = (v * 16807) % 2147483647) / 2147483647
  for (let i = 0; i < 84000; i++)
    box(rand() * 960, rand() * 600, rand() * 2, 1, rand() < 0.5 ? '#ffffff0c' : '#00000016')
  for (const f of [0, 1]) {
    c.save()
    if (f) {
      c.translate(960, 600)
      c.rotate(Math.PI)
    }
    box(0, 0, 960, 37, '#737b7d')
    box(0, 32, 960, 7, '#adb3b1')
    box(0, 39, 960, 8, '#12182055')
    for (let i = 0; i < 960; i += 48) box(i, 0, 1, 38, '#49575c')
    for (let i = 0; i < 720; i += 120) {
      box(120 + i, 54, 120, 3, '#b7bec5')
      box(119 + i, 54, 3, 195, '#b7bec5')
      box(839, 54, 3, 195, '#b7bec5')
      box(164 + i, 65, 32, 6, '#181c21')
      box(172 + i, 65, 16, 5, '#e4bc5f')
    }
    for (let i = 0; i < 2; i++) {
      c.save()
      c.translate(i ? 855 : 11, 0)
      box(0, -5, 94, 253, '#171c23', 25)
      box(0, -8, 94, 250, '#abb2af', 25)
      box(5, -9, 84, 245, '#192f2c', 20)
      for (let j = 0; j < 1900; j++)
        box(
          9 + rand() * 67,
          rand() * 219,
          rand() * 9,
          rand() * 8,
          ['#233d34', '#325041', '#45654f', '#51745a', '#294434'][j % 5],
          4,
        )
      c.restore()
    }
    c.restore()
  }
  for (let i = 102; i < 900; i += 46) box(i, 299, 24, 2, '#d7dfe052')
  for (const a of [48, 912]) {
    c.save()
    c.translate(a, 300)
    if (a > 480) c.rotate(Math.PI)
    c.fillStyle = '#c9ced3'
    c.fill(new Path2D('M-24 -4H4V-13L26 0 4 13V4H-24Z'))
    c.restore()
  }
  busy.forEach((i) => {
    c.save()
    c.translate(x(i), y(i))
    c.rotate((i % 3 ? 0 : Math.PI) + (rand() - 0.5) * 0.065)
    const paint = [
      '#d4dde3',
      '#70849c',
      '#fafafa',
      '#1d2635',
      '#b34839',
      '#b5baba',
      '#30394b',
      '#edf0eb',
      '#3576af',
      '#d1c5b3',
      '#252936',
      '#afb7be',
    ][(i + zone * 3) % 12]
    c.shadowColor = '#080f1b'
    c.shadowOffsetX = 9
    c.shadowOffsetY = 10
    c.shadowBlur = 22
    box(-39, -81, 78, 162, '#11151d', 18)
    c.shadowColor = 'transparent'
    box(-39, -82, 78, 163, paint, 18)
    box(-39, -82, 78, 163, grad(-39, 78, '#0008', '#fff5', '#0001', '#fff2', '#0008'), 18)
    box(-33, -46, 66, 106, '#101820', 17)
    box(-30, -44, 60, 99, grad(-30, 60, '#111c28', '#4e6072', '#1a2431'), 15)
    box(-26, -22, 52, 59, paint, 10)
    box(-26, -22, 52, 59, grad(-26, 52, '#fff7', '#fff2', '#0002'), 10)
    if (i % 3 === 1) box(-22, -17, 44, 28, '#152431', 5)
    for (const sign of [-1, 1]) {
      c.save()
      c.scale(sign, 1)
      box(35, -36, 10, 6, paint, 3)
      box(17, -78, 15, 5, '#faffff', 3)
      box(15, 72, 18, 5, '#fa4a3f', 3)
      box(27, 2, 7, 4, paint)
      box(29, -67, 1, 19, '#fff6')
      c.restore()
    }
    box(-8, 76, 16, 4, '#6587ba', 1)
    c.restore()
  })
  return canvas
}
