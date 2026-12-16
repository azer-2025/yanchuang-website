// node --experimental-strip-types --test scripts/sound-wave.test.mjs
import test from 'node:test'
import assert from 'node:assert/strict'
import {
  book,
  transition,
  status,
  lifetime,
  seats,
  unavailable,
  amount,
} from '../src/experiences/sound-wave/tickets.ts'
import { shows } from '../src/experiences/sound-wave/program.ts'
const event = shows[0],
  [first, second] = event.dates
const free = seats.filter(
  (s) => !unavailable(event, first, [], 0).has(s.id) && !unavailable(event, second, [], 0).has(s.id),
)
const order = book(event, first, free.slice(0, 2), [], 0)
const held = (o, t = 0, d = first) => unavailable(event, d, [o], t).has(free[0].id)
test('seat references and pricing', () => {
  assert.equal(new Set(seats.map((s) => s.id)).size, 256)
  assert.equal(amount(event, [seats[0], seats.at(-1)]), event.price * 2 + 500)
  for (const s of seats)
    for (const other of seats) if (s !== other) assert.ok(Math.hypot(other.x - s.x, other.y - s.y) > 14)
})
test('session holds, expiry and cancellation', () => {
  assert.ok(held(order, lifetime - 1))
  assert.ok(!held(order, 0, second))
  assert.ok(!held(order, lifetime))
  assert.equal(status(transition(order, '已出票', lifetime), lifetime), '已超时')
  assert.ok(!held(transition(order, '已取消', 1)))
})
test('payment and refund are final and release inventory once', () => {
  const paid = transition(order, '已出票', 1)
  assert.ok(held(paid, lifetime * 2))
  assert.equal(transition(paid, '已取消', 2).status, '已出票')
  const refund = transition(paid, '已退票', 3)
  assert.ok(!held(refund))
  assert.equal(transition(refund, '已出票', 4).status, '已退票')
})
test('reject duplicate, unavailable, oversized, wrong date and hidden bookings', () => {
  for (const group of [[], [free[0], free[0]], free.slice(0, 5), [free[0]]])
    assert.throws(() => book(event, first, group, [order], 1))
  assert.throws(() => book(event, 'invalid', [free[0]], [], 0))
  assert.throws(() => book({ ...event, published: false }, first, [free[0]], [], 0))
})
