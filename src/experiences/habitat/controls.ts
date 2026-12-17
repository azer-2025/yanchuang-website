// Keep field order stable. Both the browser and the LAN remote send patches by index.
export const keys = ['台灯亮度', '窗帘开度', '窗边照度', '自动联动', '夜间隐私', '补光阈值', '遮阳阈值']
export const min = [0, 0, 0, 0, 0, 50, 600]
export const max = [100, 100, 2000, 1, 1, 450, 1800]
export const presets: Record<string, number[]> = {
  强光: [0, 0, 1500, 1, 0, 300, 1000],
  自然光: [0, 100, 500, 1, 0, 300, 1000],
  弱光: [80, 100, 150, 1, 0, 300, 1000],
  夜间: [90, 0, 20, 1, 1, 300, 1000],
}
// This function is also embedded in home-phone.html by the LAN server.
export function actual(v: number[]) {
  const a = [...v]
  const [, , lux, auto, night, fill, shade] = v
  if (auto) {
    a[0] = night ? 90 : lux < fill ? 80 : 0
    a[1] = night || lux >= shade ? 0 : 100
  }
  return a
}
export const unit = (i: number) => (i === 2 || i === 5 || i === 6 ? ' lx' : '%')
