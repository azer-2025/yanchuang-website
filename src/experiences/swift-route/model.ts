import { type Graph, type Stop, type Trip } from './routing.ts'
export type Store = { id: number; name: string; node: number; food: string }
export type Rider = { id: number; name: string; node: number; online: boolean }
export type Order = {
  id: number
  store: number
  address: string
  node: number
  food: string
  fee: number
  urgent: boolean
  rider: number
  state: '待分配' | '待取餐' | '配送中' | '已送达' | '已取消'
}
export type Run = { trip: Trip; rider: number; strategy: string; original: number; time: string }
export const locations = [
  ['人民广场', 4430, 4370],
  ['上海大剧院', 4270, 4190],
  ['南京东路', 5320, 3390],
  ['外滩源', 5790, 2900],
  ['新天地', 4230, 5670],
  ['人民公园', 4540, 3930],
  ['豫园', 6140, 4760],
  ['上海博物馆', 4540, 4570],
  ['静安雕塑公园', 3100, 3640],
  ['黄浦图书馆', 5120, 4870],
  ['上海自然博物馆', 3010, 3720],
  ['福州路书店', 5430, 4100],
  ['大世界', 5020, 4690],
  ['新闸路', 3630, 3150],
  ['北外滩', 6490, 2430],
  ['陆家嘴', 7040, 3740],
] as const
export function initial(g: Graph) {
  const places = locations.map(([name, x, y]) => ({ name, node: g.nearest([x, y]) }))
  const stores: Store[] = [
    { id: 1, name: '山野轻食 · 人广店', node: g.nearest([4240, 3900]), food: '炙烤鸡腿能量碗' },
    { id: 2, name: '拾光咖啡 · 南京东路店', node: g.nearest([5090, 3510]), food: '冰燕麦拿铁' },
    { id: 3, name: '巷口小笼 · 福州路店', node: g.nearest([5410, 4130]), food: '鲜肉小笼套餐' },
    { id: 4, name: '稻香饭堂 · 淮海路店', node: g.nearest([4360, 5080]), food: '黑椒牛肉饭' },
    { id: 5, name: '青柠茶社 · 新天地店', node: g.nearest([4310, 5650]), food: '手打柠檬茶' },
  ]
  const riders = ['陈宇', '林小北', '周然', '许佳', '姜远'].map((name, i) => ({
    name,
    id: i + 1,
    node: g.nearest(
      (
        [
          [3670, 4330],
          [5640, 3190],
          [3490, 5550],
          [5570, 5150],
          [4840, 3000],
        ] as [number, number][]
      )[i],
    ),
    online: i !== 4,
  }))
  const orders: Order[] = [
    [1, 1, 9],
    [1, 2, 3],
    [1, 3, 7],
    [1, 1, 2],
    [0, 4, 4],
    [0, 3, 6],
    [0, 2, 12],
    [0, 5, 1],
    [0, 1, 13],
  ].map(([rider, store, dest], i) => ({
    id: 10243 + i,
    store,
    rider,
    address: places[dest].name,
    node: places[dest].node,
    food: stores[store - 1].food,
    fee: 6 + (i % 5),
    urgent: i === 0 || i === 5,
    state: rider ? '待取餐' : '待分配',
  }))
  return { places, orders, riders, stores }
}
export function stopsFor(orders: Order[], stores: Store[]): Stop[] {
  return orders.flatMap((o) => {
    const shop = stores.find((x) => x.id === o.store)!
    return [
      { order: o.id, pickup: true, name: shop.name, node: shop.node },
      { order: o.id, pickup: false, name: o.address, node: o.node },
    ]
  })
}
export function automatic(orders: Order[], stores: Store[], riders: Rider[], g: Graph) {
  const load = riders.map((r) => orders.filter((o) => o.rider === r.id && o.state === '待取餐').length)
  const picks = new Map<number, number>()
  for (const order of orders
    .filter((o) => o.state === '待分配')
    .sort((a, b) => Number(b.urgent) - Number(a.urgent))) {
    const store = stores.find((s) => s.id === order.store)!
    const score = riders.map((r, i) =>
      r.online && load[i] < 8 ? g.distance(r.node, store.node) + load[i] * 850 : Infinity,
    )
    const i = score.indexOf(Math.min(...score))
    if (Number.isFinite(score[i])) {
      load[i]++
      picks.set(order.id, riders[i].id)
    }
  }
  return orders.map((o) =>
    picks.has(o.id) ? { ...o, rider: picks.get(o.id)!, state: '待取餐' as const } : o,
  )
}
export function atDistance(orders: Order[], trip: Trip, meters: number) {
  const changes = new Map<number, Order['state']>()
  trip.stops.forEach((s, i) => {
    if (trip.arrival[i] <= meters) changes.set(s.order, s.pickup ? '配送中' : '已送达')
  })
  return orders.map((o) => (changes.has(o.id) ? { ...o, state: changes.get(o.id)! } : o))
}
