// A camera move through a few chosen views: smooth in position and speed, however far apart the
// views are in space or time.

/** `keys` is a list of [seconds, eye, target]; points are anything with x, y and z. */
export class Flight {
  constructor(keys) {
    this.times = keys.map((k) => k[0])
    this.eyes = tangents(keys, 1)
    this.targets = tangents(keys, 2)
  }

  /** Writes the view at `t` into `eye` and `target`. */
  at(t, eye, target) {
    const { times } = this
    const end = times.length - 1
    let i = 0
    while (i < end - 1 && times[i + 1] <= t) i++
    const span = times[i + 1] - times[i]
    const k = Math.max(0, Math.min(1, (t - times[i]) / span))
    hermite(this.eyes[i], this.eyes[i + 1], k, span, eye)
    hermite(this.targets[i], this.targets[i + 1], k, span, target)
  }
}

/** Each point with the velocity it is passed at: the slope between its neighbours, still at both ends. */
function tangents(keys, slot) {
  return keys.map((key, i) => {
    const p = ['x', 'y', 'z'].map((a) => key[slot][a])
    if (i === 0 || i === keys.length - 1) return { p, v: [0, 0, 0] }
    const [a, b] = [keys[i - 1], keys[i + 1]]
    // weighted by time, so a short leg next to a long one does not overshoot
    const [before, after] = [key[0] - a[0], b[0] - key[0]]
    const v = ['x', 'y', 'z'].map((axis, n) => {
      const into = (p[n] - a[slot][axis]) / before
      const out = (b[slot][axis] - p[n]) / after
      return (into * after + out * before) / (before + after)
    })
    return { p, v }
  })
}

function hermite(a, b, k, span, out) {
  const [k2, k3] = [k * k, k * k * k]
  const w = [2 * k3 - 3 * k2 + 1, (k3 - 2 * k2 + k) * span, -2 * k3 + 3 * k2, (k3 - k2) * span]
  const at = (n) => a.p[n] * w[0] + a.v[n] * w[1] + b.p[n] * w[2] + b.v[n] * w[3]
  out.set(at(0), at(1), at(2))
}
