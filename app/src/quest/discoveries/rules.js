// The logic of the six discoveries, without any 3D. Names, dates and pairs all come from the
// portfolio's own data, so an edit there reaches the stones as well.
import { rng } from '../../shared/rng.js'

/* ---------------------------------------------------------------- origins */

export const CITIES = {
  kolkata: { name: 'Kolkata', lat: 22.5726, lon: 88.3639 },
  gainesville: { name: 'Gainesville', lat: 29.6516, lon: -82.3248 },
}
const EARTH_KM = 6371

const rad = (deg) => (deg * Math.PI) / 180
export const onGlobe = ({ lat, lon }) => [Math.cos(rad(lat)) * Math.cos(rad(lon)), Math.sin(rad(lat)), -Math.cos(rad(lat)) * Math.sin(rad(lon))]
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
const unit = (a) => {
  const l = Math.hypot(...a)
  return a.map((v) => v / l)
}

/**
 * The globe seen from above the middle of the shortest route between two places. The route is then
 * a straight line through the centre, with one city at each end of it.
 */
export function routeView(a, b) {
  const [p, q] = [onGlobe(a), onGlobe(b)]
  const centre = unit(p.map((v, i) => v + q[i]))
  const along = unit(q.map((v, i) => v - p[i]))
  const up = cross(centre, along)
  const angle = Math.acos(Math.max(-1, Math.min(1, dot(p, q))))
  return {
    km: angle * EARTH_KM,
    /** How far each city sits from the middle, as a share of the globe's radius. */
    reach: Math.sin(angle / 2),
    /** Flat position of a place, or null when it is on the far side. */
    project(place) {
      const v = onGlobe(place)
      return dot(v, centre) < 0 ? null : [dot(v, along), dot(v, up)]
    },
  }
}

/* ---------------------------------------------------------------- career */

/** Employers in the order they came, with the whole time spent at each. */
export function chapters(experience) {
  const out = []
  for (const x of experience) {
    const [start, end] = x.period.split(' – ')
    const last = out.at(-1)
    if (last?.company === x.company) last.end = end
    else out.push({ company: x.company, start, end })
  }
  return out.map((c) => ({ ...c, year: c.start.split(' ')[1] }))
}

/** The same shuffle every time, and a thorough one: nothing stands where it belongs. */
export function shuffled(n) {
  const rand = rng(41)
  const out = Array.from({ length: n }, (_, i) => i)
  while (out.some((v, i) => v === i)) {
    for (let i = n - 1; i > 0; i--) {
      const j = Math.floor(rand() * (i + 1))
      ;[out[i], out[j]] = [out[j], out[i]]
    }
  }
  return out
}

/* ---------------------------------------------------------------- matching */

/** Asks for a partner for one item after another. */
export class Matching {
  /** `pairs` is a list of [item, partner]. */
  constructor(pairs) {
    this.pairs = pairs
    this.at = 0
  }

  get item() {
    return this.pairs[this.at]?.[0] ?? null
  }

  get answer() {
    return this.pairs[this.at]?.[1] ?? null
  }

  get done() {
    return this.at >= this.pairs.length
  }

  /** True when `partner` belongs to the current item, which then moves on to the next. */
  offer(partner) {
    if (this.done || partner !== this.answer) return false
    this.at++
    return true
  }
}

/** What feeds four of the projects: each clue is taken from that project's own description. */
export const SIGNALS = [
  ['Spoken commands', 'Albie'],
  ['Satellite images', 'ShipSight AI'],
  ['Research papers', 'SummarIQ'],
  ['Drug shortage data', 'PharmaGuard'],
]

/** One tool from every field, in an order that does not follow the stones. */
export function toolsToPlace(skills, wanted = ['PyTorch', 'Snowflake', 'Swift', 'Docker', 'FastAPI']) {
  const pairs = []
  const used = new Set()
  for (const tool of wanted) {
    const field = skills.findIndex((s) => s.items.includes(tool))
    if (field < 0 || used.has(field)) continue
    used.add(field)
    pairs.push([tool, field])
  }
  // whatever the list above misses is filled from the data itself
  skills.forEach((s, field) => used.has(field) || pairs.push([s.items[0], field]))
  return pairs
}

/* ---------------------------------------------------------------- signal */

/** Turning positions of a mirror in half a turn: after that it looks the same again. */
export const MIRROR_STEPS = 8

/**
 * Follow a ray of light over the table. Mirrors are {x, z, step}; a step of 0 lies along x and each
 * one turns it by an eighth of half a turn. Returns the points it passes and whether it arrives.
 */
export function traceBeam({ from, dir, mirrors, target, half = 0.3, reach = 0.17, size = [2.2, 1.35] }) {
  let [x, z] = from
  let [dx, dz] = dir
  const points = [[x, z]]
  let last = null
  for (let bounce = 0; bounce < 8; bounce++) {
    // how far the light goes before it leaves the table
    let best = Math.min(dx ? (Math.sign(dx) * size[0] - x) / dx : Infinity, dz ? (Math.sign(dz) * size[1] - z) / dz : Infinity)
    let hit = null
    for (const m of mirrors) {
      if (m === last) continue
      const a = (m.step * Math.PI) / MIRROR_STEPS
      const [mx, mz] = [Math.cos(a), Math.sin(a)]
      const det = dx * mz - dz * mx
      if (Math.abs(det) < 1e-6) continue // light along the glass
      const [ox, oz] = [m.x - x, m.z - z]
      const t = (ox * mz - oz * mx) / det
      const s = (ox * dz - oz * dx) / det
      if (t > 1e-4 && t < best && Math.abs(s) <= half) [best, hit] = [t, m]
    }
    // does it pass the receiver first?
    const t = (target.x - x) * dx + (target.z - z) * dz
    if (t > 0 && t < best && Math.hypot(x + dx * t - target.x, z + dz * t - target.z) < reach) {
      points.push([target.x, target.z])
      return { points, hit: true }
    }
    x += dx * best
    z += dz * best
    points.push([x, z])
    if (!hit) break
    const a = (hit.step * Math.PI) / MIRROR_STEPS
    const along = dx * Math.cos(a) + dz * Math.sin(a)
    ;[dx, dz] = [2 * along * Math.cos(a) - dx, 2 * along * Math.sin(a) - dz]
    last = hit
  }
  return { points, hit: false }
}

/** The table of the Signal Tower: where things stand, how the mirrors start, and how they should end. */
export const BEAM = {
  from: [-1.8, -0.8],
  dir: [1, 0],
  mirrors: [
    { x: -0.75, z: -0.8, step: 0, solved: 2 },
    { x: -0.75, z: 0.75, step: 7, solved: 2 },
    { x: 1.35, z: 0.75, step: 5, solved: 6 },
  ],
  target: { x: 1.35, z: -0.3 },
}
