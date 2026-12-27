// Small motion helpers that give the same result at any frame rate.

export const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v))

export function smoothstep(lo, hi, v) {
  const t = clamp((v - lo) / (hi - lo), 0, 1)
  return t * t * (3 - 2 * t)
}

/** Exponential approach: `rate` is roughly how many times per second the gap closes by 63%. */
export const damp = (value, target, rate, dt) => target + (value - target) * Math.exp(-rate * dt)

/** Damped spring step for a set of numbers (semi-implicit, sub-stepped so any frame rate agrees). */
export function springTo(value, velocity, target, dt, stiffness = 420, damping = 26) {
  const n = Math.max(1, Math.ceil(dt / 0.008))
  const h = dt / n
  for (let s = 0; s < n; s++) {
    for (let i = 0; i < value.length; i++) {
      velocity[i] += (stiffness * (target[i] - value[i]) - damping * velocity[i]) * h
      value[i] += velocity[i] * h
    }
  }
}

/** Turns "so many per second" into whole events per frame, carrying the remainder over. */
export class Rate {
  constructor() {
    this.debt = 0
  }

  take(perSecond, dt, max = 8) {
    this.debt = Math.min(this.debt + perSecond * dt, max)
    const n = Math.floor(this.debt)
    this.debt -= n
    return n
  }
}

/** Smooth pseudo-random wobble in -1..1; reads the same at any frame rate because it is a function of time. */
export const wobble = (t, seed) => (Math.sin(t * 23.1 + seed * 7.3) + Math.sin(t * 37.7 + seed * 3.1) * 0.6) / 1.6
