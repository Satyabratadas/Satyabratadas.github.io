import test from 'node:test'
import assert from 'node:assert/strict'
import { FrameGovernor, Quality, ladderFor } from '../src/shared/quality.js'

const feed = (g, ms, n) => {
  const out = []
  for (let i = 0; i < n; i++) {
    const r = g.push(ms)
    if (r) out.push(r)
  }
  return out
}

const make = (dpr = 2, extra = {}) => {
  globalThis.devicePixelRatio = dpr
  const changes = []
  const q = new Quality({ levels: { high: {}, medium: {}, low: {} }, onChange: (x) => changes.push(`${x.level}@${x.pixelRatio}`), ...extra })
  return { q, changes }
}

test('governor steps down only after sustained slow frames', () => {
  const g = new FrameGovernor()
  assert.deepEqual(feed(g, 30, 80), [])
  assert.deepEqual(feed(g, 30, 80), [-1])
})

test('governor ignores single hitches and tab switches', () => {
  const g = new FrameGovernor()
  for (let i = 0; i < 400; i++) assert.notEqual(g.push(i % 20 === 0 ? 120 : 16.7), -1)
  assert.equal(g.push(5000), 0)
})

test('governor steps up after a long fast stretch', () => {
  assert.deepEqual(feed(new FrameGovernor(), 16.6, 80 * 7), [1])
})

test('ladder has no duplicate rungs on a 1x display', () => {
  const l = ladderFor(1)
  assert.equal(new Set(l.map((r) => `${r.level}@${r.ratio}`)).size, l.length)
  assert.ok(l.every((r) => r.ratio <= 1))
})

test('auto drops quality on a slow device and never climbs back to a rung that failed', () => {
  const { q } = make()
  // cost scales with pixels: slow at full resolution, fine lower down
  const cost = () => 9 * q.pixelRatio ** 2
  const seen = []
  for (let i = 0; i < 80 * 60; i++) {
    q.frame(cost())
    seen.push(q.index)
  }
  const settledAt = seen.at(-1)
  assert.ok(cost() < 21)
  assert.ok(seen.slice(-80 * 20).every((x) => x === settledAt), 'no oscillation')
})

test('a 30 Hz frame cap does not destroy the picture', () => {
  const { q } = make()
  for (let i = 0; i < 80 * 30; i++) q.frame(33.3)
  assert.equal(q.level, 'high')
  assert.equal(q.pixelRatio, 2)
})

test('manual presets hold still', () => {
  const { q, changes } = make()
  q.set('low')
  assert.deepEqual(changes, ['low@1'])
  for (let i = 0; i < 80 * 10; i++) q.frame(60)
  assert.equal(q.level, 'low')
  q.set('nonsense')
  assert.equal(q.choice, 'low')
})

test('low-power devices start in the middle', () => {
  assert.equal(make(3, { lowPower: true }).q.level, 'medium')
})

test('a hopeless device drops straight to the bottom, one tab switch does not', () => {
  const { q } = make()
  q.frame(4000)
  assert.equal(q.level, 'high')
  for (let i = 0; i < 4; i++) q.frame(900)
  assert.equal(q.index, q.ladder.length - 1)
})

test('5 FPS is acted on within a few seconds, not half a minute', () => {
  const { q } = make()
  let t = 0
  while (q.index === 0 && t < 60000) {
    q.frame(200)
    t += 200
  }
  assert.ok(t < 5000, `${t} ms`)
})

test('software rendering starts on the lowest rung', () => {
  const { q } = make(2, { software: true })
  assert.equal(q.index, q.ladder.length - 1)
})
