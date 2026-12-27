// Graphics presets shared by both 3D modes, plus the frame governor behind "Auto".
//
// Auto walks a ladder of (level, pixel ratio) rungs. Every rung only changes things that are
// cheap to change while playing: resolution, MSAA, shadow size, ambient occlusion and instance
// counts. Nothing on the ladder forces a shader recompile.

export const CHOICES = ['auto', 'high', 'medium', 'low']
const STORAGE_KEY = 'sd_gfx'

const LADDER = [
  ['high', 2],
  ['high', 1.6],
  ['medium', 1.5],
  ['medium', 1.2],
  ['low', 1],
  ['low', 0.8],
  ['low', 0.65],
]
const MAX_RATIO = { high: 2, medium: 1.5, low: 1 }

const median = (values) => [...values].sort((a, b) => a - b)[values.length >> 1]

/**
 * Watches frame intervals and says when to step down (-1) or up (+1).
 * Medians over whole windows keep one-off hitches from changing anything.
 */
export class FrameGovernor {
  constructor({ slowMs = 21, fastMs = 17.6, windowSize = 80, slowWindows = 2, fastWindows = 7 } = {}) {
    Object.assign(this, { slowMs, fastMs, windowSize, slowWindows, fastWindows })
    this.reset()
  }

  reset() {
    this.samples = []
    this.elapsed = 0
    this.stalls = 0
    this.slow = 0
    this.fast = 0
  }

  /** @returns {-2|-1|0|1} -2 means "far too slow, go straight to the bottom" */
  push(ms) {
    if (ms <= 0) return 0
    if (ms > 250) {
      // one long gap is a tab switch; several in a row is a device that cannot cope
      if (++this.stalls < 4) return 0
      this.reset()
      return -2
    }
    this.stalls = 0
    this.samples.push(ms)
    this.elapsed += ms
    // a window is a number of frames, but a slow device should not wait half a minute for it
    if (this.samples.length < this.windowSize && !(this.elapsed > 1500 && this.samples.length >= 8)) return 0
    this.lastMedian = median(this.samples)
    this.samples = []
    this.elapsed = 0
    if (this.lastMedian > this.slowMs) {
      this.fast = 0
      if (++this.slow >= this.slowWindows) {
        this.slow = 0
        return -1
      }
    } else if (this.lastMedian < this.fastMs) {
      this.slow = 0
      if (++this.fast >= this.fastWindows) {
        this.fast = 0
        return 1
      }
    } else this.slow = this.fast = 0
    return 0
  }
}

/** True when WebGL runs on the CPU: remote desktops, virtual machines, blocked drivers. */
export function isSoftwareRenderer(gl) {
  const info = gl.getExtension('WEBGL_debug_renderer_info')
  return /swiftshader|llvmpipe|software|basic render/i.test(info ? gl.getParameter(info.UNMASKED_RENDERER_WEBGL) : '')
}

/** Distinct rungs a device can use, best first. */
export function ladderFor(devicePixelRatio) {
  const seen = new Set()
  return LADDER.map(([level, ratio]) => ({ level, ratio: Math.min(devicePixelRatio, ratio) })).filter((r) => {
    const key = `${r.level}@${r.ratio}`
    return !seen.has(key) && seen.add(key)
  })
}

export class Quality {
  /**
   * @param {{ levels: Record<string, object>, lowPower?: boolean, onChange: (q: Quality) => void }} options
   *   `levels` maps high/medium/low to whatever settings the mode understands.
   */
  constructor({ levels, lowPower = false, software = false, onChange }) {
    this.levels = levels
    this.lowPower = lowPower
    this.software = software
    this.onChange = onChange
    this.governor = new FrameGovernor()
    let saved = null
    try {
      saved = localStorage.getItem(STORAGE_KEY)
    } catch {
      // storage can be blocked; Auto is a fine default
    }
    this.choice = CHOICES.includes(saved) ? saved : 'auto'
    this.#start()
  }

  get level() {
    return this.rung.level
  }
  get pixelRatio() {
    return this.rung.ratio
  }
  get settings() {
    return this.levels[this.rung.level]
  }

  set(choice) {
    if (!CHOICES.includes(choice) || choice === this.choice) return
    this.choice = choice
    try {
      localStorage.setItem(STORAGE_KEY, choice)
    } catch {
      // not saved; still applies for this visit
    }
    this.#start()
    this.onChange(this)
  }

  /** The window moved to a screen with another pixel density. */
  refresh() {
    const { level } = this
    this.#start()
    if (this.choice === 'auto') this.index = Math.max(0, this.ladder.findIndex((r) => r.level === level))
    this.onChange(this)
  }

  /** Forget which rungs were too slow: the view just changed to something cheaper or dearer. */
  retry() {
    this.governor.reset()
    this.ceiling = 0
    this.trial = null
    this.settled = false
  }

  /** Feed one frame interval. Skip intervals from throttled or hidden views. */
  frame(ms) {
    if (this.choice !== 'auto' || this.settled) return
    const step = this.governor.push(ms)
    if (step === -2) this.#bottom()
    else if (step < 0) this.#down()
    else if (step > 0) this.#up()
  }

  get rung() {
    return this.ladder[this.index]
  }

  #start() {
    const dpr = globalThis.devicePixelRatio || 1
    this.governor.reset()
    this.settled = false
    this.ceiling = 0
    this.trial = null
    if (this.choice === 'auto') {
      this.ladder = ladderFor(dpr)
      // phones and small CPUs start in the middle and earn their way up
      this.index = this.lowPower ? this.ladder.findIndex((r) => r.level === 'medium') : 0
      if (this.software) this.index = this.ladder.length - 1
    } else {
      this.ladder = [{ level: this.choice, ratio: Math.min(dpr, MAX_RATIO[this.choice]) }]
      this.index = 0
    }
  }

  #down() {
    const ms = this.governor.lastMedian
    // Two steps down with nothing gained means the GPU is not the limit (a 30 Hz power-saving
    // cap, for example). Put the picture back and stop hunting.
    this.trial ??= { from: this.index, ms }
    if (this.index - this.trial.from >= 2 && ms > this.trial.ms * 0.92) {
      this.index = this.trial.from
      this.settled = true
      this.onChange(this)
      return
    }
    if (this.index >= this.ladder.length - 1) return
    this.ceiling = this.index + 1 // this rung was too slow; never climb back onto it
    this.index++
    this.onChange(this)
  }

  #bottom() {
    const last = this.ladder.length - 1
    if (this.index === last) return
    this.index = this.ceiling = last
    this.onChange(this)
  }

  #up() {
    this.trial = null
    if (this.index <= this.ceiling) return
    this.index--
    this.onChange(this)
  }
}
