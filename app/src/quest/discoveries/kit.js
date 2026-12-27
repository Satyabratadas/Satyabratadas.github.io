// What the six discoveries share: a place on a stone altar, pieces in the valley's own materials,
// lights that ease on and off, and moves that can be waited for.
import * as THREE from 'three'
import { carved, glowColor } from '../world.js'
import { worldUV } from '../textures.js'
import { damp } from '../../shared/motion.js'

export const easeOut = (k) => 1 - (1 - k) ** 3
export const easeBoth = (k) => k * k * (3 - 2 * k)
/** Overshoots a little and settles, like stone dropped into its seat. */
export const settle = (k) => 1 + 2.2 * (k - 1) ** 3 + 1.2 * (k - 1) ** 2

const UNLIT = new THREE.Color('#2a1d12')
const _v = new THREE.Vector3()
const _w = new THREE.Vector3()
const _c = new THREE.Color()

export class Table {
  /** `place` is {x, y, z, rot}: the middle of the altar's top. */
  constructor({ ctx, place, calm, sound, emit }) {
    Object.assign(this, { mat: ctx.mat, calm, sound, emit })
    this.group = new THREE.Group()
    this.group.position.set(place.x, place.y, place.z)
    this.group.rotation.y = place.rot
    this.group.updateMatrixWorld(true)
    this.glows = []
    this.moves = new Set()
  }

  mesh(geometry, material, parent = this.group) {
    const m = new THREE.Mesh(geometry, material)
    m.castShadow = m.receiveShadow = true
    parent.add(m)
    return m
  }

  box(w, h, d, material, parent) {
    return this.mesh(worldUV(new THREE.BoxGeometry(w, h, d), 1.4), material, parent)
  }

  drum(rTop, rBottom, h, material, parent, seg = 20) {
    return this.mesh(worldUV(new THREE.CylinderGeometry(rTop, rBottom, h, seg), 1.4), material, parent)
  }

  /** Lettering on a thin face, readable from the front in full sun as well as in shade. */
  plaque(lines, w, h, parent, { px = 220, bg = '#d8c6a4', ink } = {}) {
    const list = [].concat(lines).map((l) => (typeof l === 'string' ? { text: l } : l))
    const height = Math.round(px * h)
    const map = carved(list.map((l) => ({ size: Math.round((height * 0.62) / list.length), ...l })), { w: Math.round(px * w), h: height, border: false, bg, ink })
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map }))
    ;(parent ?? this.group).add(m)
    return m
  }

  /** Something that can glow. `to(level)` eases it on (1) or off (0). */
  glow(geometry, hex, k = 1, parent = this.group) {
    const mesh = new THREE.Mesh(geometry, new THREE.MeshBasicMaterial({ color: UNLIT }))
    parent.add(mesh)
    const g = { mesh, full: glowColor(hex, k), level: 0, want: 0, to: (level) => (g.want = level) }
    this.glows.push(g)
    return g
  }

  /** Runs `step(0..1)` for a while; resolves when it is over. Without motion it is over at once. */
  move(seconds, step) {
    return new Promise((resolve) => {
      const m = { t: 0, seconds: this.calm ? 0.001 : seconds, step, resolve }
      this.moves.add(m)
    })
  }

  wait(seconds) {
    return this.move(seconds, () => {})
  }

  /** Drop every running move. Whoever waited for one is simply never called back. */
  stop() {
    this.moves.clear()
  }

  update(dt) {
    for (const m of [...this.moves]) {
      m.t += dt
      const k = Math.min(1, m.t / m.seconds)
      m.step(k)
      if (k < 1) continue
      this.moves.delete(m)
      m.resolve()
    }
    for (const g of this.glows) {
      g.level = damp(g.level, g.want, 7, dt)
      g.mesh.material.color.lerpColors(UNLIT, g.full, g.level)
    }
  }

  /** Sparks from a point on the table (in the table's own space). */
  sparks(x, y, z, hex, n = 18, speed = 1.6) {
    _c.set(hex).multiplyScalar(5)
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2
      const out = speed * (0.3 + Math.random() * 0.7)
      _w.copy(this.group.localToWorld(_v.set(x, y, z)))
      this.emit(_w, _v.set(Math.cos(a) * out, 0.6 + Math.random() * speed, Math.sin(a) * out), _c, 0.5 + Math.random() * 0.6, 0.016 + Math.random() * 0.02, 2.4, 1.2)
    }
  }

  /** A short shake of the head: this was not the one. */
  async refuse(object) {
    this.sound.play('wrong')
    const x = object.position.x
    await this.move(0.42, (k) => (object.position.x = x + Math.sin(k * Math.PI * 5) * 0.05 * (1 - k)))
    object.position.x = x
  }
}
