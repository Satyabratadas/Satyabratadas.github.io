import test from 'node:test'
import assert from 'node:assert/strict'
import { EXPERIENCE, PROJECTS, SKILLS } from '../src/world/data.js'
import { BEAM, CITIES, MIRROR_STEPS, Matching, SIGNALS, chapters, routeView, shuffled, toolsToPlace, traceBeam } from '../src/quest/discoveries/rules.js'

test('the route between the two cities is the great circle', () => {
  const view = routeView(CITIES.kolkata, CITIES.gainesville)
  const r = Math.PI / 180
  const { kolkata: a, gainesville: b } = CITIES
  const h = Math.sin(((b.lat - a.lat) * r) / 2) ** 2 + Math.cos(a.lat * r) * Math.cos(b.lat * r) * Math.sin(((b.lon - a.lon) * r) / 2) ** 2
  assert.ok(Math.abs(view.km - 2 * 6371 * Math.asin(Math.sqrt(h))) < 1)
  const [p, q] = [view.project(a), view.project(b)]
  // one city at each end of a straight line through the middle
  assert.ok(Math.abs(p[0] + view.reach) < 1e-9 && Math.abs(q[0] - view.reach) < 1e-9)
  assert.ok(Math.abs(p[1]) < 1e-9 && Math.abs(q[1]) < 1e-9)
  assert.equal(view.project({ lat: -80, lon: 0 }), null)
})

test('career chapters follow the data, one per employer', () => {
  const list = chapters(EXPERIENCE)
  assert.equal(new Set(list.map((c) => c.company)).size, list.length)
  const years = list.map((c) => +c.year)
  assert.deepEqual(years, [...years].sort((a, b) => a - b))
  const arc = list.find((c) => c.company.startsWith('ARC'))
  assert.equal(`${arc.start} – ${arc.end}`, 'Jan 2022 – Sep 2024')
})

test('the stones never start in order', () => {
  for (let n = 3; n < 10; n++) {
    const s = shuffled(n)
    assert.deepEqual([...s].sort((a, b) => a - b), Array.from({ length: n }, (_, i) => i))
    assert.ok(s.every((v, i) => v !== i), `${n}: ${s}`)
  }
})

test('every signal names a real project', () => {
  for (const [, project] of SIGNALS) assert.ok(PROJECTS.some((p) => p.name === project), project)
})

test('one tool for every field, each from that field', () => {
  const pairs = toolsToPlace(SKILLS)
  assert.deepEqual(pairs.map(([, f]) => f).sort(), SKILLS.map((_, i) => i))
  for (const [tool, field] of pairs) {
    assert.ok(SKILLS[field].items.includes(tool))
    // no tool that would also fit somewhere else
    assert.equal(SKILLS.filter((s) => s.items.includes(tool)).length, 1)
  }
  assert.equal(toolsToPlace(SKILLS, ['Nothing']).length, SKILLS.length)
})

test('matching moves on only for the right partner', () => {
  const m = new Matching([['a', 1], ['b', 2]])
  assert.equal(m.offer(2), false)
  assert.equal(m.item, 'a')
  assert.equal(m.offer(1), true)
  assert.equal(m.offer(2), true)
  assert.equal(m.done, true)
  assert.equal(m.offer(2), false)
})

test('the beam reaches the tower only when every mirror is right', () => {
  const at = (steps) => traceBeam({ ...BEAM, mirrors: BEAM.mirrors.map((m, i) => ({ ...m, step: steps[i] })) }).hit
  const right = BEAM.mirrors.map((m) => m.solved)
  assert.equal(at(right), true)
  assert.equal(at(BEAM.mirrors.map((m) => m.step)), false)
  let solutions = 0
  for (let a = 0; a < MIRROR_STEPS; a++) for (let b = 0; b < MIRROR_STEPS; b++) for (let c = 0; c < MIRROR_STEPS; c++) solutions += at([a, b, c])
  assert.equal(solutions, 1)
})

test('a beam always ends somewhere, whatever the mirrors do', () => {
  for (let i = 0; i < 512; i++) {
    const { points } = traceBeam({ ...BEAM, mirrors: BEAM.mirrors.map((m, k) => ({ ...m, step: (i >> (k * 3)) & 7 })) })
    assert.ok(points.length >= 2 && points.length <= 9)
    for (const [x, z] of points) assert.ok(Math.abs(x) <= 2.2001 && Math.abs(z) <= 1.3501)
  }
})
