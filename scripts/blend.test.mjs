import test from 'node:test'
import assert from 'node:assert/strict'
import { read, shortage, needs } from '../src/experiences/drink/process.ts'
const p = { size: 500, mix: [30, 10, 60], count: 2 }
test('中途暂停时计量、混合罐与已灌装的体积平衡', () => {
  for (let t = 0; t <= 20; t += 0.125) {
    const r = read(p, t)
    assert.ok(Math.abs(r.used.reduce((a, b) => a + b) - r.done * p.size - r.mixer - r.bottle) < 0.02)
  }
  assert.deepEqual(read(p, 2).used, [75, 25, 150])
  assert.equal(read(p, 6).bottle, 250)
  assert.equal(read(p, 7).done, 0)
  assert.equal(read(p, 8).done, 0)
  assert.equal(read(p, 10).done, 1)
  assert.deepEqual(read(p, 20).used, needs(p))
})
test('库存按整批判断，允许刚好够用', () => {
  assert.deepEqual(shortage(p, [300, 100, 599]), [0, 0, 1])
  assert.deepEqual(shortage(p, needs(p)), [0, 0, 0])
})

test('先完成灌装，再移瓶压盖，离开输送线后计入成品', () => {
  assert.equal(read(p, 5.2).fill, 0)
  assert.equal(read(p, 6.9).fill, 1)
  assert.equal(read(p, 7.5).transfer, 0.5)
  assert.equal(read(p, 8.5).stage, 4)
  assert.equal(read(p, 9.5).outfeed, 0.5)
  assert.equal(read(p, 9.99).done, 0)
  assert.equal(read(p, 10).done, 1)
  assert.equal(read(p, 20).end, true)
})
