// How the companion flies: a spring towards its place beside the rover, kept out of everything solid.
import * as THREE from 'three'
import { clamp, damp } from '../../shared/motion.js'

export const RADIUS = 0.8 // body and horseshoe, plus a little air
const LOWEST = 1.35
const STIFF = 16
const DAMPING = 7.4
const TOP_SPEED = 46

const _a = new THREE.Vector3()
const _n = new THREE.Vector3()
const _d = new THREE.Vector3()
const _up = new THREE.Vector3()

export class Pilot {
  /** @param balls called every frame: () => [{ position, radius }] for loose props */
  constructor({ space, balls = () => [], calm = false }) {
    this.space = space
    this.balls = balls
    this.calm = calm
    this.pos = new THREE.Vector3()
    this.vel = new THREE.Vector3()
    this.lean = new THREE.Vector2() // forward and sideways tilt, in the body's own frame
    this.yaw = 0
    this.lost = 0
    this.climb = 0
  }

  place(p) {
    this.pos.copy(p)
    this.vel.set(0, 0, 0)
    this.lost = 0
    this.#out(this.pos, 30)
  }

  /** Moves a point out of anything solid. Falls back to going up, which always ends in free air. */
  #out(p, tries) {
    let touched = false
    for (let i = 0; i < tries; i++) {
      const depth = this.space?.touch(p, RADIUS, _n) ?? 0
      if (!depth) return touched
      touched = true
      if (i > tries / 2) _n.set(0, 1, 0)
      p.addScaledVector(_n, Math.max(depth, 0.05))
      const into = this.vel.dot(_n)
      if (into < 0) this.vel.addScaledVector(_n, -into)
    }
    return touched
  }

  /** @returns false when it was left too far behind and should be placed anew */
  step(dt, target, carry, eye) {
    // blocked: go over the top instead of pushing against a wall
    const blocked = this.space && !this.space.clear(this.pos, target, 0.35)
    this.climb = clamp(this.climb + (blocked ? 20 : -6) * dt, 0, 10)
    _a.copy(target)
    _a.y += this.climb
    // spring towards the place, damped relative to the rover so that it keeps up at speed
    _a.sub(this.pos).multiplyScalar(STIFF)
    if (blocked) _a.y *= 2.5
    _a.x -= (this.vel.x - carry.x) * DAMPING
    _a.y -= (this.vel.y - carry.y) * DAMPING
    _a.z -= (this.vel.z - carry.z) * DAMPING
    // never in the visitor's face
    if (eye) {
      _d.copy(this.pos).sub(eye)
      const d = _d.length()
      if (d < 4 && d > 0.01) _a.addScaledVector(_d, ((4 - d) * 40) / d)
    }
    const before = _d.copy(this.vel)
    this.vel.addScaledVector(_a, dt)
    this.vel.clampLength(0, TOP_SPEED)

    // short steps, so that nothing thin is skipped
    const steps = Math.max(1, Math.ceil((this.vel.length() * dt) / 0.22))
    for (let i = 0; i < steps; i++) {
      this.pos.addScaledVector(this.vel, dt / steps)
      this.#out(this.pos, 6)
    }
    for (const b of this.balls()) {
      _n.copy(this.pos).sub(b.position)
      const d = _n.length()
      const gap = RADIUS + b.radius - d
      if (gap <= 0 || d < 1e-3) continue
      _n.divideScalar(d)
      _n.y = Math.abs(_n.y) + 0.3 // round and over, never down into the ground
      _n.normalize()
      this.pos.addScaledVector(_n, gap)
      const into = this.vel.dot(_n)
      if (into < 0) this.vel.addScaledVector(_n, -into)
    }
    if (this.pos.y < LOWEST) {
      this.pos.y = LOWEST
      this.vel.y = Math.max(0, this.vel.y)
    }

    // it leans into its own acceleration, like anything that hangs from its thrust
    if (dt > 0) {
      _up.copy(this.vel).sub(before).divideScalar(dt)
      const s = Math.sin(this.yaw)
      const c = Math.cos(this.yaw)
      const k = this.calm ? 0.008 : 0.022
      const speed = this.calm ? 0 : 0.012
      const forward = (_up.x * s + _up.z * c) * k + (this.vel.x * s + this.vel.z * c) * speed
      const side = (_up.x * c - _up.z * s) * k + (this.vel.x * c - this.vel.z * s) * speed
      this.lean.set(damp(this.lean.x, clamp(forward, -0.6, 0.6), 7, dt), damp(this.lean.y, clamp(side, -0.6, 0.6), 7, dt))
    }

    const gap = this.pos.distanceTo(target)
    this.lost = gap > 16 ? this.lost + dt : 0
    return this.lost < 1.6 && gap < 45
  }

  /** Turns the face towards a direction by the shorter way. */
  face(yaw, rate, dt) {
    const d = Math.atan2(Math.sin(yaw - this.yaw), Math.cos(yaw - this.yaw))
    this.yaw += d * (1 - Math.exp(-rate * dt))
  }
}
