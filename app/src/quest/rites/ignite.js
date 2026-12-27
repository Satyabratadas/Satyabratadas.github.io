// How a sacred flame wakes: the carvings light one after another toward the brazier, stone dust
// falls, gold gathers, the fire catches, and its energy runs down the road to the obelisk.
import * as THREE from 'three'
import { Rate, clamp, smoothstep } from '../../shared/motion.js'
import { Sequence } from '../../shared/sequence.js'
import { SITES } from '../world.js'

const CATCH = 1.75 // the temple's flame lights
const LEAVE = 2.15 // the energy sets off
const CUT = 2.8 // the picture changes to the plaza
const REACH = 4.15 // the energy is at the obelisk
const END = 5.3
const PLAZA_AT = 0.83 // how far down the road the plaza's brazier stands

/** Camera moves in each temple's own space: from [eye, target] to [eye, target]. */
const SHOTS = {
  about: [[9.2, 2.5, 18.6], [3.0, 2.8, 8], [7.6, 2.4, 16.6], [3.4, 2.5, 9]],
  experience: [[-1.8, 2.7, 23.5], [-3.2, 3.9, 12], [-3.0, 2.6, 21.4], [-4.4, 3.2, 12.5]],
  projects: [[-0.4, 3.4, 24.4], [-2.2, 3.8, 13], [-1.6, 3.2, 22], [-3.1, 3.0, 13.5]],
  hackathons: [[5.5, 4.6, 28], [0, 5.4, 4], [3.1, 11.4, 9.8], [-0.2, 9.8, -1]],
  skills: [[8.4, 3.0, 18.8], [1.4, 3.2, 6], [7.0, 2.5, 17.0], [2.2, 2.6, 8]],
  contact: [[9.5, 6, 19.5], [0, 6.8, 0], [6, 19.6, 12], [0, 18.2, 0]],
}

const GOLD = new THREE.Color('#ffb84d').multiplyScalar(5)
const PALE = new THREE.Color('#ffe3a8').multiplyScalar(6)
const EMBER = new THREE.Color('#ff7a26').multiplyScalar(5)

const _p = new THREE.Vector3()
const _q = new THREE.Vector3()
const _v = new THREE.Vector3()
const _look = new THREE.Vector3()
const rnd = (k) => (Math.random() - 0.5) * k

/**
 * Returns the sequence. `cam(eye, target)` places the camera; `focus` is where shadows and lights
 * should be while it plays; `emit` is the page's particle pool.
 */
export function flameRite({ id, ctx, inscriptions, nature, sound, emit, cam, focus, onPlaza, done }) {
  const site = SITES.findIndex((s) => s.id === id)
  const s = SITES[site]
  const temple = ctx.templeFlames[id]
  const plaza = ctx.plazaFlames[id]
  const place = new THREE.Matrix4().makeRotationY(s.rot).setPosition(s.x, 0, s.z)
  const shot = SHOTS[id].map((p) => new THREE.Vector3(...p).applyMatrix4(place))
  const side = new THREE.Vector3(-s.dir.z, 0, s.dir.x)
  const fire = temple.group.getWorldPosition(new THREE.Vector3())
  const hearth = plaza.group.getWorldPosition(new THREE.Vector3())
  const roadStart = inscriptions.along(id, 0, new THREE.Vector3())
  const plazaEye = new THREE.Vector3(s.dir.x * 3.4, 2.7, s.dir.z * 3.4).addScaledVector(side, 1.9)
  const plazaLook = new THREE.Vector3(s.dir.x * 11, 1.5, s.dir.z * 11)
  const glints = new Rate()
  const trail = new Rate()
  const gather = new Rate()

  function catchFire(f, at, n) {
    f.setLit(true)
    f.flare(1)
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2
      const out = 1.2 + Math.random() * 3.4
      _p.set(at.x + Math.cos(a) * 0.25, at.y + 0.5, at.z + Math.sin(a) * 0.25)
      _v.set(Math.cos(a) * out, 2.2 + Math.random() * 4.6, Math.sin(a) * out)
      emit(_p, _v, i % 3 ? EMBER : PALE, 0.7 + Math.random() * 1.1, 0.03 + Math.random() * 0.045, 5, 1.1)
    }
    nature.rubble(_p.copy(at).setY(at.y - 1.2), 9, 1.1)
  }

  const crumble = (k) => (skipped) => {
    if (!skipped && inscriptions.atFront(site, k, _q)) nature.rubble(_q, 6, 0.5)
  }

  return new Sequence({
    duration: END,
    cues: [
      [0.05, (skipped) => !skipped && sound.play('carve')],
      [0.4, crumble(0.2)],
      [0.75, crumble(0.4)],
      [1.05, crumble(0.65)],
      [1.35, crumble(0.85)],
      [CATCH, (skipped) => {
        catchFire(temple, fire, skipped ? 14 : 60)
        sound.play('flame')
      }],
      [LEAVE, (skipped) => !skipped && sound.play('surge')],
      [LEAVE + (REACH - LEAVE) * PLAZA_AT ** (1 / 1.5), (skipped) => {
        catchFire(plaza, hearth, skipped ? 14 : 44)
        if (!skipped) sound.play('kindle')
        onPlaza()
      }],
    ],
    update(t, dt) {
      const fill = smoothstep(0.1, CATCH, t)
      const run = clamp((t - LEAVE) / (REACH - LEAVE), 0, 1) ** 1.5
      inscriptions.fill[site] = fill
      inscriptions.road[site] = run
      if (t < CUT) {
        const k = smoothstep(0, CUT + 0.3, t)
        cam(_p.lerpVectors(shot[0], shot[2], k), _look.lerpVectors(shot[1], shot[3], k))
        focus.copy(fire)
      } else {
        const k = smoothstep(CUT - 0.8, END, t)
        cam(_p.copy(plazaEye).addScaledVector(s.dir, 1.1 - k * 0.9).setY(2.3 + k * 0.7), plazaLook)
        focus.set(s.dir.x * 14, 0, s.dir.z * 14)
      }
      if (!dt) return
      // gold loosens where the light passes, and is drawn to the brazier just before it catches
      for (let n = glints.take(fill > 0 && fill < 1 ? 70 : 0, dt); n > 0; n--) {
        if (!inscriptions.atFront(site, fill, _q)) continue
        _v.subVectors(fire, _q).multiplyScalar(0.12).add(_p.set(rnd(0.5), 0.5 + Math.random() * 0.9, rnd(0.5)))
        emit(_q, _v, GOLD, 0.9 + Math.random() * 0.9, 0.022 + Math.random() * 0.03, -0.25, 0.5)
      }
      for (let n = gather.take(t > CATCH - 0.65 && t < CATCH - 0.05 ? 110 : 0, dt); n > 0; n--) {
        const a = Math.random() * Math.PI * 2
        const far = 1.6 + Math.random() * 1.2
        _q.set(fire.x + Math.cos(a) * far, fire.y + 0.2 + Math.random() * 1.9, fire.z + Math.sin(a) * far)
        _v.subVectors(fire, _q).setY(fire.y + 0.45 - _q.y).multiplyScalar(2.3)
        emit(_q, _v, PALE, 0.42, 0.026 + Math.random() * 0.02, 0, 0.2)
      }
      // it leaps from the flame to the road, then runs
      const leap = clamp((t - CATCH - 0.12) / (LEAVE - CATCH), 0, 1)
      const running = run > 0 && run < 1
      for (let n = trail.take(running || (leap > 0 && leap < 1) ? 190 : 0, dt, 12); n > 0; n--) {
        if (running) inscriptions.along(id, run - Math.random() * 0.02, _q)
        else {
          _q.lerpVectors(fire, roadStart, leap)
          _q.y += Math.sin(leap * Math.PI) * 1.6 + 0.4 * (1 - leap)
        }
        _q.x += rnd(0.5)
        _q.z += rnd(0.5)
        emit(_q, _v.set(rnd(1.2), 0.6 + Math.random() * 1.8, rnd(1.2)), n % 3 ? GOLD : PALE, 0.4 + Math.random() * 0.7, 0.028 + Math.random() * 0.036, 1.4, 0.8)
      }
    },
    done(skipped) {
      inscriptions.restore(site)
      done(skipped)
    },
  })
}
