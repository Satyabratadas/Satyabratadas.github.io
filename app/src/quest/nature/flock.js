// How the doves think: peck about on warm stone, scatter when someone runs up, circle, come down
// somewhere quieter. Plain numbers in and out, so it can be tested without a browser.
import { clamp, damp } from '../../shared/motion.js'

const FLUSH_WALK = 3.4 // metres: how close a walker gets
const FLUSH_RUN = 7.5 // and a runner
const CRUISE = 6.5 // m/s

export class Doves {
  /** `roosts` are [{ x, y, z, r }] flat places to land; `rand` returns 0..1. */
  constructor(count, roosts, rand = Math.random) {
    this.roosts = roosts
    this.rand = rand
    this.home = 0
    this.birds = Array.from({ length: count }, (_, i) => {
      const spot = this.#spot(roosts[0])
      return { ...spot, vx: 0, vy: 0, vz: 0, facing: rand() * 6.28, state: 'ground', wait: rand() * 3, phase: rand() * 6.28, hop: 0, seed: i, flap: 0, fold: 1, bank: 0, pitch: 0, peck: 0, lift: 0 }
    })
  }

  #spot({ x, y, z, r }) {
    const a = this.rand() * Math.PI * 2
    const d = Math.sqrt(this.rand()) * r
    return { x: x + Math.cos(a) * d, y, z: z + Math.sin(a) * d }
  }

  /** The roost farthest from trouble becomes the next home. */
  #flee(hero) {
    const far = (s) => Math.hypot(s.x - hero.x, s.z - hero.z)
    const options = this.roosts.map((s, i) => [far(s), i]).filter(([d, i]) => i !== this.home && d > 14)
    options.sort((a, b) => a[0] - b[0])
    this.home = options.length ? options[0][1] : (this.home + 1) % this.roosts.length
  }

  /** Returns how many birds took off during this step. */
  update(dt, t, hero, speed) {
    let left = 0
    const reach = FLUSH_WALK + (FLUSH_RUN - FLUSH_WALK) * clamp(speed / 7, 0, 1)
    for (const b of this.birds) {
      if (b.state !== 'ground') continue
      const d = Math.hypot(b.x - hero.x, b.z - hero.z)
      if (d < reach && Math.abs(b.y - hero.y) < 4) {
        // one bird's alarm sends the whole flock, a moment apart
        this.#flee(hero)
        for (const o of this.birds) if (o.state === 'ground') Object.assign(o, { state: 'alarm', wait: this.rand() * 0.45 })
        break
      }
    }
    for (const b of this.birds) {
      if (b.state === 'alarm' && (b.wait -= dt) <= 0) {
        const away = Math.atan2(b.x - hero.x, b.z - hero.z) + (this.rand() - 0.5) * 1.2
        Object.assign(b, { state: 'fly', facing: away, vx: Math.sin(away) * 3, vz: Math.cos(away) * 3, vy: 4.2, wait: 5 + this.rand() * 4, to: this.#spot(this.roosts[this.home]) })
        left++
      }
      if (b.state === 'ground' || b.state === 'alarm') this.#peck(b, dt)
      else this.#fly(b, dt, t)
    }
    return left
  }

  #peck(b, dt) {
    b.flap = b.lift = b.bank = b.pitch = 0
    b.fold = damp(b.fold, 1, 12, dt)
    if (b.state === 'alarm') return
    b.wait -= dt
    if (b.hop > 0) {
      b.hop -= dt
      const home = this.roosts[this.home]
      const nx = b.x + Math.sin(b.facing) * dt * 0.9
      const nz = b.z + Math.cos(b.facing) * dt * 0.9
      if (Math.hypot(nx - home.x, nz - home.z) < home.r) {
        b.x = nx
        b.z = nz
      } else b.facing += Math.PI * 0.7
      b.lift = Math.abs(Math.sin(b.hop * 16)) * 0.035
    } else if (b.wait <= 0) {
      if (this.rand() < 0.45) b.hop = 0.25 + this.rand() * 0.6
      else b.peck = 1
      b.facing += (this.rand() - 0.5) * 1.6
      b.wait = 0.8 + this.rand() * 2.6
    }
    b.peck = Math.max(0, b.peck - dt * 1.7)
  }

  #fly(b, dt, t) {
    b.wait -= dt
    const { to } = b
    const landing = b.wait <= 0
    const dx = to.x - b.x
    const dz = to.z - b.z
    const flat = Math.hypot(dx, dz)
    // circle over the roost first, then glide down to the chosen spot
    const a = t * 0.55 + b.seed * 0.7
    const gx = landing ? to.x : to.x + Math.cos(a) * (9 + (b.seed % 3) * 2)
    const gz = landing ? to.z : to.z + Math.sin(a) * (9 + (b.seed % 3) * 2)
    const gy = landing ? to.y + Math.min(8, flat * 0.42) : to.y + 9 + (b.seed % 4)
    const ax = gx - b.x
    const az = gz - b.z
    const pace = landing ? clamp(flat * 0.9, 1.1, CRUISE) : CRUISE
    const len = Math.hypot(ax, az) || 1
    const before = Math.atan2(b.vx, b.vz)
    b.vx = damp(b.vx, (ax / len) * pace, landing ? 3 : 1.6, dt)
    b.vz = damp(b.vz, (az / len) * pace, landing ? 3 : 1.6, dt)
    b.vy = damp(b.vy, clamp((gy - b.y) * 1.3, -3.4, 4.4), 2.6, dt)
    b.x += b.vx * dt
    b.y = Math.max(to.y, b.y + b.vy * dt)
    b.z += b.vz * dt
    b.facing = Math.atan2(b.vx, b.vz)
    const turn = Math.atan2(Math.sin(b.facing - before), Math.cos(b.facing - before)) / Math.max(dt, 0.001)
    b.bank = damp(b.bank, clamp(-turn * 0.5, -0.9, 0.9), 4, dt)
    b.pitch = damp(b.pitch, clamp(b.vy * 0.12, -0.35, 0.5) + (landing && flat < 2.5 ? 0.5 : 0), 5, dt)
    b.fold = damp(b.fold, 0, 14, dt)
    // hard beats while climbing or braking, long glides between
    const effort = b.vy > 0.8 || (landing && flat < 4) ? 1 : Math.sin(t * 0.9 + b.seed * 2.1) > 0.1 ? 0.75 : 0.12
    b.phase += dt * (10 + effort * 12)
    b.flap = Math.sin(b.phase) * (0.25 + effort * 0.75) + 0.12
    if (landing && flat < 0.35 && b.y - to.y < 0.12) Object.assign(b, { state: 'ground', x: to.x, y: to.y, z: to.z, vx: 0, vy: 0, vz: 0, wait: 0.6 + this.rand() * 2 })
  }
}
