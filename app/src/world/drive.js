// The rover's drive model. The game and Vision Mode's trajectory prediction both step this same
// function, so the predicted path is where the car will really go if the input is held.

export const DRIVE = {
  accel: 26,
  boostAccel: 1.5,
  maxSpeed: 20,
  boostSpeed: 34,
  reverseSpeed: -10,
  turnRate: 2.3,
  coast: 2.2,
  airDrag: 0.15,
  brake: 45,
  overspeedBleed: 3.2, // how fast speed above the limit fades after a boost ends
  gravity: 32,
  jump: 12.5,
}

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v))

/**
 * Advance speed and heading in place.
 * @param {{ speed: number, heading: number, grounded: boolean }} s
 * @param {{ fwd: number, steer: number, boost: boolean, brake?: number }} input
 */
export function stepDrive(s, { fwd, steer, boost, brake = 0 }, dt) {
  const D = DRIVE
  const max = boost ? D.boostSpeed : D.maxSpeed
  const v = fwd !== 0 && s.grounded
    ? s.speed + fwd * D.accel * (boost ? D.boostAccel : 1) * dt
    : s.speed * Math.exp(-(s.grounded ? D.coast : D.airDrag) * dt)
  // above the limit (a boost just ended): fade down to it instead of snapping
  const excess = Math.max(0, Math.min(v, s.speed) - max)
  s.speed = s.grounded ? Math.min(v, max + excess * Math.exp(-D.overspeedBleed * dt)) : v
  if (brake && s.grounded) s.speed = Math.max(0, s.speed - D.brake * brake * dt)
  s.speed = Math.max(s.speed, D.reverseSpeed)
  const grip = clamp(s.speed / 7, -1, 1) * (s.grounded ? 1 : 0.35)
  s.heading += steer * D.turnRate * grip * dt
  return s
}

/**
 * Where the car goes if the current input is held.
 * @returns {{ x: number, y: number, z: number, heading: number, speed: number, t: number }[]}
 */
export function predictPath(car, input, { horizon = 1.6, steps = 24 } = {}) {
  const s = { speed: car.speed, heading: car.heading, grounded: car.grounded }
  const p = { x: car.x, y: car.y, z: car.z }
  let vy = car.vy
  const dt = horizon / steps
  const out = [{ ...p, heading: s.heading, speed: s.speed, t: 0 }]
  for (let i = 1; i <= steps; i++) {
    stepDrive(s, input, dt)
    p.x += Math.sin(s.heading) * s.speed * dt
    p.z += Math.cos(s.heading) * s.speed * dt
    if (!s.grounded) {
      vy -= DRIVE.gravity * dt
      p.y += vy * dt
      if (p.y <= 0) {
        p.y = 0
        s.grounded = true
      }
    }
    out.push({ ...p, heading: s.heading, speed: s.speed, t: i * dt })
  }
  return out
}
