// Which mix of walk, jog and sprint suits a speed, and how long a stride it takes. The three clips
// plant the left foot at phase 0 and the right one at 0.5, so they can be blended in step.
import { clamp, smoothstep } from '../shared/motion.js'

/** clip, seconds per cycle, the speed in m/s it was recorded at */
export const GAITS = [
  { clip: 'Walk_Loop', period: 1.333, natural: 1.08 },
  { clip: 'Jog_Fwd_Loop', period: 0.933, natural: 5.1 },
  { clip: 'Sprint_Loop', period: 0.667, natural: 6 },
]

/** @returns {{ weights: number[], cadence: number, move: number }} cadence in cycles per second */
export function gaitFor(speed) {
  const jog = smoothstep(1.7, 3.4, speed)
  const sprint = smoothstep(5.4, 7.4, speed)
  const weights = [1 - jog, jog * (1 - sprint), jog * sprint]
  const stride = GAITS.reduce((sum, g, i) => sum + g.natural * g.period * weights[i], 0)
  return { weights, cadence: clamp(speed / stride, 0.3, 2.4), move: smoothstep(0.06, 0.5, speed) }
}

/** Which foot lands while the phase moves from `a` to `b`: 1 left, -1 right, 0 neither. */
export function strike(a, b) {
  if (b < a) return 1
  return a < 0.5 && b >= 0.5 ? -1 : 0
}
