// What happens once all six flames burn: the carvings wake together, gold leaps from temple to
// temple, circuits spread through the stone, evening turns to dusk and a portal climbs out of the
// plaza. Every step is a function of time, so it can be skipped, replayed, or restored at once.
import * as THREE from 'three'
import { EDUCATION, EXPERIENCE } from '../../world/data.js'
import { Rate, clamp, damp, smoothstep } from '../../shared/motion.js'
import { Sequence } from '../../shared/sequence.js'
import { Flight } from '../../shared/flight.js'
import { SITES } from '../world.js'
import { weather } from '../nature/weather.js'
import { Arcs } from './arcs.js'
import { Mood } from './mood.js'
import { PLACE, Portal } from './portal.js'
import { journey } from './journey.js'
import './passage.css'

const HOP = 3.4 // the light leaves the first temple
const STRIDE = 1.2 // seconds from one temple to the next
const WAVE = HOP + STRIDE * SITES.length // the obelisk answers
const RISE = WAVE + 2.3
const OPEN = RISE + 3.1
const END = OPEN + 3.2
const EVERYWHERE = 400 // metres: past the last stone of the valley
const DUSK_AFTER = 0.55 // the light settles here once the visitor walks on

const GOLD = new THREE.Color('#ffb84d').multiplyScalar(5)
const PALE = new THREE.Color('#ffe3a8').multiplyScalar(6)
const NEON = [new THREE.Color('#5fd8ff').multiplyScalar(5), new THREE.Color('#b58cff').multiplyScalar(5)]

/** Where the visitor stands when the portal opens, clear of the obelisk behind them. */
const STAND = { x: 2, z: -7.2 }

export class Passage {
  constructor({ ctx, scene, camera, sun, sky, inscriptions, nature, sound, emit, calm }) {
    Object.assign(this, { ctx, scene, camera, inscriptions, nature, sound, emit, calm })
    this.steps = journey(EDUCATION, EXPERIENCE)
    this.mood = new Mood({ sun, sky, scene })
    this.arcs = new Arcs(ctx.templeFlames)
    this.portal = new Portal({ mat: ctx.mat, strip: inscriptions.uniforms.uStrip.value, calm })
    for (const s of this.portal.solids) ctx.collider.add(s)
    this.portal.rise(1) // so everything can be compiled in place
    for (const s of this.portal.solids) s.y1 = -9
    this.group = new THREE.Group()
    this.group.add(this.arcs.mesh, this.portal.group)
    /** Things ambient occlusion should not see. */
    this.effects = [this.arcs.mesh, this.portal.pane, this.portal.marks]
    this.restless = new Rate()
    this.trail = new Rate()
    this.dust = new Rate()
    this.standing = false
    this.dusk = 0
  }

  get open() {
    return this.portal.open > 0.9
  }

  get place() {
    return PLACE
  }

  get stand() {
    return STAND
  }

  get facing() {
    return Math.atan2(PLACE.x - STAND.x, PLACE.z - STAND.z)
  }

  /** The lines that go over the picture. */
  captions() {
    return `
      <ol class="journey" style="--n:${this.steps.length}">${this.steps.map((s) => `<li><b>${s.year}</b><span>${s.theme}</span><small>${s.where}</small></li>`).join('')}</ol>
      <p class="journey-end">The way to the island of light is open.</p>`
  }

  /** `cam(eye, target)` places the camera, `rest` is the hero's own view, which the flight ends on. */
  finale({ cam, rest, focus, captions, done }) {
    const V = (x, y, z) => new THREE.Vector3(x, y, z)
    const gate = V(PLACE.x, PLACE.y, PLACE.z)
    const flight = new Flight([
      [0, V(6.8, 2.2, 9.6), V(0, 5, 0)],
      [2.6, V(10.5, 3.6, 14), V(0, 8.6, 0)],
      [5.4, V(16, 33, 66), V(0, 4, 0)],
      [8.2, V(-46, 41, 48), V(0, 1, 0)],
      [WAVE + 0.6, V(-54, 30, 2), V(2, 1, -3)],
      [RISE + 0.9, V(-13, 8.5, 6), gate.clone().setY(1.6)],
      [OPEN - 0.3, V(-4.6, 3.1, -3), gate.clone()],
      [END, rest.eye, rest.target],
    ])
    const { inscriptions, arcs, portal, nature, sound, emit } = this
    const cue = (name) => (skipped) => !skipped && sound.play(name)
    this.#begin()
    return new Sequence({
      duration: END,
      cues: [
        [0.1, cue('awaken')],
        ...SITES.flatMap((_, i) => [
          [HOP + STRIDE * i, cue('leap')],
          [HOP + STRIDE * (i + 0.8), () => captions.querySelectorAll('.journey li')[i]?.classList.add('on')],
        ]),
        [WAVE, cue('circuits')],
        [WAVE + 2.4, () => captions.querySelector('.journey')?.classList.add('gone')],
        [RISE, cue('rumble')],
        [OPEN, cue('portal')],
        [OPEN + 0.5, () => captions.querySelector('.journey-end')?.classList.add('on')],
      ],
      update: (t, dt) => {
        flight.at(t, _eye, _look)
        cam(_eye, _look)
        // the shadow map is only large enough for one place: the plaza, in every shot that is close
        focus.set(0, 0, t > RISE ? -5 : 0)

        // 1. every carving in the valley, then every road
        const wake = smoothstep(0.2, 3, t)
        inscriptions.fill.fill(wake)
        inscriptions.road.fill(smoothstep(1.2, 4.2, t))
        this.ctx.obelisk.uBeam.value = smoothstep(1.6, 3.4, t)

        // 2. gold from temple to temple
        arcs.mesh.visible = t > HOP && t < WAVE + 1.6
        SITES.forEach((_, i) => (arcs.head[i] = clamp((t - HOP) / STRIDE - i, 0, 1) + Math.max(0, (t - HOP) / STRIDE - i - 1) * 0.4))
        const hop = Math.floor((t - HOP) / STRIDE)
        if (dt && hop >= 0 && hop < SITES.length) {
          for (let n = this.trail.take(150, dt); n > 0; n--) {
            arcs.point(hop, clamp(arcs.head[hop] - Math.random() * 0.05, 0, 1), _p)
            emit(_p, _v.set(rnd(3), rnd(3), rnd(3)), n % 3 ? GOLD : PALE, 0.7 + Math.random() * 0.9, 0.1 + Math.random() * 0.14, 1.5, 0.6)
          }
        }

        // 3. circuits spread through the stone from the obelisk, 4. and the light turns with them
        weather.uCircuit.value = t < WAVE ? 0 : 1.5 + ((t - WAVE) / 3.4) ** 1.8 * 125
        this.mood.set(smoothstep(WAVE - 0.6, OPEN - 0.4, t))

        // 5. the portal
        const climb = clamp((t - RISE) / (OPEN - RISE - 0.1), 0, 1)
        portal.rise(climb)
        const burst = t < OPEN ? 0 : Math.exp(-(t - OPEN) * 2.6)
        portal.shine(smoothstep(OPEN - 1, OPEN, t), 1 - (1 - clamp((t - OPEN) / 1.3, 0, 1)) ** 3, burst)
        if (dt && climb > 0 && climb < 0.95) {
          for (let n = this.dust.take(9, dt); n > 0; n--) nature.rubble(_p.set(PLACE.x + rnd(2), 0.35, PLACE.z + rnd(1.2)), 2, 0.6)
        }
        if (dt && burst > 0.2) this.#spill(260 * burst, dt)
      },
      done: (skipped) => {
        this.restore()
        done(skipped)
      },
    })
  }

  #begin() {
    this.standing = false
    this.ctx.obelisk.beam.visible = true
  }

  /** The valley as it stays once the quest is complete. */
  restore() {
    this.standing = true
    this.dusk = DUSK_AFTER
    this.ctx.obelisk.beam.visible = true
    this.arcs.mesh.visible = false
    SITES.forEach((_, i) => this.inscriptions.restore(i))
    weather.uCircuit.value = EVERYWHERE
    if (this.mood.value === 0) this.mood.set(DUSK_AFTER)
    this.portal.rise(1)
    this.portal.shine(1, 1, 0)
  }

  /** Back to the golden evening, with no portal. */
  forget() {
    this.standing = false
    this.dusk = 0
    this.mood.set(0)
    this.arcs.mesh.visible = false
    this.ctx.obelisk.beam.visible = false
    weather.uCircuit.value = 0
    this.portal.rise(0)
    this.portal.shine(0, 0, 0)
  }

  /** The last steps through it. */
  leave({ from, cam, done }) {
    const V = (x, y, z) => new THREE.Vector3(x, y, z)
    const out = V(Math.sin(PLACE.rot), 0, Math.cos(PLACE.rot))
    const gate = V(PLACE.x, PLACE.y - 0.1, PLACE.z)
    const flight = new Flight([
      [0, from.eye, from.target],
      [0.75, gate.clone().addScaledVector(out, 2.6), gate.clone().addScaledVector(out, -3)],
      [1.25, gate.clone().addScaledVector(out, 0.35), gate.clone().addScaledVector(out, -6)],
    ])
    this.sound.play('pass')
    return new Sequence({
      duration: 1.25,
      update: (t) => {
        flight.at(t, _eye, _look)
        cam(_eye, _look)
        this.portal.shine(1, 1, smoothstep(0.4, 1.25, t))
      },
      done,
    })
  }

  update(dt) {
    this.portal.look(this.camera)
    if (!this.standing) return
    if (this.mood.value !== this.dusk) {
      const next = damp(this.mood.value, this.dusk, 0.5, dt)
      this.mood.set(Math.abs(next - this.dusk) < 0.002 ? this.dusk : next)
    }
    if (!this.calm) this.#spill(7, dt)
  }

  /** Sparks from the other side. */
  #spill(rate, dt) {
    for (let n = this.restless.take(rate, dt); n > 0; n--) {
      const a = Math.random() * Math.PI * 2
      const r = Math.sqrt(Math.random()) * 2.1
      const side = Math.random() < 0.8 ? 1 : -1
      _p.set(Math.cos(a) * r, Math.sin(a) * r, 0.1 * side).applyMatrix4(this.portal.group.matrixWorld)
      _v.set(rnd(0.8), 0.2 + Math.random() * 0.7, side * (0.6 + Math.random() * (rate > 20 ? 5 : 1.2))).transformDirection(this.portal.group.matrixWorld)
      _v.multiplyScalar(0.6 + Math.random() * (rate > 20 ? 5 : 1))
      this.emit(_p, _v, NEON[n % 2], 1 + Math.random() * 1.4, 0.02 + Math.random() * 0.035, -0.1, 0.9)
    }
  }
}

const rnd = (k) => (Math.random() - 0.5) * 2 * k
const _eye = new THREE.Vector3()
const _look = new THREE.Vector3()
const _p = new THREE.Vector3()
const _v = new THREE.Vector3()
