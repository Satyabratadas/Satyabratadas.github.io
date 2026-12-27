import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Flight } from '../src/shared/flight.js'
import { arrivedFrom, passTo } from '../src/shared/portal.js'
import { journey } from '../src/quest/passage/journey.js'
import { LAYERS, initials, network } from '../src/world/finale/shape.js'
import { EDUCATION, EXPERIENCE } from '../src/world/data.js'

const point = (x = 0, y = 0, z = 0) => ({ x, y, z, set(...v) { [this.x, this.y, this.z] = v } })

test('a flight passes through every view, starts and ends at rest and never jumps', () => {
  const keys = [[0, point(0, 0, 0), point()], [2, point(10, 5, 0), point(0, 1, 0)], [2.8, point(12, 9, 4), point(0, 2, 0)], [7, point(-30, 2, 8), point(0, 0, 5)]]
  const f = new Flight(keys)
  const [eye, look] = [point(), point()]
  for (const [t, e, l] of keys) {
    f.at(t, eye, look)
    for (const a of ['x', 'y', 'z']) {
      assert.ok(Math.abs(eye[a] - e[a]) < 1e-9)
      assert.ok(Math.abs(look[a] - l[a]) < 1e-9)
    }
  }
  const at = (t) => (f.at(t, eye, look), [eye.x, eye.y, eye.z])
  const speed = (t) => Math.hypot(...at(t + 5e-4).map((v, i) => v - at(t - 5e-4)[i])) / 1e-3
  assert.ok(speed(0.001) < 0.1 && speed(6.999) < 0.1)
  for (const t of [2, 2.8]) assert.ok(Math.abs(speed(t - 0.002) - speed(t + 0.002)) < 0.2, `speed changes smoothly at ${t}`)
  assert.deepEqual(at(-1), [0, 0, 0])
  assert.deepEqual(at(99), [-30, 2, 8])
})

test('the journey runs from the first degree to today, using only what the portfolio says', () => {
  const steps = journey(EDUCATION, EXPERIENCE)
  assert.equal(steps.length, 6)
  assert.equal(steps[0].theme, 'Computer science')
  assert.deepEqual(steps.map((s) => +s.year), steps.map((s) => +s.year).sort((a, b) => a - b))
  const known = [...EDUCATION.map((e) => e.degree), ...EXPERIENCE.map((e) => e.company)]
  for (const s of steps) assert.ok(known.includes(s.where), s.where)
})

test('a step whose source has gone is left out instead of breaking the ending', () => {
  assert.equal(journey(EDUCATION, []).length, 2)
})

test('twelve shards make a fully connected network', () => {
  const { nodes, edges } = network()
  assert.equal(nodes.length, 12)
  assert.equal(edges.length, LAYERS.slice(1).reduce((n, count, i) => n + count * LAYERS[i], 0))
  for (const [a, b] of edges) assert.ok(nodes[a][0] < nodes[b][0])
})

test('every node and connection finds its place in the initials, without gaps', () => {
  const net = network()
  const to = initials(net)
  assert.equal(to.nodes.length, 12)
  assert.equal(to.edges.length, net.edges.length)
  assert.ok([...to.nodes.flat(), ...to.edges.flat(2)].every(Number.isFinite))
  // each letter is one unbroken line: every piece starts where another one ends, except at the S's tips
  const key = ([x, y]) => `${x.toFixed(6)},${y.toFixed(6)}`
  const ends = new Set(to.edges.map((e) => key(e[1])))
  assert.equal(to.edges.filter((e) => !ends.has(key(e[0]))).length, 1)
  const [s, d] = [to.nodes.filter((n) => n[0] < 0), to.nodes.filter((n) => n[0] > 0)]
  assert.ok(s.length === 6 && d.length === 6)
  assert.equal(new Set(to.nodes.map(key)).size, 12)
})

test('the next page learns once how the visitor arrived', () => {
  const kept = new Map()
  let went = ''
  globalThis.sessionStorage = { getItem: (k) => kept.get(k) ?? null, setItem: (k, v) => kept.set(k, v), removeItem: (k) => kept.delete(k) }
  globalThis.window = { location: { assign: (p) => (went = p) } }
  passTo('/world/', 'quest')
  assert.equal(went, '/world/')
  assert.equal(arrivedFrom(), 'quest')
  assert.equal(arrivedFrom(), null)
  kept.set('sd_arrival', '<script>')
  assert.equal(arrivedFrom(), null)
  globalThis.sessionStorage = { getItem() { throw new Error('blocked') }, setItem() { throw new Error('blocked') } }
  passTo('/quest/', 'world')
  assert.equal(went, '/quest/')
  assert.equal(arrivedFrom(), null)
  delete globalThis.window
  delete globalThis.sessionStorage
})
