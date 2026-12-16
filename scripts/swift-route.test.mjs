import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { graph, compare, defaults, position } from '../src/experiences/swift-route/routing.ts'
import { initial, stopsFor, automatic, atDistance } from '../src/experiences/swift-route/model.ts'

const g = graph(
  JSON.parse(readFileSync(new URL('../public/media/swift-route/shanghai.json', import.meta.url), 'utf8')),
)
const { orders, riders, stores } = initial(g)
const stops = stopsFor(
  orders.filter((o) => o.rider === 1),
  stores,
)
const start = riders[0].node
const results = compare(g, start, stops, defaults)

test('所有方案先取后送，里程、终点和订单状态一致', () => {
  assert.equal(results.length, 4)
  for (const { trip, snapshots } of results) {
    assert.deepEqual(new Set(trip.stops), new Set(stops))
    assert.equal(trip.stops.length, stops.length)
    for (const o of orders.filter((o) => o.rider === 1)) {
      assert.deepEqual(
        trip.stops.filter((s) => s.order === o.id).map((s) => s.pickup),
        [true, false],
      )
    }
    assert.ok(snapshots.every((v, i) => !i || v.distance <= snapshots[i - 1].distance))
    assert.equal(snapshots.at(-1).distance, trip.distance)
    assert.deepEqual(position(trip, trip.distance), trip.path.at(-1))
    assert.equal(atDistance(orders, trip, trip.distance).filter((o) => o.state === '已送达').length, 4)
  }
  assert.ok(results[0].trip.distance <= g.path(start, stops).distance)
  assert.deepEqual(compare(g, start, [], defaults), [])
})
test('单骑手优先加急，满八单后保留待分配，不给离线骑手派单', () => {
  const assigned = automatic(orders, stores, [riders[0], riders.at(-1)], g)
  assert.equal(assigned.filter((o) => o.rider === 1).length, 8)
  assert.ok(assigned.filter((o) => o.urgent).every((o) => o.rider === 1))
  assert.equal(assigned.filter((o) => o.state === '待分配').length, 1)
  assert.deepEqual(automatic(orders, stores, [riders.at(-1)], g), orders)
})
