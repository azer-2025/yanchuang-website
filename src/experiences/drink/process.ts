export const fruits = ['鲜橙', '葡萄', '青柠']
export const colors = ['#ff9630', '#9160cc', '#8ac944']
export const recipes: Record<string, number[]> = {
  橙光: [60, 20, 20],
  紫霞: [10, 80, 10],
  青夏: [30, 10, 60],
}
export const stages = ['进瓶', '计量', '搅拌', '灌装', '封盖', '出瓶']
export const starts = [0, 1, 3, 5, 7, 9, 10]
export const cycle = starts[stages.length]
export const capacity = 3000
export type Plan = { mix: number[]; size: number; count: number }
export const needs = (p: Plan) => p.mix.map((n) => (n * p.size * p.count) / 100)
export const shortage = (p: Plan, stock: number[]) => needs(p).map((n, i) => Math.max(0, n - stock[i]))
export function read(p: Plan, elapsed: number) {
  const done = Math.min(p.count, Math.floor(elapsed / cycle)),
    end = done === p.count,
    t = end ? 0 : elapsed % cycle
  const stage = end ? stages.length : starts.findIndex((n) => n > t) - 1
  const progress = (i: number) => Math.min(1, Math.max(0, (t - starts[i]) / (starts[i + 1] - starts[i])))
  const dose = progress(1),
    fill = Math.min(1, Math.max(0, (t * 1000 - 5350) / 1300))
  const used = p.mix.map((n) => Math.round(n * p.size * (done + dose)) / 100)
  return {
    stage,
    done,
    end,
    used,
    t,
    dose,
    fill,
    mixer: p.size * (dose - fill),
    bottle: p.size * fill,
    infeed: progress(0),
    transfer: Math.min(1, progress(4) * 2),
    outfeed: progress(5),
  }
}
export function blend(mix: number[]) {
  return (
    'rgb(' +
    [1, 3, 5]
      .map((k) =>
        Math.round(
          colors.reduce((sum, c, i) => sum + parseInt(c.slice(k, k + 2), 16) * mix[i], 0) /
            Math.max(
              1,
              mix.reduce((s, v) => s + v, 0),
            ),
        ),
      )
      .join(',') +
    ')'
  )
}
