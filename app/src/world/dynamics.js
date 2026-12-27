// How the rover feels: slip, weight transfer, engine revs, boost level and camera FOV.
// It only reads the drive model (drive.js) and never feeds back into it, so handling is untouched.
import { clamp, damp, smoothstep, springTo } from '../shared/motion.js'
import { DRIVE } from './drive.js'

export const FOV = { base: 55, speed: 4, boost: 8, accel: 2 }
export const WHEEL_RADIUS = 0.46
const GEARS = [0, 7.5, 14, 22, 35] // speed at which each gear starts
const BOOST_UP = 0.28
const BOOST_DOWN = 0.85

export class Dynamics {
  constructor({ calm = false } = {}) {
    this.calm = calm // reduced motion: no FOV changes and no body slide
    this.reset(0)
  }

  reset(speed) {
    this.lastSpeed = speed
    this.accel = 0 // m/s², smoothed
    this.slip = 0 // 0..1, rear tyres sliding in a hard corner
    this.skid = 0 // 0..1, any reason to leave rubber: cornering, braking or a hard launch
    this.boost = 0 // 0..1, eased boost level
    this.slide = [0] // visual yaw of the body into the corner, radians
    this.slideV = [0]
    this.fov = [FOV.base]
    this.fovV = [0]
    this.gear = 0
    this.revs = 0 // 0..1
  }

  /** @param {{ speed: number, steer: number, fwd: number, boost: boolean, brake: number, grounded: boolean }} s */
  update(dt, s) {
    const v = Math.abs(s.speed)
    // walls and teleports change speed instantly; that is not engine force
    const raw = clamp((s.speed - this.lastSpeed) / Math.max(dt, 1e-3), -60, 60)
    this.lastSpeed = s.speed
    this.accel = damp(this.accel, raw, 9, dt)

    const grip = clamp(s.speed / 7, -1, 1)
    const lateral = Math.abs(s.steer * DRIVE.turnRate * grip * s.speed) // v²/r
    this.slip = damp(this.slip, s.grounded ? smoothstep(26, 44, lateral) : 0, s.grounded && lateral > 26 ? 2.6 : 5, dt)
    const braking = s.grounded && s.speed > 5 && (s.fwd < 0 || s.brake > 0.3) ? 0.9 : 0
    const launch = s.grounded && s.boost ? smoothstep(29, 37, this.accel) * 0.8 : 0
    this.skid = Math.max(this.slip > 0.3 ? this.slip : 0, braking, launch)

    const step = dt / (s.boost ? BOOST_UP : BOOST_DOWN)
    this.boost = clamp(this.boost + (s.boost ? step : -step), 0, 1)

    springTo(this.slide, this.slideV, [this.calm ? 0 : s.steer * Math.sign(s.speed) * this.slip * 0.2], dt, 60, 13)
    const boostEase = this.boost * this.boost * (3 - 2 * this.boost)
    const fov = FOV.base + (this.calm ? 0 : smoothstep(4, DRIVE.maxSpeed, v) * FOV.speed + boostEase * FOV.boost + clamp(this.accel / 39, -1, 1) * FOV.accel)
    springTo(this.fov, this.fovV, [fov], dt, 60, 14)

    // gears change with a little hysteresis, so the engine does not flutter at a shift point
    if (this.gear < GEARS.length - 2 && v > GEARS[this.gear + 1]) this.gear++
    else if (this.gear > 0 && v < GEARS[this.gear] - 1.2) this.gear--
    const lo = GEARS[this.gear]
    const inGear = clamp((v - lo) / (GEARS[this.gear + 1] - lo), 0, 1)
    const idle = this.gear === 0 ? 0.08 : 0.38
    const free = s.grounded ? 0 : Math.abs(s.fwd) * 0.25 // wheels off the ground: the engine races
    this.revs = damp(this.revs, clamp(idle + inGear * (1 - idle) + free, 0, 1), 14, dt)
    return this
  }
}
