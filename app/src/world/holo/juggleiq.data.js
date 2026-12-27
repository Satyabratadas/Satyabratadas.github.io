// JuggleIQ's tracking rules, re-implemented from https://github.com/SportsAnalytics10/JuggleIQ,
// cv/video_processor.py: the same filter matrices, limits and touch test. The ball is simulated.
import { rng } from '../../shared/rng.js'

export const FPS = 30
export const MAX_LOST = 12 // frames the filter may guess before the track is dropped
export const TRAIL = 25
const ALPHA = 0.55 // smoothing after the filter
const Q = [0.03, 5] // process noise: position, speed
const R = 0.5 // measurement noise

/** One axis of a constant-speed Kalman filter. The project's 4-state filter is two of these side by side. */
export class Axis {
  constructor(z) {
    this.x = z
    this.v = 0
    this.p = [0, 0, 0] // covariance: position, cross term, speed
  }

  predict() {
    const [a, b, c] = this.p
    this.x += this.v
    this.p = [a + 2 * b + c + Q[0], b + c, c + Q[1]]
  }

  correct(z) {
    const [a, b, c] = this.p
    const s = a + R
    const k0 = a / s
    const k1 = b / s
    const miss = z - this.x
    this.x += k0 * miss
    this.v += k1 * miss
    this.p = [a * (1 - k0), b * (1 - k0), c - k1 * b]
    this.gain = k0
  }
}

export class BallTracker {
  constructor() {
    this.reset()
  }

  reset() {
    this.axes = null
    this.lost = 0
    this.smooth = null
    this.window = []
    this.rising = 0
    this.lastTouch = -1e9
  }

  /** Feed one frame: a detection [x, y] in pixels, or null when the detector saw nothing. */
  step(z, t) {
    if (z) {
      if (!this.axes) this.axes = [new Axis(z[0]), new Axis(z[1])]
      else this.axes.forEach((a, i) => (a.predict(), a.correct(z[i])))
      this.lost = 0
    } else {
      if (!this.axes) return { status: 'none' }
      if (++this.lost > MAX_LOST) {
        this.reset()
        return { status: 'dropped' }
      }
      for (const a of this.axes) a.predict()
    }
    const raw = this.axes.map((a) => a.x)
    this.smooth = this.smooth ? this.smooth.map((s, i) => ALPHA * raw[i] + (1 - ALPHA) * s) : raw
    const at = [...this.smooth]
    const touch = z ? this.#touch({ t, x: at[0], y: at[1] }) : null
    // the spread the filter itself reports, in pixels
    const spread = this.axes.map((a) => Math.sqrt(a.p[0]))
    return { status: z ? 'detected' : 'predicted', at, spread, lost: this.lost, touch }
  }

  /** A touch: the ball starts to rise faster than 180 px/s and still does one frame later. */
  #touch(point) {
    this.window.push(point)
    if (this.window.length > 3) this.window.shift()
    if (this.window.length < 2) return null
    const first = this.window[0]
    const vy = (point.y - first.y) / (point.t - first.t) // image y points down
    if (vy < -180) {
      if (++this.rising === 1) this.candidate = first
      if (this.rising === 2 && this.candidate.t - this.lastTouch >= 0.2) {
        this.lastTouch = this.candidate.t
        return this.candidate
      }
    } else if (vy > 180) this.rising = 0
    return null
  }
}

/* ------------------------------------------------------------ the simulated ball */

export const GROUND = 980 // pixel row of the feet; the picture is 720 × 1280
const G = 3600 // px/s²

/** A juggled ball: free flight between touches, each a little different. Repeats for a given seed. */
export class Juggler {
  constructor(seed = 7) {
    this.rand = rng(seed)
    this.foot = 1
    this.touches = 0
    this.x = 360 + 60
    this.y = GROUND - 1
    this.#kick()
  }

  #kick() {
    this.touches++
    this.foot *= -1
    const height = 300 + this.rand() * 190
    this.vy = -Math.sqrt(2 * G * height)
    const flight = (2 * -this.vy) / G
    const target = 360 + this.foot * (45 + this.rand() * 40)
    this.vx = (target - this.x) / flight
  }

  step(dt) {
    this.y += this.vy * dt + 0.5 * G * dt * dt
    this.vy += G * dt
    this.x += this.vx * dt
    if (this.y >= GROUND && this.vy > 0) {
      this.y = GROUND
      this.#kick()
    }
    return [this.x, this.y]
  }

  /** What a detector might report: the true place plus a few pixels of jitter. */
  detect() {
    const jitter = () => (this.rand() + this.rand() - 1) * 11
    return [this.x + jitter(), this.y + jitter()]
  }
}
