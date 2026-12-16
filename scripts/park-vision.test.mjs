import test from 'node:test'
import assert from 'node:assert/strict'
import { bays, best, path, code, seed } from '../src/experiences/park-vision/lot.ts'
test('入口和充电要求决定可选车位，满位时不分配', () => {
  assert.equal(best(seed[0], false, false), 6)
  assert.equal(best(seed[0], true, false), 5)
  assert.equal(best([5], true, true), 11)
  assert.equal(best([5, 11], false, true), -1)
  assert.equal(best(bays, true, false), -1)
})
test('两侧入口的转向和各区编号', () => {
  assert.equal(path(0, false).turn, '左转')
  assert.equal(path(0, true).turn, '右转')
  assert.equal(path(10, true).turn, '左转')
  assert.equal(path(0, false).meters, path(5, true).meters)
  assert.equal(new Set(seed.flatMap((_, i) => bays.map((j) => code(i, j)))).size, 36)
})
