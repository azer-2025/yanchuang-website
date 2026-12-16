export const presets: Record<string, number[]> = {
  日常: [68, 85, 82, 0, 0, 25, 52, 0, 24, 48],
  观影: [12, 0, 12, 1, 1, 26, 50, 0, 23, 8],
  睡眠: [0, 0, 2, 1, 0, 24, 55, 0, 25, 12],
  离家: [0, 15, 70, 0, 0, 28, 58, 0, 26, 0],
}
export const keys = [
  '客厅灯光',
  '窗帘开度',
  '室外光照',
  '空调',
  '电视',
  '室温',
  '湿度',
  '自动联动',
  '设定温度',
  '卧室灯光',
]
export const min = [0, 0, 0, 0, 0, 10, 10, 0, 16, 0]
export const max = [100, 100, 100, 1, 1, 40, 95, 1, 30, 100]
export function actual(v: number[]) {
  const a = [...v]
  if (v[7]) {
    a[0] = v[2] < 35 ? 85 : 15
    a[3] = +(v[5] > v[8] || v[6] > 70)
  }
  return a
}
export const unit = (i: number) => (i === 5 || i === 8 ? '°C' : '%')
export const mode = (v: number[]) =>
  Object.keys(presets).find((k) => presets[k].every((n, i) => n === v[i])) || '自定义'
