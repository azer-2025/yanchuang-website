export type Point = [number, number]
export type District = {
  points: Point[]
  edges: Point[]
  roads: Point[][][]
  blocks: Point[][]
  parks: Point[][]
  water: Point[][]
  labels: [number, number, string, number, number, number][]
}
export type Stop = { order: number; pickup: boolean; node: number; name: string }
export type Trip = { stops: Stop[]; path: Point[]; meters: number[]; arrival: number[]; distance: number }
export const strategies = ['蚁群算法', '遗传算法', '贪心算法', '随机基准']
export const defaults = { ants: 24, rounds: 45, decay: 35 }
export const dist = (a: Point, b: Point) => Math.hypot(a[0] - b[0], a[1] - b[1])
export const km = (v: number) => (v / 1000).toFixed(2) + ' km'
export function graph(data: District) {
  const { points, edges } = data
  const links: Point[][] = points.map(() => [])
  for (const [a, b] of edges) {
    const d = dist(points[a], points[b])
    links[a].push([b, d])
    links[b].push([a, d])
  }
  const cache = new Map<number, { length: Float64Array; prev: Int32Array }>()
  function tree(source: number) {
    const saved = cache.get(source)
    if (saved) return saved
    const length = new Float64Array(points.length).fill(Infinity),
      prev = new Int32Array(points.length).fill(-1)
    const heap: Point[] = [[0, source]]
    length[source] = 0
    while (heap.length) {
      const [cost, u] = heap[0],
        tail = heap.pop()!
      if (heap.length) {
        let i = 0
        while (i * 2 + 1 < heap.length) {
          let child = i * 2 + 1
          if (child + 1 < heap.length && heap[child + 1][0] < heap[child][0]) child++
          if (tail[0] <= heap[child][0]) break
          heap[i] = heap[child]
          i = child
        }
        heap[i] = tail
      }
      if (cost > length[u]) continue
      for (const [v, w] of links[u]) {
        const d = cost + w
        if (d >= length[v]) continue
        length[v] = d
        prev[v] = u
        let j = heap.length
        while (j > 0) {
          const parent = (j - 1) >> 1
          if (heap[parent][0] <= d) break
          heap[j] = heap[parent]
          j = parent
        }
        heap[j] = [d, v]
      }
    }
    if (cache.size >= 48) cache.delete(cache.keys().next().value!)
    const entry = { length, prev }
    cache.set(source, entry)
    return entry
  }
  function nearest(p: Point) {
    let best = Infinity,
      node = 0
    points.forEach(([x, y], i) => {
      const d = (x - p[0]) ** 2 + (y - p[1]) ** 2
      if (d < best) {
        node = i
        best = d
      }
    })
    return node
  }
  function path(start: number, stops: Stop[]): Trip {
    const path = [points[start]],
      meters = [0],
      arrival: number[] = []
    let from = start,
      distance = 0
    for (const stop of stops) {
      const { prev, length } = tree(from)
      if (!Number.isFinite(length[stop.node])) throw Error('配送点不在可通行路网内')
      const leg: number[] = []
      for (let n = stop.node; n !== from; n = prev[n]) leg.push(n)
      for (const n of leg.reverse()) {
        path.push(points[n])
        meters.push(distance + length[n])
      }
      distance += length[stop.node]
      arrival.push(distance)
      from = stop.node
    }
    return { path, meters, arrival, distance, stops }
  }
  return { nearest, path, distance: (a: number, b: number) => tree(a).length[b] }
}
export type Graph = ReturnType<typeof graph>
export function position(t: Trip, at: number): Point {
  const i = t.meters.findIndex((d) => d > at)
  if (i < 1) return t.path[t.path.length - 1]
  const a = t.path[i - 1],
    b = t.path[i],
    k = (at - t.meters[i - 1]) / (t.meters[i] - t.meters[i - 1])
  return [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k]
}
// Stops come in pickup / delivery pairs. A delivery is never eligible before its pickup.
export function compare(g: Graph, start: number, stops: Stop[], config: typeof defaults) {
  if (!stops.length) return []
  const nodes = [...stops.map((s) => s.node), start],
    n = stops.length
  const matrix = nodes.map((a) => nodes.map((b) => g.distance(a, b)))
  const all = stops.map((_, i) => i)
  const score = (path: number[]) => path.reduce((d, x, i) => d + matrix[i ? path[i - 1] : n][x], 0)
  const repair = (genes: number[]) => {
    const seen = new Set<number>()
    return genes.map((i) => {
      const p = i - (i % 2)
      if (seen.has(p)) return p + 1
      seen.add(p)
      return p
    })
  }
  return strategies.map((name, method) => {
    let seed = 32027
    const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647
    const time = performance.now()
    const pheromone = nodes.map(() => nodes.map(() => 1))
    function route() {
      const pool = all.filter((i) => i % 2 === 0),
        order: number[] = []
      let last = n
      while (pool.length) {
        let j = 0
        if (method === 2) {
          for (let k = 1; k < pool.length; k++) if (matrix[last][pool[k]] < matrix[last][pool[j]]) j = k
        } else if (method === 0) {
          const weights = pool.map((p) => pheromone[last][p] / Math.max(1, matrix[last][p]) ** 2)
          let v = rand() * weights.reduce((a, b) => a + b, 0)
          j = Math.max(
            0,
            weights.findIndex((w) => (v -= w) <= 0),
          )
        } else j = Math.floor(rand() * pool.length)
        last = pool.splice(j, 1)[0]
        order.push(last)
        if (last % 2 === 0) pool.push(last + 1)
      }
      return order
    }
    let best = method === 0 ? all : route(),
      length = score(best)
    const snapshots: { distance: number; order: number[] }[] = []
    let population: number[][] = []
    for (let r = 0; r < (method > 1 ? 1 : config.rounds); r++) {
      const candidates = Array.from({ length: method > 1 ? 1 : config.ants }, () => {
        if (method !== 1 || !population.length) return method > 1 ? best : route()
        const parent = () => population[Math.floor(rand() * population.length)]
        const child = parent().slice(0, Math.floor(rand() * n))
        child.push(...parent().filter((x) => !child.includes(x)))
        const a = Math.floor(rand() * n),
          b = Math.floor(rand() * n)
        ;[child[a], child[b]] = [child[b], child[a]]
        return repair(child)
      })
        .map((order) => ({ order, d: score(order) }))
        .sort((a, b) => a.d - b.d)
      if (candidates[0].d < length) {
        best = candidates[0].order
        length = candidates[0].d
      }
      if (method === 0) {
        pheromone.forEach((row) => row.forEach((v, i) => (row[i] = v * (1 - config.decay / 100))))
        for (const { order, d } of candidates)
          order.forEach((v, i) => (pheromone[i ? order[i - 1] : n][v] += 1000 / Math.max(1, d)))
      }
      if (method === 1)
        population = [best, ...candidates.slice(0, Math.ceil(config.ants / 3)).map((c) => c.order)]
      snapshots.push({ distance: length, order: best })
    }
    return {
      name,
      snapshots,
      ms: performance.now() - time,
      trip: g.path(
        start,
        best.map((i) => stops[i]),
      ),
    }
  })
}
