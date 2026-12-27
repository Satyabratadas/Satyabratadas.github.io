import assert from 'node:assert/strict'
import test from 'node:test'
import { GAITS, gaitFor, strike } from '../src/quest/gait.js'
import { Doves } from '../src/quest/nature/flock.js'
import { GUST_GLSL, WIND, cloudMap, gustAt } from '../src/quest/nature/weather.js'
import { rng } from '../src/shared/rng.js'

test('the wind is always between still and full strength, and changes smoothly', () => {
  for (let t = 0; t < 120; t += 0.37) {
    const x = Math.sin(t) * 90
    const z = Math.cos(t * 1.7) * 90
    const g = gustAt(x, z, t)
    assert.ok(g >= 0 && g <= 1)
    assert.ok(Math.abs(gustAt(x, z, t + 1 / 60) - g) < 0.03, 'no jumps between frames')
    assert.ok(Math.abs(gustAt(x + 0.1, z, t) - g) < 0.03, 'no jumps between neighbours')
  }
})

test('gusts travel with the wind', () => {
  // follow the strongest point near the plaza for a moment: it must move downwind
  const peak = (t) => {
    let best = [-1, 0]
    for (let d = -30; d < 30; d += 0.25) best = gustAt(WIND.x * d, WIND.z * d, t) > best[0] ? [gustAt(WIND.x * d, WIND.z * d, t), d] : best
    return best[1]
  }
  let forward = 0
  for (let t = 0; t < 60; t += 2) if (peak(t + 0.4) >= peak(t)) forward++
  assert.ok(forward > 24)
})

test('the shader blows the same wind as the script', () => {
  // read the GLSL back as JavaScript and compare the two
  const body = GUST_GLSL.slice(GUST_GLSL.indexOf('float along'), GUST_GLSL.lastIndexOf('}'))
    .replace('dot(p, WIND)', '(px * wx + py * wz)')
    .replace('dot(p, vec2(-WIND.y, WIND.x))', '(px * -wz + py * wx)')
    .replace(/float (\w+) = /g, 'let $1 = ')
    .replace('let along = (px * wx + py * wz), across =', 'let along = (px * wx + py * wz); let across =')
    .replace(/\bsin\(/g, 'Math.sin(')
  const [, wx, wz] = GUST_GLSL.match(/WIND = vec2\(([-\d.]+), ([-\d.]+)\)/).map(Number)
  const glsl = new Function('px', 'py', 'uTime', 'uWind', 'wx', 'wz', body)
  for (let i = 0; i < 200; i++) {
    const x = Math.sin(i * 3.1) * 95
    const z = Math.cos(i * 1.3) * 95
    assert.ok(Math.abs(glsl(x, z, i * 0.77, 1, wx, wz) - gustAt(x, z, i * 0.77)) < 1e-3)
  }
})

test('the cloud texture tiles without a seam', () => {
  const size = 64
  const { data } = cloudMap(size).image
  const at = (x, y) => data[((y % size) * size + (x % size)) * 2]
  let edge = 0
  let inside = 0
  for (let i = 0; i < size; i++) {
    edge = Math.max(edge, Math.abs(at(size - 1, i) - at(0, i)), Math.abs(at(i, size - 1) - at(i, 0)))
    inside = Math.max(inside, Math.abs(at(30, i) - at(31, i)))
  }
  assert.ok(edge <= inside * 2 + 8, `edge ${edge}, inside ${inside}`)
})

test('gaits blend from walk to sprint and never skip', () => {
  let before = gaitFor(0)
  for (let v = 0; v <= 9; v += 0.05) {
    const g = gaitFor(v)
    assert.ok(Math.abs(g.weights.reduce((a, b) => a + b, 0) - 1) < 1e-9)
    assert.ok(g.weights.every((w) => w >= 0))
    assert.ok(Math.abs(g.move - before.move) < 0.2 && Math.abs(g.cadence - before.cadence) < 0.25, `jump at ${v}`)
    before = g
  }
  assert.equal(gaitFor(1.45).weights[0], 1)
  assert.ok(gaitFor(8.4).weights[2] > 0.99)
})

test('feet do not slide: a stride covers the ground the clip was recorded for', () => {
  for (const [v, clip] of [[1.45, 0], [8.4, 2]]) {
    const { cadence } = gaitFor(v)
    const stride = GAITS[clip].natural * GAITS[clip].period
    assert.ok(Math.abs(v / cadence - stride) / stride < 0.05, `${v} m/s`)
  }
})

test('left and right feet land once per cycle, at any frame rate', () => {
  for (const fps of [20, 60, 144]) {
    let phase = 0
    const seen = []
    for (let i = 0; i < fps * 5; i++) {
      const next = (phase + 1.3 / fps) % 1
      const foot = strike(phase, next)
      if (foot) seen.push(foot)
      phase = next
    }
    assert.ok(Math.abs(seen.length - 13) <= 1, `${fps} fps: ${seen.length}`)
    for (let i = 1; i < seen.length; i++) assert.equal(seen[i], -seen[i - 1])
  }
})

const ROOSTS = [{ x: 0, y: 0, z: 0, r: 2 }, { x: 30, y: 0, z: 0, r: 2 }, { x: 0, y: 1, z: 40, r: 2 }]
const run = (doves, seconds, hero, speed, fps = 60, t0 = 0) => {
  let left = 0
  for (let i = 0; i < seconds * fps; i++) left += doves.update(1 / fps, t0 + i / fps, hero, speed)
  return left
}

test('doves stay on their stone while nobody comes near', () => {
  const doves = new Doves(9, ROOSTS, rng(4))
  assert.equal(run(doves, 20, { x: 12, y: 0, z: 12 }, 1.4), 0)
  for (const b of doves.birds) assert.ok(Math.hypot(b.x, b.z) <= 2.05 && b.y === 0)
})

test('a slow walker gets closer than a runner', () => {
  const at = { x: 6.5, y: 0, z: 0 }
  assert.equal(run(new Doves(9, ROOSTS, rng(4)), 2, at, 0.5), 0)
  assert.equal(run(new Doves(9, ROOSTS, rng(4)), 2, at, 8), 9)
})

test('startled doves fly off together, settle on another stone and calm down', () => {
  for (const fps of [30, 144]) {
    const doves = new Doves(9, ROOSTS, rng(4))
    const hero = { x: 1, y: 0, z: 0 }
    assert.equal(run(doves, 1, hero, 2, fps), 9)
    assert.ok(doves.birds.every((b) => b.state === 'fly' && b.y > 0.5))
    run(doves, 30, hero, 0, fps, 1)
    assert.notEqual(doves.home, 0)
    const home = ROOSTS[doves.home]
    for (const b of doves.birds) {
      assert.equal(b.state, 'ground', `${fps} fps`)
      assert.ok(Math.hypot(b.x - home.x, b.z - home.z) <= home.r + 0.1 && Math.abs(b.y - home.y) < 0.01)
    }
  }
})
