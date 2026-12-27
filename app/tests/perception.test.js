import test from 'node:test'
import assert from 'node:assert/strict'
import { Box3, Matrix4, PerspectiveCamera, Vector3 } from 'three'
import { Tracker, clampRect, edgePoint, placeLabels, projectBox } from '../src/world/vision/perception.js'
import { springTo } from '../src/shared/motion.js'
import { DRIVE, predictPath, stepDrive } from '../src/world/drive.js'

const W = 1440
const H = 900
const cam = new PerspectiveCamera(55, W / H, 0.1, 2000)
cam.position.set(0, 2, 10)
cam.lookAt(0, 2, 0)
cam.updateMatrixWorld()
const vp = new Matrix4().multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse)
const cube = (x, y, z, r = 0.5) => new Box3(new Vector3(x - r, y - r, z - r), new Vector3(x + r, y + r, z + r))

test('a centred cube projects to a centred rectangle that matches the camera maths', () => {
  const r = projectBox(cube(0, 2, 0), vp, W, H)
  assert.ok(Math.abs((r.x0 + r.x1) / 2 - W / 2) < 0.01 && Math.abs((r.y0 + r.y1) / 2 - H / 2) < 0.01)
  const expected = H / (2 * Math.tan((55 * Math.PI) / 360) * 9.5) // 1 m tall, nearest face 9.5 m away
  assert.ok(Math.abs(r.y1 - r.y0 - expected) < 0.01)
})

test('boxes behind the camera or off to the side are not reported', () => {
  assert.equal(projectBox(cube(0, 2, 20), vp, W, H), null)
  assert.equal(projectBox(cube(80, 2, 0), vp, W, H), null)
})

test('a box straddling the camera plane gives a finite, sane rectangle', () => {
  const r = projectBox(new Box3(new Vector3(1, 0, -5), new Vector3(3, 4, 15)), vp, W, H)
  for (const v of Object.values(r)) assert.ok(Number.isFinite(v))
  assert.ok(r.x0 > W / 2, 'it is on the right and stays on the right')
  const c = clampRect(r, W, H)
  assert.ok(c.x1 <= W && c.y1 <= H && c.x0 >= 0)
})

test('track IDs are unique, start at 001 and survive occlusion and re-entry', () => {
  const t = new Tracker()
  assert.equal(t.observe('a', false, 0), null)
  assert.equal(t.observe('a', true, 1).id, '001')
  assert.equal(t.observe('b', true, 1).id, '002')
  assert.equal(t.observe('a', false, 2).occluded, true)
  const back = t.observe('a', true, 9)
  assert.deepEqual([back.id, back.occluded, back.since], ['001', false, 9])
})

test('labels never overlap each other or the HUD, and keep their slot', () => {
  const hud = [{ x0: 0, y0: 0, x1: 280, y1: 320 }]
  const items = Array.from({ length: 14 }, (_, i) => ({ rect: { x0: 250 + (i % 5) * 60, y0: 200 + (i % 4) * 40, x1: 330 + (i % 5) * 60, y1: 280 + (i % 4) * 40 }, lw: 120, lh: 32 }))
  placeLabels(items, hud, W, H)
  const boxes = items.filter((i) => i.at).map((i) => ({ x0: i.at.x, y0: i.at.y, x1: i.at.x + 120, y1: i.at.y + 32 }))
  assert.ok(boxes.length >= 5)
  const all = [...boxes, ...hud]
  for (let i = 0; i < all.length; i++) for (let j = i + 1; j < all.length; j++) {
    const [a, b] = [all[i], all[j]]
    assert.ok(a.x1 <= b.x0 || a.x0 >= b.x1 || a.y1 <= b.y0 || a.y0 >= b.y1, `${i} hits ${j}`)
  }
  const first = items.map((i) => i.slot)
  placeLabels(items, hud, W, H)
  assert.deepEqual(items.map((i) => i.slot), first)
})

test('off-screen arrows sit on the edge and point the right way', () => {
  const inset = { x: 30, top: 70, bottom: 110 }
  const right = edgePoint({ x: 50, y: 0, z: -5 }, W, H, inset)
  assert.ok(Math.abs(right.x - (W - 30)) < 1 && Math.abs(right.angle) < 0.01)
  const behindLeft = edgePoint({ x: -10, y: 1, z: 30 }, W, H, inset)
  assert.ok(behindLeft.x < W / 2 && behindLeft.y > H / 2)
})

test('springs agree at 30, 60 and 144 FPS', () => {
  const run = (fps) => {
    const v = [0]
    const vel = [0]
    for (let i = 0; i < fps / 2; i++) springTo(v, vel, [100], 1 / fps)
    return v[0]
  }
  const at = [30, 60, 144].map(run)
  assert.ok(Math.max(...at) - Math.min(...at) < 1.5, at.join())
})

const drive = (fps, seconds, input, start = {}) => {
  const s = { speed: 0, heading: 0, grounded: true, ...start }
  let x = 0
  let z = 0
  for (let i = 0; i < fps * seconds; i++) {
    stepDrive(s, input, 1 / fps)
    x += Math.sin(s.heading) * s.speed / fps
    z += Math.cos(s.heading) * s.speed / fps
  }
  return { ...s, x, z }
}

test('driving is the same at 30, 60 and 144 FPS', () => {
  const runs = [30, 60, 144].map((f) => drive(f, 2, { fwd: 1, steer: 0.5, boost: false }))
  for (const r of runs) {
    assert.ok(Math.abs(r.speed - DRIVE.maxSpeed) < 1e-6)
    assert.ok(Math.hypot(r.x - runs[2].x, r.z - runs[2].z) < 1.2)
  }
})

test('speed limits match the original game; boost speed fades instead of snapping', () => {
  assert.equal(drive(60, 3, { fwd: 1, steer: 0, boost: true }).speed, 34)
  assert.equal(drive(60, 3, { fwd: -1, steer: 0, boost: false }).speed, -10)
  const s = stepDrive({ speed: 34, heading: 0, grounded: true }, { fwd: 1, steer: 0, boost: false }, 1 / 60)
  assert.ok(s.speed > 32 && s.speed < 34)
  assert.ok(drive(60, 2, { fwd: 1, steer: 0, boost: false }, { speed: 34 }).speed < 20.1)
})

test('letting go after a boost coasts to a stop', () => {
  assert.ok(drive(60, 3.5, { fwd: 0, steer: 0, boost: false }, { speed: 32 }).speed < 0.1)
  assert.ok(drive(60, 1, { fwd: -1, steer: 0, boost: false }, { speed: 32 }).speed < 5)
})

/** The drive code exactly as it was in main.js before it moved to drive.js. */
function original(s, { fwd, steer, boost, brake = 0 }, dt) {
  const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v))
  const max = boost ? 34 : 20
  if (fwd !== 0 && s.grounded) s.speed += fwd * 26 * (boost ? 1.5 : 1) * dt
  else if (s.grounded) s.speed *= Math.exp(-2.2 * dt)
  else s.speed *= Math.exp(-0.15 * dt)
  s.speed = clamp(s.speed, -10, Math.max(max, s.grounded ? max : Math.abs(s.speed)))
  if (brake && s.grounded) s.speed = Math.max(0, s.speed - 45 * brake * dt)
  s.heading += steer * 2.3 * clamp(s.speed / 7, -1, 1) * (s.grounded ? 1 : 0.35) * dt
}

test('handling is identical to the original, except that boost speed fades out', () => {
  let seed = 7
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647
  for (const boosting of [false, true]) {
    const a = { speed: 0, heading: 0, grounded: true }
    const b = { ...a }
    let input = { fwd: 0, steer: 0, boost: false, brake: 0 }
    for (let i = 0; i < 20000; i++) {
      if (i % 25 === 0) {
        const fwd = [1, 1, 0, -1, 0.5][Math.floor(rnd() * 5)]
        input = { fwd, steer: [-1, 0, 1][Math.floor(rnd() * 3)], boost: boosting && fwd > 0 && rnd() > 0.5, brake: rnd() > 0.9 ? rnd() : 0 }
        a.grounded = b.grounded = rnd() > 0.15
      }
      const dt = 1 / (30 + Math.floor(rnd() * 110))
      stepDrive(a, input, dt)
      original(b, input, dt)
      if (!boosting) assert.ok(Math.abs(a.speed - b.speed) < 1e-9 && Math.abs(a.heading - b.heading) < 1e-9, `step ${i}`)
      else {
        assert.ok(a.speed >= b.speed - 1e-9 && a.speed <= 34 + 1e-9, `step ${i}: ${a.speed} vs ${b.speed}`)
        Object.assign(b, a) // compare step by step, not the accumulated difference
      }
    }
  }
})

test('the predicted path lands where the car really goes', () => {
  const input = { fwd: 1, steer: 1, boost: false }
  const car = { x: 0, y: 0, z: 0, vy: 0, speed: 15, heading: 0, grounded: true }
  const path = predictPath(car, input, { horizon: 1.6, steps: 24 })
  const real = drive(120, 1.6, input, { speed: 15 })
  const end = path.at(-1)
  assert.ok(Math.hypot(end.x - real.x, end.z - real.z) < 1.2, 'within ~1 m after 1.6 s')
})

test('a jump is predicted as an arc that comes back down', () => {
  const path = predictPath({ x: 0, y: 0, z: 0, vy: DRIVE.jump, speed: 20, heading: 0, grounded: false }, { fwd: 0, steer: 0, boost: false })
  assert.ok(Math.max(...path.map((p) => p.y)) > 1.5)
  assert.equal(path.at(-1).y, 0)
})
