import assert from 'node:assert/strict'
import { test } from 'node:test'
import { frame } from '../src/world/holo/fit.js'

const shape = { r: 6, depth: 3, y0: 0, h: 5 }

/** Screen position of a point for a camera placed as the viewer places it. */
function project([px, py, pz], { d }, yaw, pitch) {
  const y = py - (shape.y0 + shape.h) / 2
  const [sy, cy, sp, cp] = [Math.sin(yaw), Math.cos(yaw), Math.sin(pitch), Math.cos(pitch)]
  const near = d - (px * sy * cp + y * sp + pz * cy * cp)
  return [(px * cy - pz * sy) / near, (y * cp - (px * sy + pz * cy) * sp) / near]
}

test('every corner lands inside the free area, and one side touches it', () => {
  for (const [w, h] of [[1.6, 0.7], [0.4, 0.8], [0.9, 0.3]])
    for (const yaw of [0, 0.6, 2.5])
      for (const pitch of [0.02, 0.5, 1.3]) {
        const at = frame({ ...shape, square: true }, yaw, pitch, w, h)
        let far = 0
        for (const x of [-6, 6]) for (const y of [0, 5]) for (const z of [-3, 3]) {
          const [sx, sy] = project([x, y, z], at, yaw, pitch)
          far = Math.max(far, Math.abs(sx - at.x) / (w / 2), Math.abs(sy - at.y) / (h / 2))
        }
        assert.ok(far <= 1.0001 && far > 0.99, `${w}x${h} yaw ${yaw} pitch ${pitch}: ${far}`)
      }
})

test('zoom scales the distance', () => {
  const one = frame(shape, 0.3, 0.4, 1, 0.6)
  assert.ok(Math.abs(frame(shape, 0.3, 0.4, 1, 0.6, 0.5).d - one.d / 2) < 1e-9)
})
