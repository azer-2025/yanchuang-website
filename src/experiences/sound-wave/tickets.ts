export type EventInfo = {
  id: string
  title: string
  artist: string
  english: string
  city: string
  venue: string
  genre: string
  dates: string[]
  photo: string
  description: string
  bio: string
  duration: number
  price: number
  published: boolean
}
export type Seat = {
  zone: number
  row: number
  number: number
  x: number
  y: number
  angle: number
  id: string
}
export const zones = ['内场 A', '内场 B', '看台 C', '看台 D']
export const colors = ['#ff4267', '#ffac50', '#36d7c0', '#9f93ff']
export const rates = [500, 300, 150, 0]
export const seats: Seat[] = []
// Two floor blocks and two curved balcony tiers with radial aisles.
for (let zone = 0; zone < 4; zone++) {
  const floor = zone < 2
  for (let row = 1; row <= (floor ? 5 : 3); row++) {
    const n = floor ? 10 : zone === 2 ? 24 : 28
    for (let i = 0; i < n; i++) {
      const radius = (zone === 2 ? 266 : 341) + 22 * (row - 1)
      const a = ((i - (n - 1) / 2 + (Math.floor(i / (n / 4)) - 1.5) * 0.95) / (n + 2)) * 2.21
      seats.push({
        zone,
        row,
        number: i + 1,
        id: zone + '-' + row + '-' + i,
        x: floor ? 400 + (zone ? 18 : -180) + 18 * i : 400 + radius * Math.sin(a),
        y: floor ? 125 + 17 * (row - 1) : 34 + radius * Math.cos(a),
        angle: floor ? 0 : (-a * 180) / Math.PI,
      })
    }
  }
}
export type Status = '待付款' | '已出票' | '已取消' | '已超时' | '已退票'
export type Order = {
  id: string
  event: EventInfo
  date: string
  seats: Seat[]
  created: number
  status: Status
}
export const lifetime = 5 * 60 * 1000
export function status(o: Order, now: number): Status {
  return o.status === '待付款' && now >= o.created + lifetime ? '已超时' : o.status
}
export function amount(event: EventInfo, list: Seat[]) {
  return list.reduce((n, s) => n + event.price + rates[s.zone], 0)
}
export function seatLabel(s: Seat) {
  return zones[s.zone] + ' 区 ' + s.row + ' 排 ' + s.number + ' 座'
}
export function unavailable(event: EventInfo, date: string, orders: Order[], now: number) {
  const seed = Array.from(event.id + date).reduce((v, c) => (v * 31 + c.charCodeAt(0)) % 65521, 7)
  const busy = new Set(seats.filter((s, i) => (seed * (i + 13) + i * i * 7) % 97 < 19).map((s) => s.id))
  for (const o of orders)
    if (o.event.id === event.id && o.date === date && ['待付款', '已出票'].includes(status(o, now)))
      for (const s of o.seats) busy.add(s.id)
  return busy
}
export function book(event: EventInfo, date: string, list: Seat[], orders: Order[], now: number): Order {
  const busy = unavailable(event, date, orders, now)
  if (
    !event.published ||
    !event.dates.includes(date) ||
    !list.length ||
    list.length > 4 ||
    new Set(list.map((s) => s.id)).size !== list.length ||
    list.some((s) => busy.has(s.id) || !seats.includes(s))
  )
    throw Error('所选座位或场次已不可用，请重新选择。')
  return {
    id: 'SW' + crypto.randomUUID().slice(0, 8).toUpperCase(),
    event,
    date,
    seats: list,
    created: now,
    status: '待付款',
  }
}
export function transition(o: Order, next: Status, now: number): Order {
  const current = status(o, now)
  if (
    (current === '待付款' && (next === '已出票' || next === '已取消')) ||
    (current === '已出票' && next === '已退票')
  )
    return { ...o, status: next }
  return o
}
export function when(date: string) {
  const d = new Date(date)
  return (
    date.slice(0, 10).replaceAll('-', '.') + ' 周' + '日一二三四五六'[d.getDay()] + ' ' + date.slice(11, 16)
  )
}
