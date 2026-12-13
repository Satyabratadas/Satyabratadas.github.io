// Synthesized soundscape and bundled Oracle narration for the quest.
import { ORACLE_CUES } from './narration.js'

export class QuestSound {
  constructor() {
    this.ctx = null
    this.muted = localStorage.getItem('sd_quest_muted') === '1'
    this.voice = null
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
    this.master.gain.value = this.muted ? 0 : 0.85
    const comp = ctx.createDynamicsCompressor()
    comp.threshold.value = -16
    comp.ratio.value = 4
    this.master.connect(comp).connect(ctx.destination)
    this.voiceBuffer = fetch(`${import.meta.env.BASE_URL}quest/oracle.mp3`)
      .then((response) => {
        if (!response.ok) throw new Error('Oracle audio unavailable')
        return response.arrayBuffer()
      })
      .then((data) => ctx.decodeAudioData(data))
      .catch(() => null)

    // shared echo bus
    this.fx = ctx.createGain()
    const delay = ctx.createDelay(1)
    delay.delayTime.value = 0.31
    const fb = ctx.createGain()
    fb.gain.value = 0.38
    const lp = ctx.createBiquadFilter()
    lp.type = 'lowpass'
    lp.frequency.value = 2200
    const wet = ctx.createGain()
    wet.gain.value = 0.4
    this.fx.connect(this.master)
    this.fx.connect(delay)
    delay.connect(lp).connect(fb).connect(delay)
    lp.connect(wet).connect(this.master)

    const len = ctx.sampleRate * 2
    this.noise = ctx.createBuffer(1, len, ctx.sampleRate)
    const d = this.noise.getChannelData(0)
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1
    this.#ambience()
  }

  setMuted(m) {
    this.muted = m
    localStorage.setItem('sd_quest_muted', m ? '1' : '0')
    if (this.master) this.master.gain.setTargetAtTime(m ? 0 : 0.85, this.ctx.currentTime, 0.05)
  }

  get speaking() {
    return Boolean(this.voice?.sources.size) && !this.muted
  }

  speak(ids) {
    this.stopVoice()
    if (!ids || !this.voiceBuffer) return
    const cues = (Array.isArray(ids) ? ids : [ids]).map((id) => ORACLE_CUES[id]).filter(Boolean)
    const line = { sources: new Set() }
    this.voice = line
    this.voiceBuffer.then((buffer) => {
      if (!buffer || this.voice !== line) return
      let when = this.ctx.currentTime
      for (const [offset, duration] of cues) {
        const source = this.ctx.createBufferSource()
        source.buffer = buffer
        source.connect(this.master)
        line.sources.add(source)
        source.onended = () => {
          source.disconnect()
          line.sources.delete(source)
          if (this.voice === line && !line.sources.size) this.voice = null
        }
        source.start(when, offset, duration)
        when += duration + 0.14
      }
    })
  }

  stopVoice() {
    this.voice?.sources.forEach((source) => source.stop())
    this.voice = null
  }

  #noiseSrc(loop = false) {
    const s = this.ctx.createBufferSource()
    s.buffer = this.noise
    s.loop = loop
    return s
  }

  #ambience() {
    const ctx = this.ctx
    // wind: band-passed noise whose level and colour drift slowly
    const wind = this.#noiseSrc(true)
    const bp = ctx.createBiquadFilter()
    bp.type = 'bandpass'
    bp.frequency.value = 420
    bp.Q.value = 0.6
    const wg = ctx.createGain()
    wg.gain.value = 0.05
    const lfo = ctx.createOscillator()
    lfo.frequency.value = 0.07
    const lfoAmt = ctx.createGain()
    lfoAmt.gain.value = 0.035
    lfo.connect(lfoAmt).connect(wg.gain)
    const lfo2 = ctx.createOscillator()
    lfo2.frequency.value = 0.05
    const lfo2Amt = ctx.createGain()
    lfo2Amt.gain.value = 180
    lfo2.connect(lfo2Amt).connect(bp.frequency)
    wind.connect(bp).connect(wg).connect(this.master)
    wind.start()
    lfo.start()
    lfo2.start()

    // drone: a soft open fifth with slow beating
    const pad = ctx.createGain()
    pad.gain.value = 0.022
    const plp = ctx.createBiquadFilter()
    plp.type = 'lowpass'
    plp.frequency.value = 700
    pad.connect(plp).connect(this.master)
    for (const [f, det] of [
      [110, -4],
      [110, 4],
      [164.81, 0],
      [220, 3],
      [329.63, -3],
    ]) {
      const o = ctx.createOscillator()
      o.type = f > 200 ? 'sine' : 'triangle'
      o.frequency.value = f
      o.detune.value = det
      const g = ctx.createGain()
      g.gain.value = f > 200 ? 0.5 : 1
      o.connect(g).connect(pad)
      o.start()
    }
    this.padGain = pad

    // occasional birdsong
    const chirp = () => {
      if (!this.muted) this.#bird()
      setTimeout(chirp, 2500 + Math.random() * 7000)
    }
    setTimeout(chirp, 3000)
  }

  #bird() {
    const ctx = this.ctx
    const t0 = ctx.currentTime
    const base = 2200 + Math.random() * 1600
    const n = 2 + Math.floor(Math.random() * 4)
    const pan = ctx.createStereoPanner ? ctx.createStereoPanner() : null
    if (pan) pan.pan.value = Math.random() * 1.6 - 0.8
    for (let i = 0; i < n; i++) {
      const t = t0 + i * (0.09 + Math.random() * 0.06)
      const o = ctx.createOscillator()
      o.type = 'sine'
      o.frequency.setValueAtTime(base, t)
      o.frequency.exponentialRampToValueAtTime(base * (1.3 + Math.random() * 0.5), t + 0.05)
      o.frequency.exponentialRampToValueAtTime(base * 0.8, t + 0.08)
      const g = ctx.createGain()
      g.gain.setValueAtTime(0, t)
      g.gain.linearRampToValueAtTime(0.025, t + 0.01)
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.09)
      o.connect(g)
      if (pan) g.connect(pan)
      else g.connect(this.fx)
      o.start(t)
      o.stop(t + 0.1)
    }
    if (pan) pan.connect(this.fx)
  }

  #tone(freq, { type = 'sine', t = 0, dur = 0.4, vol = 0.2, attack = 0.005, slide, bus } = {}) {
    const ctx = this.ctx
    const t0 = ctx.currentTime + t
    const o = ctx.createOscillator()
    o.type = type
    o.frequency.setValueAtTime(freq, t0)
    if (slide) o.frequency.exponentialRampToValueAtTime(slide, t0 + dur)
    const g = ctx.createGain()
    g.gain.setValueAtTime(0, t0)
    g.gain.linearRampToValueAtTime(vol, t0 + attack)
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur)
    o.connect(g).connect(bus ?? this.fx)
    o.start(t0)
    o.stop(t0 + dur + 0.05)
  }

  #hiss({ t = 0, dur = 0.3, vol = 0.2, type = 'bandpass', f0 = 800, f1, q = 1, bus } = {}) {
    const ctx = this.ctx
    const t0 = ctx.currentTime + t
    const s = this.#noiseSrc()
    const f = ctx.createBiquadFilter()
    f.type = type
    f.Q.value = q
    f.frequency.setValueAtTime(f0, t0)
    if (f1) f.frequency.exponentialRampToValueAtTime(f1, t0 + dur)
    const g = ctx.createGain()
    g.gain.setValueAtTime(0, t0)
    g.gain.linearRampToValueAtTime(vol, t0 + Math.min(0.03, dur * 0.3))
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur)
    s.connect(f).connect(g).connect(bus ?? this.master)
    s.start(t0, Math.random() * 1.5)
    s.stop(t0 + dur + 0.05)
  }

  play(name, k = 1) {
    if (!this.ctx || this.muted) return
    switch (name) {
      case 'step':
        this.#hiss({ dur: 0.07, vol: 0.07 * k, type: 'lowpass', f0: 900 + Math.random() * 400, q: 0.7 })
        this.#tone(70 + Math.random() * 20, { dur: 0.06, vol: 0.06 * k, bus: this.master })
        break
      case 'splash':
        this.#hiss({ dur: 0.22, vol: 0.09 * k, type: 'highpass', f0: 1500, q: 0.5 })
        break
      case 'jump':
        this.#hiss({ dur: 0.18, vol: 0.06, f0: 500, f1: 1400, q: 0.8 })
        break
      case 'land':
        this.#tone(110, { dur: 0.18, vol: 0.18 * k, slide: 45, bus: this.master })
        this.#hiss({ dur: 0.12, vol: 0.1 * k, type: 'lowpass', f0: 700 })
        break
      case 'relic':
        ;[0, 0.07, 0.14, 0.22].forEach((t, i) => this.#tone([880, 1108.7, 1318.5, 1760][i], { type: 'triangle', t, dur: 0.6, vol: 0.09 }))
        break
      case 'flame':
        // temple gong + whoosh of ignition
        for (const [f, v] of [
          [98, 0.22],
          [196.5, 0.12],
          [262, 0.07],
          [391, 0.05],
          [523, 0.03],
        ])
          this.#tone(f, { dur: 3.2, vol: v, attack: 0.01, bus: this.fx })
        this.#hiss({ dur: 1.1, vol: 0.12, f0: 300, f1: 2500, q: 0.7 })
        break
      case 'open':
        this.#hiss({ dur: 0.35, vol: 0.08, f0: 2500, f1: 900, q: 1.2 })
        this.#tone(587.3, { type: 'triangle', dur: 0.5, vol: 0.05, t: 0.04 })
        break
      case 'close':
        this.#hiss({ dur: 0.25, vol: 0.06, f0: 900, f1: 2200, q: 1.2 })
        break
      case 'talk':
        this.#tone(330 + Math.random() * 120, { type: 'sine', dur: 0.05, vol: 0.025 })
        break
      case 'near':
        this.#tone(784, { type: 'sine', dur: 0.35, vol: 0.04 })
        this.#tone(1174.7, { type: 'sine', dur: 0.45, vol: 0.03, t: 0.06 })
        break
      case 'whoosh':
        this.#hiss({ dur: 2.4, vol: 0.12, f0: 200, f1: 1800, q: 0.6 })
        this.#tone(55, { dur: 4, vol: 0.18, attack: 1.2, bus: this.master })
        break
      case 'travel':
        this.#hiss({ dur: 0.7, vol: 0.1, f0: 3000, f1: 400, q: 0.9 })
        ;[0, 0.08, 0.16].forEach((t, i) => this.#tone([659.3, 987.8, 1318.5][i], { type: 'sine', t, dur: 0.7, vol: 0.05 }))
        break
      case 'complete':
        ;[220, 277.2, 329.6, 440, 554.4, 659.3].forEach((f, i) => this.#tone(f, { type: 'triangle', t: i * 0.12, dur: 3.5, vol: 0.07, attack: 0.08 }))
        this.play('flame')
        break
    }
  }
}
