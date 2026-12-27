import test from 'node:test'
import assert from 'node:assert/strict'
import * as THREE from 'three'
import { Brain, INTRODUCTIONS } from '../src/world/companion/brain.js'
import { Pilot, RADIUS } from '../src/world/companion/pilot.js'
import { planRoute } from '../src/world/companion/route.js'
import { Space } from '../src/world/companion/space.js'
import { HACKATHONS, PROJECTS, ZONES } from '../src/world/data.js'

const zones = ZONES.map((z) => {
  const a = (z.angle * Math.PI) / 180
  return { id: z.id, title: z.title, label: z.label, x: Math.sin(a) * 34, z: -Math.cos(a) * 34 }
})
const world = (o = {}) => ({
  x: 0, z: 14, heading: Math.PI, speed: 5, near: null, reading: false, hold: false, visited: new Set(),
  shards: Array.from({ length: 12 }, (_, i) => ({ x: Math.sin(i) * 25, z: Math.cos(i) * 25, taken: false })), ...o,
})
const run = (brain, w, seconds, each = () => {}) => {
  for (let t = 0; t < seconds; t += 0.05) {
    brain.update(0.05, w)
    each()
  }
}

/* ---------------------------------------------------------------- what it says */

test('every project it introduces exists and has a hologram', () => {
  for (const [zone, list] of Object.entries(INTRODUCTIONS)) {
    const known = (zone === 'projects' ? PROJECTS : HACKATHONS).map((p) => p.holo)
    for (const [id] of list) assert.ok(known.includes(id), `${zone}: ${id}`)
  }
})

test('one line at a time, with silence in between', () => {
  const brain = new Brain({ zones })
  const w = world()
  brain.start(w)
  const hello = brain.line
  brain.say('a', 'Something less important.', { wait: 60 })
  assert.equal(brain.line, hello, 'a line is not cut off by a less important one')
  let gap = 0
  run(brain, w, 40, () => { if (!brain.line) gap += 0.05 })
  assert.ok(brain.said.has('a'), 'the waiting line gets its turn')
  assert.ok(gap > 4.5, `silence of ${gap.toFixed(1)} s`)
})

test('a waiting line that comes too late is dropped', () => {
  const brain = new Brain({ zones })
  const w = world()
  brain.start(w)
  brain.say('late', 'Too late.', { wait: 1 })
  run(brain, w, 40)
  assert.ok(!brain.said.has('late'))
})

test('it is silent and forgets nothing while the visitor reads', () => {
  const brain = new Brain({ zones })
  const w = world()
  brain.start(w)
  const { line } = brain
  run(brain, { ...w, reading: true }, 60)
  assert.equal(brain.line, line)
  assert.equal(brain.t, 0)
})

test('a line stays while the pointer rests on it', () => {
  const brain = new Brain({ zones })
  const w = world({ hold: true })
  brain.start(w)
  run(brain, w, 60)
  assert.equal(brain.line?.key, 'hello')
})

test('it does not chatter: a whole visit stays well under a line every ten seconds', () => {
  const brain = new Brain({ zones })
  const w = world()
  brain.start(w)
  let lines = 1
  let shown = brain.line
  let t = 0
  run(brain, w, 300, () => {
    t += 0.05
    if (brain.line && brain.line !== shown) lines++
    shown = brain.line ?? shown
    // someone driving fast through everything
    if (Math.abs(t % 14) < 0.05) { const s = w.shards.find((q) => !q.taken); if (s) { s.taken = true; brain.shard(w) } }
    if (Math.abs(t % 31) < 0.05) { const z = zones.find((q) => !w.visited.has(q.id)); if (z) { w.visited.add(z.id); brain.visited(w) } }
    if (Math.abs(t % 9) < 0.05) brain.landed(1 + t / 200)
    w.near = t % 31 < 4 ? 'projects' : null
  })
  assert.ok(lines < 30, `${lines} lines in 5 minutes`)
})

test('each project is introduced once, then the next one', () => {
  const brain = new Brain({ zones })
  const ids = []
  for (let i = 0; i < 6; i++) {
    run(brain, world({ near: 'projects' }), 25, () => { const a = brain.line?.action; if (a && !ids.includes(a.id)) ids.push(a.id) })
    run(brain, world(), 12)
  }
  assert.deepEqual(ids, INTRODUCTIONS.projects.map(([id]) => id))
})

test('an introduction waits its turn while the visitor stays', () => {
  const brain = new Brain({ zones })
  const w = world({ near: 'projects' })
  brain.start(w)
  brain.say('news', 'Something that takes a while to say, right after the greeting.', { priority: 2, wait: 30 })
  run(brain, w, 40)
  assert.ok(brain.said.has('intro-albie'))
  assert.ok(!brain.said.has('intro-pharmaguard'), 'only one project per visit')
})

test('a click always gets an answer that fits', () => {
  const brain = new Brain({ zones })
  const w = world()
  run(brain, w, 1)
  brain.tap(w)
  assert.equal(brain.line.action.type, 'go')
  const all = world({ visited: new Set(zones.map((z) => z.id)) })
  run(brain, all, 1)
  brain.tap(all)
  assert.match(brain.line.text, /shard/)
  for (const s of all.shards) s.taken = true
  run(brain, all, 1)
  brain.tap(all)
  assert.equal(brain.line.action.id, 'contact')
})

test('the first long jump is praised, a shorter one is not', () => {
  const brain = new Brain({ zones })
  run(brain, world(), 1)
  brain.landed(0.5)
  assert.equal(brain.line, null)
  brain.landed(1.6)
  assert.match(brain.line.text, /1\.6 seconds/)
  run(brain, world(), 30)
  brain.landed(1.4)
  assert.equal(brain.line, null)
})

/* ---------------------------------------------------------------- where it points */

test('it points to unseen sections first, then to shards, then nowhere', () => {
  const brain = new Brain({ zones })
  const w = world()
  const order = []
  for (let i = 0; i < 6; i++) {
    run(brain, w, 1)
    order.push(brain.goal.key)
    w.visited.add(brain.goal.key)
    Object.assign(w, { x: brain.goal.x, z: brain.goal.z })
  }
  assert.equal(new Set(order).size, 6)
  run(brain, w, 1)
  assert.equal(brain.goal.kind, 'shard')
  for (const s of w.shards) s.taken = true
  run(brain, w, 1)
  assert.equal(brain.goal, null)
})

test('the goal does not flicker while turning on the spot', () => {
  const brain = new Brain({ zones })
  const w = world({ z: 0, heading: 0 })
  let changes = 0
  let last = null
  run(brain, w, 30, () => {
    w.heading = Math.sin(brain.t * 2) * 0.6
    if (brain.goal !== last && brain.goal?.key !== last?.key) changes++
    last = brain.goal
  })
  assert.ok(changes <= 2, `${changes} changes`)
})

/* ---------------------------------------------------------------- how it flies */

const wall = (space, x, y0, y1, z0, z1) => {
  for (let y = y0; y < y1; y += 0.25) for (let z = z0; z < z1; z += 0.25) for (const dx of [0, 0.5]) space.fill(x + dx, y, z)
}

test('a ball next to a wall is pushed straight away from it', () => {
  const space = new Space()
  wall(space, 3, 0.5, 6, -5, 5)
  const out = new THREE.Vector3()
  assert.equal(space.touch(new THREE.Vector3(0, 3, 0), 0.8, out), 0)
  assert.ok(space.touch(new THREE.Vector3(2.5, 3, 0), 0.8, out) > 0.1)
  assert.ok(out.x < -0.9)
  assert.ok(!space.clear(new THREE.Vector3(0, 3, 0), new THREE.Vector3(6, 3, 0), 0.3))
  assert.ok(space.clear(new THREE.Vector3(0, 8, 0), new THREE.Vector3(6, 8, 0), 0.3))
})

test('large triangles are filled without holes', () => {
  const space = new Space()
  space.triangle(new THREE.Vector3(-8, 1, 0), new THREE.Vector3(8, 1, 0), new THREE.Vector3(0, 11, 0))
  for (let x = -3; x <= 3; x += 0.5) for (let y = 1.5; y < 6; y += 0.5) assert.ok(space.solid(x, y, 0), `${x}, ${y}`)
})

test('at full speed it keeps up and never enters a wall', () => {
  const space = new Space()
  wall(space, 20, 0.5, 7, -6, 6)
  const pilot = new Pilot({ space })
  pilot.place(new THREE.Vector3(0, 3, 0))
  const target = new THREE.Vector3(0, 3, 0)
  const carry = new THREE.Vector3(30, 0, 0)
  const out = new THREE.Vector3()
  let worst = 0
  const behind = () => pilot.pos.distanceTo(target)
  for (const dt of [1 / 60, 1 / 30, 1 / 20]) {
    target.set(0, 3, 0)
    pilot.place(target)
    pilot.vel.copy(carry) // already under way
    let before = 0
    let kept = true
    for (let t = 0; t < 3.4; t += dt) {
      target.x += 30 * dt
      kept &&= pilot.step(dt, target, carry, null)
      worst = Math.max(worst, space.touch(pilot.pos, RADIUS, out))
      if (t < 0.5) before = Math.max(before, behind())
    }
    assert.ok(before < 1.5, `${before.toFixed(1)} m behind on open ground`)
    assert.ok(!kept || behind() < 4, `${behind().toFixed(1)} m behind after the wall, ${pilot.pos.toArray().map((v) => v.toFixed(1))}`)
    console.log(`# ${Math.round(1 / dt)} FPS: ${kept ? 'flew over' : 'called back'}`)
  }
  assert.ok(worst < 0.06, `${worst.toFixed(2)} m inside`)
})

test('flight is the same at 30 and at 120 frames a second', () => {
  const end = [30, 120].map((fps) => {
    const pilot = new Pilot({ space: null })
    pilot.place(new THREE.Vector3(0, 3, 0))
    for (let i = 0; i < fps * 1.5; i++) pilot.step(1 / fps, new THREE.Vector3(6, 4, 2), new THREE.Vector3(), null)
    return pilot.pos.clone()
  })
  assert.ok(end[0].distanceTo(end[1]) < 0.2)
})

test('it keeps out of the camera and above the ground', () => {
  const pilot = new Pilot({ space: null })
  pilot.place(new THREE.Vector3(0, 3, 0))
  const eye = new THREE.Vector3(0.5, 3, 0)
  for (let i = 0; i < 240; i++) pilot.step(1 / 60, new THREE.Vector3(0, -2, 0), new THREE.Vector3(), eye)
  assert.ok(pilot.pos.y >= 1.34)
  assert.ok(pilot.pos.distanceTo(eye) > 1.5)
})

/* ---------------------------------------------------------------- the way there */

test('the route leads round obstacles and arrives', () => {
  const rocks = [{ x: 0, z: 10, r: 3 }, { x: 2, z: 18, r: 2 }, { x: -3, z: 24, r: 2.5 }]
  const route = planRoute({ x: 0, z: 0 }, { x: 0, z: 34 }, rocks)
  assert.deepEqual(route.at(-1), { x: 0, z: 34 })
  assert.ok(route.length < 80, `${route.length} points`)
  for (const p of route) for (const c of rocks) assert.ok(Math.hypot(p.x - c.x, p.z - c.z) > c.r + 1.4)
})

test('a free way is straight, and starting beside a rock still works', () => {
  for (const p of planRoute({ x: -5, z: 3 }, { x: 25, z: 3 }, [])) assert.ok(Math.abs(p.z - 3) < 1e-9)
  const route = planRoute({ x: 0, z: 0 }, { x: 0, z: 20 }, [{ x: 0.5, z: 2.2, r: 1.5 }])
  assert.ok(route.length < 45, `${route.length} points`)
  for (const p of route) assert.ok(Math.hypot(p.x - 0.5, p.z - 2.2) > 1.6, 'round the rock, not through it')
})
