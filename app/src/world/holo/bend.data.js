// Bend With Us: the angle formula and rep rules, ported from https://github.com/AIForge10/RehabBuddy
// (Apache-2.0), frontend/src/pose/{angle,joints,repCounter}.ts. The movement shown is simulated.

/** flexion: a straight limb reads 0°. raw: an arm at the side reads 0°. */
export const JOINTS = {
  knee: { label: 'Knee', points: ['Hip', 'Knee', 'Ankle'], mode: 'flexion', bent: 45, straight: 20, target: 90, max: 115 },
  elbow: { label: 'Elbow', points: ['Shoulder', 'Elbow', 'Wrist'], mode: 'flexion', bent: 60, straight: 25, target: 130, max: 140 },
  shoulder: { label: 'Shoulder', points: ['Hip', 'Shoulder', 'Elbow'], mode: 'raw', bent: 60, straight: 30, target: 90, max: 120 },
}

/** Angle at point j between a and b, in degrees (0–180). Points are {x, y, z}. */
export function angleAt(a, j, b) {
  const u = [a.x - j.x, a.y - j.y, a.z - j.z]
  const w = [b.x - j.x, b.y - j.y, b.z - j.z]
  const size = Math.hypot(...u) * Math.hypot(...w)
  if (size === 0) return 0
  const cos = Math.min(1, Math.max(-1, (u[0] * w[0] + u[1] * w[1] + u[2] * w[2]) / size))
  return (Math.acos(cos) * 180) / Math.PI
}

export const reading = (joint, theta) => (joint.mode === 'flexion' ? 180 - theta : theta)

/** The app's rep rules for a limb that starts straight. Times in milliseconds. */
export class RepCounter {
  constructor({ bent, straight, target }) {
    Object.assign(this, { bent, straight, target })
    this.reset()
  }

  reset() {
    this.count = 0
    this.active = false
    this.peak = 0
    this.frames = 0
    this.startedAt = 0
    this.finishedAt = -1e9
  }

  /** @returns {null | { counted: boolean, count: number, peak: number, notes: string[] }} */
  update(angle, now) {
    if (!this.active) {
      if (angle <= this.bent) this.frames = 0
      else if (now - this.finishedAt >= 350 && ++this.frames >= 2) {
        // two frames in a row: a single noisy frame never starts a rep
        this.active = true
        this.peak = angle
        this.startedAt = now
      }
      return null
    }
    this.peak = Math.max(this.peak, angle)
    if (angle >= this.straight) return null
    const took = now - this.startedAt
    this.active = false
    this.frames = 0
    this.finishedAt = now
    if (took < 450) return { counted: false, count: this.count, peak: this.peak, notes: ['camera glitch, not counted'] }
    this.count++
    const notes = []
    if (this.peak < this.target - 10) notes.push('not deep enough')
    if (took < 1200) notes.push('too fast')
    return { counted: true, count: this.count, peak: this.peak, notes }
  }
}

/** A scripted set that meets every rule once: [seconds, share of the target reached, seconds of rest]. */
const SET = [
  [3, 1.0, 0.7],
  [3.3, 0.76, 0.7],
  [1.3, 0.99, 0.8],
  [0.42, 0.7, 0.9],
  [3.4, 1.03, 1.1],
]
export const SET_SECONDS = SET.reduce((s, [move, , rest]) => s + move + rest, 0)

/** Joint angle at time t (seconds) of the scripted set, which repeats. */
export function scriptedAngle(joint, t) {
  let s = t % SET_SECONDS
  for (const [move, share, rest] of SET) {
    if (s < move) return (joint.target * share * (1 - Math.cos((2 * Math.PI * s) / move))) / 2
    s -= move
    if (s < rest) return 0
    s -= rest
  }
  return 0
}
