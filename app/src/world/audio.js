// Fully synthesized sound — no audio files. Engine, ambience and SFX via Web Audio.

const NOTES = { C5: 523.25, E5: 659.25, G5: 783.99, B5: 987.77, C6: 1046.5, E6: 1318.5, A4: 440, D5: 587.33, F5: 698.46 }

export class Sound {
  constructor() {
    this.ctx = null
    this.muted = localStorage.getItem('sd_world_muted') === '1'
  }

  /** Must be called from a user gesture. */
  unlock() {
    if (this.ctx) {
      this.ctx.resume()
      return
    }
    const AC = window.AudioContext || window.webkitAudioContext
    if (!AC) return
    const ctx = (this.ctx = new AC())
    this.master = ctx.createGain()
    this.master.gain.value = this.muted ? 0 : 0.8
    const comp = ctx.createDynamicsCompressor()
    comp.threshold.value = -14
    comp.ratio.value = 4
    this.master.connect(comp).connect(ctx.destination)

    // shared reverb-ish delay bus
    this.fx = ctx.createGain()
    this.fx.gain.value = 1
    const delay = ctx.createDelay(1)
    delay.delayTime.value = 0.23
    const fb = ctx.createGain()
    fb.gain.value = 0.32
    const wet = ctx.createGain()
    wet.gain.value = 0.35
    const lp = ctx.createBiquadFilter()
    lp.type = 'lowpass'
    lp.frequency.value = 2600
    this.fx.connect(this.master)
    this.fx.connect(delay)
    delay.connect(lp).connect(fb).connect(delay)
    lp.connect(wet).connect(this.master)

    this.noiseBuf = this.#makeNoise()
    this.#buildEngine()
    this.#buildAmbience()
  }

  setMuted(m) {
    this.muted = m
    localStorage.setItem('sd_world_muted', m ? '1' : '0')
    if (this.master) this.master.gain.setTargetAtTime(m ? 0 : 0.8, this.ctx.currentTime, 0.05)
  }

  #makeNoise() {
    const len = this.ctx.sampleRate * 2
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate)
    const d = buf.getChannelData(0)
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1
    return buf
  }

  #noiseSource(loop = false) {
    const s = this.ctx.createBufferSource()
    s.buffer = this.noiseBuf
    s.loop = loop
    return s
  }

  #buildEngine() {
    const ctx = this.ctx
    const out = ctx.createGain()
    out.gain.value = 0
    const filter = ctx.createBiquadFilter()
    filter.type = 'lowpass'
    filter.frequency.value = 400
    filter.Q.value = 6
    const o1 = ctx.createOscillator()
    o1.type = 'sawtooth'
    const o2 = ctx.createOscillator()
    o2.type = 'square'
    const o2g = ctx.createGain()
    o2g.gain.value = 0.4
    const sub = ctx.createOscillator()
    sub.type = 'sine'
    const subg = ctx.createGain()
    subg.gain.value = 0.7
    o1.connect(filter)
    o2.connect(o2g).connect(filter)
    sub.connect(subg).connect(out)
    filter.connect(out)

    // boost whine
    const whine = ctx.createOscillator()
    whine.type = 'triangle'
    const whineG = ctx.createGain()
    whineG.gain.value = 0
    whine.connect(whineG).connect(out)

    // tyre / wind noise
    const n = this.#noiseSource(true)
    const nf = ctx.createBiquadFilter()
    nf.type = 'bandpass'
    nf.frequency.value = 700
    nf.Q.value = 0.6
    const ng = ctx.createGain()
    ng.gain.value = 0
    n.connect(nf).connect(ng).connect(this.master)

    out.connect(this.master)
    for (const o of [o1, o2, sub, whine]) o.start()
    n.start()
    // tyre squeal: two narrow bands of the same noise, silent until the tyres slide
    const squeal = ctx.createGain()
    squeal.gain.value = 0
    squeal.connect(this.master)
    const sq = [1150, 1720].map((freq) => {
      const f = ctx.createBiquadFilter()
      f.type = 'bandpass'
      f.frequency.value = freq
      f.Q.value = 14
      n.connect(f).connect(squeal)
      return f
    })
    this.engine = { squeal, sq, out, filter, o1, o2, sub, whine, whineG, ng, nf }
  }

  #buildAmbience() {
    const ctx = this.ctx
    const pad = ctx.createGain()
    pad.gain.value = 0
    pad.gain.setTargetAtTime(0.05, ctx.currentTime + 0.5, 2)
    const lp = ctx.createBiquadFilter()
    lp.type = 'lowpass'
    lp.frequency.value = 900
    ;[110, 164.81, 220, 277.18, 329.63].forEach((f, i) => {
      const o = ctx.createOscillator()
      o.type = i % 2 ? 'triangle' : 'sine'
      o.frequency.value = f
      o.detune.value = (Math.random() - 0.5) * 12
      const g = ctx.createGain()
      g.gain.value = 0.2
      const lfo = ctx.createOscillator()
      lfo.frequency.value = 0.05 + Math.random() * 0.1
      const lg = ctx.createGain()
      lg.gain.value = 0.15
      lfo.connect(lg).connect(g.gain)
      o.connect(g).connect(lp)
      o.start()
      lfo.start()
    })
    lp.connect(pad).connect(this.fx)

    const wind = this.#noiseSource(true)
    const wf = ctx.createBiquadFilter()
    wf.type = 'lowpass'
    wf.frequency.value = 380
    const wg = ctx.createGain()
    wg.gain.value = 0.035
    const wl = ctx.createOscillator()
    wl.frequency.value = 0.08
    const wlg = ctx.createGain()
    wlg.gain.value = 200
    wl.connect(wlg).connect(wf.frequency)
    wind.connect(wf).connect(wg).connect(this.master)
    wind.start()
    wl.start()
  }

  /** speed: m/s (signed), throttle 0..1, boost 0..1, revs 0..1 within the gear, skid 0..1 */
  updateEngine({ speed, throttle, boost, airborne, revs, skid }) {
    if (!this.ctx || !this.engine) return
    const e = this.engine
    const t = this.ctx.currentTime
    const s = Math.min(1, Math.abs(speed) / 34)
    const base = 44 + revs * 78 + s * 58 + throttle * 8
    e.o1.frequency.setTargetAtTime(base, t, 0.06)
    e.o2.frequency.setTargetAtTime(base * 1.005 * 2, t, 0.06)
    e.sub.frequency.setTargetAtTime(base / 2, t, 0.06)
    e.filter.frequency.setTargetAtTime(260 + s * 1100 + revs * 520 + throttle * 480, t, 0.08)
    e.out.gain.setTargetAtTime(0.05 + s * 0.08 + throttle * 0.05, t, 0.1)
    e.whine.frequency.setTargetAtTime(900 + s * 900, t, 0.1)
    e.whineG.gain.setTargetAtTime(boost * 0.05, t, 0.08)
    e.squeal.gain.setTargetAtTime(airborne ? 0 : skid * Math.min(1, s * 2.2) * 0.32, t, 0.06)
    e.sq[0].frequency.setTargetAtTime(1000 + s * 420, t, 0.1)
    e.sq[1].frequency.setTargetAtTime(1560 + s * 560, t, 0.1)
    e.ng.gain.setTargetAtTime(airborne ? 0.02 : s * 0.06, t, 0.1)
    e.nf.frequency.setTargetAtTime(500 + s * 1200, t, 0.1)
  }

  #tone(freq, { type = 'sine', start = 0, dur = 0.3, vol = 0.2, to = null, bus = this.fx } = {}) {
    const ctx = this.ctx
    const t = ctx.currentTime + start
    const o = ctx.createOscillator()
    o.type = type
    o.frequency.setValueAtTime(freq, t)
    if (to) o.frequency.exponentialRampToValueAtTime(to, t + dur)
    const g = ctx.createGain()
    g.gain.setValueAtTime(0.0001, t)
    g.gain.exponentialRampToValueAtTime(vol, t + 0.01)
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur)
    o.connect(g).connect(bus)
    o.start(t)
    o.stop(t + dur + 0.05)
  }

  #noise({ start = 0, dur = 0.3, vol = 0.3, type = 'lowpass', freq = 800, to = null, q = 1 } = {}) {
    const ctx = this.ctx
    const t = ctx.currentTime + start
    const s = this.#noiseSource()
    const f = ctx.createBiquadFilter()
    f.type = type
    f.Q.value = q
    f.frequency.setValueAtTime(freq, t)
    if (to) f.frequency.exponentialRampToValueAtTime(to, t + dur)
    const g = ctx.createGain()
    g.gain.setValueAtTime(vol, t)
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur)
    s.connect(f).connect(g).connect(this.master)
    s.start(t)
    s.stop(t + dur + 0.05)
  }

  play(name, intensity = 1) {
    if (!this.ctx || this.muted) return
    switch (name) {
      case 'shard':
        ;[NOTES.E5, NOTES.G5, NOTES.B5, NOTES.E6].forEach((f, i) => this.#tone(f, { start: i * 0.06, dur: 0.5, vol: 0.12, type: 'triangle' }))
        break
      case 'complete':
        ;[NOTES.C5, NOTES.E5, NOTES.G5, NOTES.C6, NOTES.E6].forEach((f, i) => this.#tone(f, { start: i * 0.11, dur: 1.2, vol: 0.13, type: 'triangle' }))
        break
      case 'pillars':
        this.#noise({ dur: 2.2, vol: 0.2, type: 'bandpass', freq: 160, to: 2600, q: 0.8 })
        this.#tone(65.4, { dur: 2.6, vol: 0.2, type: 'sawtooth', to: 130.8 })
        for (let i = 0; i < 5; i++) this.#tone(98, { start: i * 1.15, dur: 0.5, vol: 0.13, to: 49 }) // the pillars' beat
        break
      case 'gather':
        this.#noise({ dur: 2.8, vol: 0.12, type: 'bandpass', freq: 500, to: 3200, q: 1.2 })
        for (let i = 0; i < 12; i++) this.#tone([NOTES.C5, NOTES.E5, NOTES.G5, NOTES.B5][i % 4] * (i > 7 ? 2 : 1), { start: 0.3 + i * 0.2, dur: 0.6, vol: 0.05, type: 'triangle' })
        break
      case 'network':
        ;[0, 0.55, 1.1].forEach((start, i) => {
          this.#tone([NOTES.A4, NOTES.D5, NOTES.E5][i], { start, dur: 0.9, vol: 0.09, type: 'triangle' })
          for (let n = 0; n < 5; n++) this.#tone(NOTES.C6 * (1 + (n % 3) * 0.25), { start: start + n * 0.06, dur: 0.06, vol: 0.02, type: 'square' })
        })
        break
      case 'morph':
        this.#noise({ dur: 2.3, vol: 0.12, type: 'bandpass', freq: 300, to: 4200, q: 0.9 })
        this.#tone(NOTES.C5 / 2, { dur: 2.3, vol: 0.1, type: 'triangle', to: NOTES.C5 })
        break
      case 'initials':
        ;[NOTES.C5 / 2, NOTES.G5 / 2, NOTES.C5, NOTES.E5, NOTES.G5, NOTES.C6].forEach((f, i) => this.#tone(f, { start: i * 0.05, dur: 3, vol: 0.12 - i * 0.012, type: 'triangle' }))
        break
      case 'zone':
        this.#tone(NOTES.A4, { dur: 0.6, vol: 0.06 })
        this.#tone(NOTES.E5, { start: 0.05, dur: 0.7, vol: 0.05 })
        break
      case 'open':
        this.#tone(NOTES.D5, { dur: 0.18, vol: 0.08, type: 'triangle' })
        this.#tone(NOTES.A4 * 2, { start: 0.07, dur: 0.3, vol: 0.07, type: 'triangle' })
        break
      case 'close':
        this.#tone(NOTES.A4 * 2, { dur: 0.15, vol: 0.06, type: 'triangle', to: NOTES.D5 })
        break
      case 'jump':
        this.#tone(180, { dur: 0.25, vol: 0.12, type: 'square', to: 520, bus: this.master })
        break
      case 'land':
        this.#noise({ dur: 0.25, vol: 0.4 * intensity, freq: 260, to: 60 })
        this.#tone(70, { dur: 0.2, vol: 0.2 * intensity, to: 40, bus: this.master })
        break
      case 'hit':
        this.#noise({ dur: 0.18, vol: 0.5 * intensity, type: 'bandpass', freq: 900, to: 200, q: 2 })
        this.#tone(110, { dur: 0.15, vol: 0.18 * intensity, type: 'square', to: 55, bus: this.master })
        break
      case 'thud':
        this.#noise({ dur: 0.12, vol: 0.25 * intensity, freq: 500, to: 120 })
        break
      case 'teleport':
        this.#noise({ dur: 0.6, vol: 0.25, type: 'bandpass', freq: 300, to: 4000, q: 3 })
        this.#tone(220, { dur: 0.6, vol: 0.06, to: 1760 })
        break
      case 'whoosh':
        this.#noise({ dur: 2.2, vol: 0.22, type: 'bandpass', freq: 200, to: 1800, q: 1.5 })
        break
      case 'firework':
        this.#noise({ start: Math.random() * 0.1, dur: 0.9, vol: 0.35, freq: 1800, to: 120 })
        break
      case 'fall':
        this.#tone(600, { dur: 1.4, vol: 0.08, type: 'sawtooth', to: 60, bus: this.master })
        break
      case 'companion-talk':
        ;[NOTES.E5, NOTES.B5].forEach((f, i) => this.#tone(f, { start: i * 0.07, dur: 0.11, vol: 0.035, type: 'triangle', to: f * 1.06 }))
        break
      case 'companion-happy':
        ;[NOTES.B5, NOTES.E6].forEach((f, i) => this.#tone(f, { start: 0.1 + i * 0.08, dur: 0.16, vol: 0.045, type: 'triangle', to: f * 1.12 }))
        break
      case 'companion-cheer':
        ;[NOTES.G5, NOTES.C6, NOTES.B5, NOTES.E6].forEach((f, i) => this.#tone(f, { start: i * 0.12, dur: 0.2, vol: 0.05, type: 'triangle', to: f * 1.08 }))
        break
      case 'face':
        ;[NOTES.C5, NOTES.G5, NOTES.C6].forEach((f, i) => this.#tone(f, { start: i * 0.05, dur: 0.35, vol: 0.08 }))
        break
    }
  }
}
