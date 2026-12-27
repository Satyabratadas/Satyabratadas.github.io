// The end of the Game: twelve pillars rise together, the shards climb out of them, meet high over
// the island as a neural network, and the network settles into the initials S and D.
import * as THREE from 'three'
import { clamp, damp, smoothstep } from '../../shared/motion.js'
import { Sequence } from '../../shared/sequence.js'
import { Flight } from '../../shared/flight.js'
import { Constellation } from './shards.js'
import { Pillars } from './pillars.js'
import { Reward } from './reward.js'

const HEIGHT = 27 // metres above the island
const BEAT = 1.15 // seconds
const LINK = 6.3 // the network is connected
const MORPH = 8.7 // and becomes the initials
const FORMED = 11
const END = 12.6

export class Completion {
  constructor({ scene, camera, shards, sound, particles, calm, icon, actions }) {
    Object.assign(this, { camera, sound, particles, calm })
    this.pillars = new Pillars(shards)
    this.shards = new Constellation(shards, HEIGHT)
    this.group = new THREE.Group()
    this.group.add(this.pillars.group, this.shards.group)
    this.reward = new Reward({ icon, ...actions })
    this.standing = false
    this.time = 0
    this.view = { angle: 0, far: 34, drop: 0.2 }
    this.scene = scene
    this.pillars.set(1, 1, 1, 0) // everything in place, so that it can be compiled
    this.shards.pose({ rise: 1, gather: 1, draw: 1, morph: 0.5 }, 0)
  }

  /** `cam(eye, target)` places the camera, `from` is the view it starts from. */
  sequence({ cam, from, formed, done }) {
    const V = (x, y, z) => new THREE.Vector3(x, y, z)
    const start = Math.atan2(from.eye.x, from.eye.z)
    const orbit = (turn, far, y) => V(Math.sin(start + turn) * far, y, Math.cos(start + turn) * far)
    const { camera, pillars, shards, sound, particles } = this
    // narrow screens step back until both letters fit
    const across = 2 * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) * camera.aspect
    const upright = camera.aspect < 0.8 // the words take more of an upright screen
    this.view = { angle: start + 2, far: Math.max(33, 17 / across), drop: upright ? 0.29 : 0.2 }
    const flight = new Flight([
      [0, from.eye, from.target],
      [2.7, orbit(0.35, 82, 50), V(0, 6, 0)],
      [5.6, orbit(1.15, 66, 38), V(0, 15, 0)],
      [8.4, orbit(1.8, this.view.far + 12, 29), V(0, 24, 0)],
      [END, ...this.#stand(0)],
    ])
    this.standing = false
    shards.group.rotation.y = this.view.angle
    shards.uniforms.uGlow.value = 1
    const cue = (name) => (skipped) => !skipped && sound.play(name)
    const spark = (n, speed) => (skipped) => {
      if (skipped) return
      for (let i = 0; i < shards.sites.length; i++) particles.burst(shards.where(i, _p), i % 2 ? '#67e8f9' : '#f0abfc', n, speed)
    }
    return new Sequence({
      duration: END,
      cues: [
        [0.15, cue('pillars')],
        [2.3, spark(9, 6)],
        [3.4, cue('gather')],
        [LINK, cue('network')],
        [MORPH, cue('morph')],
        [FORMED, (skipped) => {
          sound.play('initials')
          spark(16, 9)(skipped)
          formed()
        }],
      ],
      update: (t) => {
        flight.at(t, _eye, _look)
        cam(_eye, _look)
        const beat = Math.exp(-((t % BEAT) / BEAT) * 3.4)
        pillars.set(smoothstep(0.2, 2.1, t), smoothstep(0.1, 0.8, t) * (1 - smoothstep(6.4, 8.6, t)), beat, t)
        shards.pose({
          rise: smoothstep(1.4, 3.6, t),
          gather: clamp((t - 3.3) / 3, 0, 1),
          draw: clamp((t - LINK) / 1.7, 0, 1),
          morph: clamp((t - MORPH) / (FORMED - MORPH), 0, 1),
        }, t)
        shards.uniforms.uGlow.value = 1 + 1.2 * Math.exp(-Math.abs(t - FORMED) * 3)
        this.time = t
      },
      done: (skipped) => {
        this.restore()
        done(skipped)
      },
    })
  }

  /** The closing view: the initials in the upper half of the picture, the words below them. */
  #stand(sway) {
    const { angle, far, drop } = this.view
    const a = angle + sway
    return [new THREE.Vector3(Math.sin(a) * far, HEIGHT - 4, Math.cos(a) * far), new THREE.Vector3(0, HEIGHT - far * drop, 0)]
  }

  /** Keep the closing view alive behind the dialog. */
  hold(cam) {
    const [eye, look] = this.#stand(this.calm ? 0 : Math.sin(this.time * 0.22) * 0.05)
    cam(eye, look)
  }

  /** The initials as they stay over the island. */
  restore() {
    this.standing = true
    this.pillars.set(1, 0, 0, 0)
    this.shards.pose({ rise: 1, gather: 1, draw: 1, morph: 1 }, this.time)
  }

  hide() {
    this.standing = false
    this.pillars.set(0, 0, 0, 0)
    this.shards.pose({ rise: 0, gather: 0, draw: 0, morph: 0 }, 0)
  }

  /** `facing` is false while the closing view is held still. */
  update(dt, facing) {
    if (!this.standing) return
    if (!this.calm) this.time += dt
    this.shards.pose({ rise: 1, gather: 1, draw: 1, morph: 1 }, this.time)
    const { group, uniforms } = this.shards
    uniforms.uGlow.value = damp(uniforms.uGlow.value, facing ? 0.7 : 1, 1.5, dt)
    if (!facing) return
    // wherever the visitor drives, the letters read the right way round
    const want = Math.atan2(this.camera.position.x, this.camera.position.z) - group.rotation.y
    group.rotation.y += Math.atan2(Math.sin(want), Math.cos(want)) * (1 - Math.exp(-1.6 * dt))
  }
}

const _p = new THREE.Vector3()
const _eye = new THREE.Vector3()
const _look = new THREE.Vector3()
