import { Vector3 } from 'three'
export const names = ['底座回转', '肩部俯仰', '肘部俯仰', '前臂旋转', '腕部俯仰', '末端旋转']
export const limits = [170, 95, 145, 180, 120, 360]
export const lengths = [0.44, 1.42, 1.04, 0.47, 0.29, 0.41]
export const axes = ['y', 'z', 'z', 'y', 'z', 'y'] as const
const vectors = axes.map((a) => (a === 'y' ? new Vector3(0, 1, 0) : new Vector3(0, 0, 1)))
export const rad = Math.PI / 180
export const zero = [0, 0, 0, 0, 0, 0]
export const sample = [
  [-12, 26, -124, 0, -70, 0],
  [-40, 10, -110, 12, -58, 40],
  [5, -20, -98, 0, -57, 85],
  [42, 12, -110, -12, -62, 125],
  [-12, 26, -124, 0, -70, 0],
]
export function tip(v: number[]) {
  const p = new Vector3(0.12, 0, 0)
  for (let i = 5; i >= 0; i--) {
    p.y += lengths[i]
    p.applyAxisAngle(vectors[i], v[i] * rad)
  }
  p.y += 0.22
  return p
}
export function pose(points: number[][], time: number) {
  const i = Math.min(Math.floor(time), points.length - 2),
    t = time - i
  return points[i].map((v, j) => v + (points[i + 1][j] - v) * t * t * (3 - 2 * t))
}
export const duration = 2
