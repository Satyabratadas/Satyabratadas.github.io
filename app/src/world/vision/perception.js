// Perception maths for Vision Mode: projection, tracking, label layout. No rendering here, so
// all of it runs under `node --test`. Every number comes from scene geometry; nothing is
// inferred by a model, and nothing pretends to be.
import { Vector4 } from 'three'

export const TYPES = {
  zone: { label: 'INTERACTIVE ZONE', color: '#22d3ee', range: 95, weight: 3 },
  shard: { label: 'COLLECTIBLE', color: '#f0abfc', range: 45, weight: 2.4 },
  project: { label: 'PROJECT DISPLAY', color: '#c4b5fd', range: 42, weight: 2.2 },
  ramp: { label: 'DRIVABLE RAMP', color: '#67e8f9', range: 45, weight: 1.6 },
  prop: { label: 'DYNAMIC OBJECT', color: '#fbbf24', range: 28, weight: 1.2 },
  guide: { label: 'COMPANION DRONE', color: '#a5f3fc', range: 28, weight: 0.8 },
  obstacle: { label: 'OBSTACLE', color: '#94a3b8', range: 22, weight: 0.6 },
}

const NEAR = 0.1
const corners = Array.from({ length: 8 }, () => new Vector4())
const EDGES = [[0, 1], [0, 2], [0, 4], [1, 3], [1, 5], [2, 3], [2, 6], [3, 7], [4, 5], [4, 6], [5, 7], [6, 7]]

/**
 * Screen rectangle of a 3D box under a model-view-projection matrix.
 * Edges that cross the camera plane are clipped there, so a box you are driving past never
 * flips inside out. Returns null when no part of it is on screen.
 */
export function projectBox({ min, max }, mvp, w, h) {
  let x0 = Infinity
  let y0 = Infinity
  let x1 = -Infinity
  let y1 = -Infinity
  const put = (x, y, ww) => {
    const px = ((x / ww) * 0.5 + 0.5) * w
    const py = (0.5 - (y / ww) * 0.5) * h
    x0 = Math.min(x0, px)
    x1 = Math.max(x1, px)
    y0 = Math.min(y0, py)
    y1 = Math.max(y1, py)
  }
  let front = 0
  corners.forEach((c, i) => {
    c.set(i & 1 ? max.x : min.x, i & 2 ? max.y : min.y, i & 4 ? max.z : min.z, 1).applyMatrix4(mvp)
    if (c.w <= NEAR) return
    front++
    put(c.x, c.y, c.w)
  })
  if (!front) return null
  if (front < 8) {
    for (const [i, j] of EDGES) {
      const a = corners[i]
      const b = corners[j]
      if (a.w > NEAR === b.w > NEAR) continue
      const t = (NEAR - a.w) / (b.w - a.w)
      put(a.x + (b.x - a.x) * t, a.y + (b.y - a.y) * t, NEAR)
    }
  }
  if (x1 < 0 || x0 > w || y1 < 0 || y0 > h) return null
  return { x0, y0, x1, y1 }
}

/** Keep a box inside the viewport so brackets on huge or half-visible objects stay on screen. */
export function clampRect(r, w, h, pad = 6) {
  return { x0: Math.max(pad, r.x0), y0: Math.max(pad, r.y0), x1: Math.min(w - pad, r.x1), y1: Math.min(h - pad, r.y1) }
}

/**
 * Hands out track IDs. An object gets its number the first time it is seen and keeps it for the
 * whole visit, however often it leaves view or passes behind something.
 */
export class Tracker {
  constructor() {
    this.tracks = new Map()
    this.next = 1
  }

  /** @returns {{ id: string, since: number, seenAt: number, occluded: boolean } | null} */
  observe(key, visible, t) {
    let track = this.tracks.get(key)
    if (!track) {
      if (!visible) return null // never seen: a real tracker could not know about it
      track = { id: String(this.next++).padStart(3, '0'), since: t, seenAt: t, occluded: false }
      this.tracks.set(key, track)
    }
    if (visible) {
      if (t - track.seenAt > 1.5) track.since = t // re-acquired: play the lock-on again
      track.seenAt = t
    }
    track.occluded = !visible
    return track
  }

  get(key) {
    return this.tracks.get(key) ?? null
  }
}

const hits = (a, b, gap = 4) => a.x0 < b.x1 + gap && a.x1 > b.x0 - gap && a.y0 < b.y1 + gap && a.y1 > b.y0 - gap

/**
 * Give each item (most important first) a label position that touches no other label and no HUD
 * element. The slot used last frame is tried first, so labels do not hop around.
 * Sets `item.at` to {x, y} or null when there is no room.
 */
export function placeLabels(items, reserved, w, h) {
  const taken = [...reserved]
  for (const item of items) {
    const { rect: r, lw, lh } = item
    const roomy = item.inside && r.x1 - r.x0 > lw * 1.6 && r.y1 - r.y0 > lh * 2.5
    const slots = [
      [r.x0, r.y0 - lh - 6],
      [r.x0, r.y1 + 6],
      [r.x1 + 8, r.y0],
      [r.x0 - lw - 8, r.y0],
      [r.x1 - lw, r.y0 - lh - 6],
      [r.x0 + 10, r.y0 + 10],
    ]
    const order = [item.slot ?? (roomy ? 5 : 0), 0, 1, 2, 3, 4]
    item.at = null
    for (const s of order) {
      const x = Math.min(Math.max(slots[s][0], 6), w - lw - 6)
      const y = slots[s][1]
      const box = { x0: x, y0: y, x1: x + lw, y1: y + lh }
      if (y < 6 || y + lh > h - 6 || taken.some((q) => hits(box, q))) continue
      taken.push(box)
      item.at = { x, y }
      item.slot = s
      break
    }
  }
}

/**
 * Where to put an arrow for something outside the view. `v` is its position in camera space
 * (x right, y up, z towards the viewer). Things behind you are pulled to the lower edge.
 */
export function edgePoint(v, w, h, inset) {
  const dx = v.x
  const dy = v.z > 0 ? Math.abs(v.z) * 0.6 + 0.01 : -v.y
  const hw = w / 2 - inset.x
  const top = h / 2 - inset.top
  const bottom = h / 2 - inset.bottom
  const k = Math.min(hw / Math.max(1e-4, Math.abs(dx)), (dy < 0 ? top : bottom) / Math.max(1e-4, Math.abs(dy)))
  return { x: w / 2 + dx * k, y: h / 2 + dy * k, angle: Math.atan2(dy, dx) }
}
