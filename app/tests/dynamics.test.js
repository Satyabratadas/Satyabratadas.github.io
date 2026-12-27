import test from 'node:test'
import assert from 'node:assert/strict'
import { Color, Scene } from 'three'
import { Rate, damp, wobble } from '../src/shared/motion.js'
import { stepDrive } from '../src/world/drive.js'
import { Dynamics, FOV } from '../src/world/dynamics.js'
import { VehicleEffects } from '../src/world/effects.js'
import { Particles } from '../src/world/particles.js'

/** Drive for a while and return the final feel state. */
function run(fps, seconds, input, start = {}, opts) {
  const s = { speed: 0, heading: 0, grounded: true, ...start }
  const d = new Dynamics(opts)
  d.reset(s.speed)
  const seen = { skid: 0, fov: 0 }
  for (let i = 0; i < Math.round(fps * seconds); i++) {
    stepDrive(s, input, 1 / fps)
    d.update(1 / fps, { ...input, brake: 0, ...s })
    seen.skid = Math.max(seen.skid, d.skid)
    seen.fov = Math.max(seen.fov, d.fov[0])
  }
  return { d, s, seen }
}
const close = (a, b, tol, what) => assert.ok(Math.abs(a - b) <= tol, `${what}: ${a} vs ${b}`)

test('slip, boost, FOV and revs agree at 30, 60 and 144 FPS', () => {
  for (const input of [{ fwd: 1, steer: 1, boost: false }, { fwd: 1, steer: 0, boost: true }]) {
    const [a, b, c] = [30, 60, 144].map((f) => run(f, 1.2, input).d)
    for (const o of [a, b]) {
      close(o.slip, c.slip, 0.06, 'slip')
      close(o.boost, c.boost, 0.04, 'boost')
      close(o.fov[0], c.fov[0], 0.6, 'fov')
      close(o.revs, c.revs, 0.08, 'revs')
      close(o.slide[0], c.slide[0], 0.02, 'slide')
    }
  }
})

test('hard cornering at speed slides; straight, slow or airborne does not', () => {
  assert.ok(run(60, 1.5, { fwd: 1, steer: 1, boost: false }, { speed: 20 }).d.slip > 0.6)
  assert.equal(run(60, 2, { fwd: 1, steer: 0, boost: false }).d.skid, 0)
  assert.equal(run(60, 0.12, { fwd: 1, steer: 1, boost: false }, { speed: 20 }).d.skid, 0, 'a quick tap leaves no marks')
  assert.equal(run(60, 1, { fwd: 1, steer: 1, boost: false }, { speed: 20, grounded: false }).d.skid, 0)
})

test('braking and boost launches leave rubber, a normal start does not', () => {
  assert.ok(run(60, 0.2, { fwd: -1, steer: 0, boost: false }, { speed: 18 }).seen.skid > 0.5)
  assert.ok(run(60, 0.5, { fwd: 1, steer: 0, boost: true }).seen.skid > 0.3)
  assert.equal(run(60, 0.5, { fwd: 1, steer: 0, boost: false }).seen.skid, 0)
})

test('FOV widens with speed and boost, stays within comfort limits, and is fixed for reduced motion', () => {
  const boosted = run(60, 3, { fwd: 1, steer: 0, boost: true })
  assert.ok(boosted.seen.fov > 65 && boosted.seen.fov < 71, String(boosted.seen.fov))
  assert.equal(run(60, 3, { fwd: 1, steer: 0, boost: true }, {}, { calm: true }).seen.fov, FOV.base)
})

test('gears do not flutter at a shift point', () => {
  const d = new Dynamics()
  d.reset(14)
  let shifts = 0
  let gear = null
  for (let i = 0; i < 300; i++) {
    d.update(1 / 60, { speed: 14 + Math.sin(i) * 0.4, steer: 0, fwd: 1, boost: false, brake: 0, grounded: true })
    if (i > 5 && gear !== null && gear !== d.gear) shifts++
    gear = d.gear
  }
  assert.ok(shifts <= 1, `${shifts} shifts`)
})

test('per-second rates give the same count at any frame rate', () => {
  const count = (fps) => {
    const r = new Rate()
    let n = 0
    for (let i = 0; i < fps * 4; i++) n += r.take(30, 1 / fps)
    return n
  }
  for (const f of [30, 60, 144]) close(count(f), 120, 1, `${f} FPS`)
  close(damp(damp(0, 1, 5, 0.01), 1, 5, 0.01), damp(0, 1, 5, 0.02), 1e-12, 'damp composes')
  for (let t = 0; t < 20; t += 0.013) assert.ok(Math.abs(wobble(t, 1)) <= 1)
})

test('particles are capped and return to zero; sparks never fall through the floor', () => {
  const scene = new Scene()
  const p = new Particles(scene, 100)
  const c = new Color(1, 1, 1)
  for (let i = 0; i < 1000; i++) p.emit(0, 0.5, 0, 1, 2, 0, c, { life: 0.5, grav: 20, stretch: 0.03, floor: 0.06 })
  for (let i = 0; i < 20; i++) {
    p.update(1 / 60)
    assert.ok(p.alive <= 100)
    for (const q of p.pool) assert.ok(q.life <= 0 || q.p.y >= 0.06)
  }
  for (let i = 0; i < 60; i++) p.update(1 / 60)
  assert.equal(p.mesh.count, 0)
})

test('20,000 frames of hard driving allocate no new scene objects or buffers', () => {
  const scene = new Scene()
  const fx = new VehicleEffects(scene, new Particles(scene))
  const before = scene.children.length
  const arrays = [fx.trails.pos.array, fx.skids.pos.array]
  const eye = { x: 0, y: 5, z: 0 }
  const d = new Dynamics()
  for (let i = 0; i < 20000; i++) {
    const t = i / 60
    const x = Math.sin(t) * 20
    const z = Math.cos(t) * 20
    const contacts = [-1, 1, -1, 1].map((k, n) => ({ x: x + k, y: 0, z: z + (n < 2 ? 1 : -1), touching: true }))
    d.update(1 / 60, { speed: 20, steer: 1, fwd: 1, boost: true, brake: 0, grounded: true })
    fx.lines.mesh.position.copy = () => {}
    fx.update(1 / 60, t, eye, contacts, { speed: 20, heading: t, yaw: t, boost: true, grounded: true }, d)
    if (i % 90 === 0) fx.land({ x, y: 0, z }, 0.8)
    fx.particles.update(1 / 60)
    fx.trails.pos.clearUpdateRanges()
  }
  assert.equal(scene.children.length, before)
  assert.deepEqual([fx.trails.pos.array, fx.skids.pos.array], arrays)
  assert.ok(fx.trails.cursor < fx.trails.quads && fx.skids.cursor < fx.skids.quads)
})
