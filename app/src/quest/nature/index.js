// The living side of the valley, in one place: it moves the weather on, reacts to the visitor's
// steps and tells the sound what can be heard from where they stand.
import * as THREE from 'three'
import { rng } from '../../shared/rng.js'
import { Rate } from '../../shared/motion.js'
import { gustAt, updateWeather, weather } from './weather.js'
import { Motes } from './motes.js'
import { Puffs } from './puffs.js'
import { Footprints } from './tracks.js'
import { Wildlife } from './wildlife.js'
import { MIRROR_LAYER } from './water.js'

const DUST = new THREE.Color('#cbb084')
const MIST = new THREE.Color('#e9eef0')
const SPRAY = new THREE.Color('#dff3f7')
const STONE = new THREE.Color('#bfae92')

export class Nature {
  /** `ctx` is the finished valley from world.js. */
  constructor({ ctx, scene, camera, sun, sound, calm, lowPower }) {
    Object.assign(this, { ctx, scene, camera, sun, sound, calm })
    const rand = rng(2026)
    weather.uWind.value = calm ? 0.35 : 1
    this.motes = new Motes(lowPower ? 420 : 1100, rand)
    this.puffs = new Puffs(lowPower ? 220 : 420)
    this.prints = new Footprints(weather.uTime)
    this.wildlife = new Wildlife({ flowers: ctx.flowers, roosts: ctx.roosts, rand, calm })
    scene.add(this.motes.mesh, this.puffs.mesh, this.prints.mesh, this.wildlife.group)
    /** Things ambient occlusion should not see. */
    this.effects = [this.motes.mesh, this.puffs.mesh, this.prints.mesh, this.wildlife.group, ctx.pond.mesh, ctx.falls.run, ctx.falls.falling]
    this.spray = new Rate()
    this.mist = new Rate()
    this.wake = new Rate()
    this.wet = 0
    this.heard = 0
    this.frustum = new THREE.Frustum()
    this.#chooseMirrored()
  }

  /** Only what stands around the pond, plus sky and hills, is worth drawing twice. */
  #chooseMirrored() {
    const { centre, radius } = this.ctx.pond
    const s = new THREE.Sphere()
    const near = (o) => {
      if (o.isInstancedMesh) {
        if (!o.boundingSphere) o.computeBoundingSphere()
        s.copy(o.boundingSphere)
      } else {
        if (!o.geometry.boundingSphere) o.geometry.computeBoundingSphere()
        s.copy(o.geometry.boundingSphere).applyMatrix4(o.matrixWorld)
      }
      return Math.hypot(s.center.x - centre.x, s.center.z - centre.z) - s.radius < radius + 24
    }
    const hidden = new Set([...this.effects, ...this.ctx.grass.chunks])
    this.scene.updateMatrixWorld(true)
    this.scene.traverse((o) => {
      if (o.isLight) o.layers.enable(MIRROR_LAYER)
      if (!o.isMesh || hidden.has(o) || o.material.transparent) return
      if (o === this.ctx.terrain || o === this.ctx.sky || near(o)) o.layers.enable(MIRROR_LAYER)
    })
    for (const o of [this.ctx.falls.falling, this.wildlife.birds]) o.layers.enable(MIRROR_LAYER)
  }

  /** Let `object` show up in the pond's reflection. */
  mirror(object) {
    object.traverse((o) => o.isMesh && !o.material.transparent && o.layers.enable(MIRROR_LAYER))
  }

  /** The pond needs its mirror image before the frame itself is drawn. */
  beforeRender(renderer) {
    // a new shadow size starts without a map, and the mirror image does not draw one
    if (!this.sun.shadow.map) return
    this.camera.updateMatrixWorld()
    this.frustum.setFromProjectionMatrix(_m.multiplyMatrices(this.camera.projectionMatrix, this.camera.matrixWorldInverse))
    this.ctx.pond.reflect(renderer, this.scene, this.camera, this.frustum)
  }

  /** `s` is one preset from main.js; sizes are the drawing buffer's, in pixels. */
  setQuality(s, width, height) {
    this.amount = s.life
    this.motes.setAmount(s.motes)
    this.wildlife.setAmount(s.life)
    this.motes.setScale(height, this.camera.fov)
    this.puffs.setScale(height, this.camera.fov)
    this.ctx.pond.setMirror(s.mirror, width, height)
  }

  update(t, dt, hero) {
    updateWeather(t, dt, hero.pos)
    this.puffs.update(t)
    this.wet = Math.max(0, this.wet - dt / 9)
    if (hero.wading || hero.swimming) this.wet = 1
    const flown = this.wildlife.update(t, dt, hero.pos, hero.speed)
    if (flown) this.sound.play('wings', Math.min(1, flown / 6))
    if (hero.swimming && this.wake.take(0.8 + hero.speed * 1.4, dt)) this.ctx.pond.ripple(hero.pos.x, hero.pos.z, 0.07 + hero.speed * 0.05, t)
    this.#falls(t, dt)
    this.#listen(t, dt, hero)
  }

  #falls(t, dt) {
    const { splash, top } = this.ctx.falls
    const far = Math.hypot(this.camera.position.x - splash.x, this.camera.position.z - splash.z)
    if (far > 85) return
    const y = this.ctx.pond.centre.y
    const n = this.amount * (far < 45 ? 1 : 0.5)
    for (let i = this.mist.take(9 * n, dt); i > 0; i--) {
      _p.set(splash.x + rnd(1.6), y + 0.25, splash.z + rnd(1.6))
      this.puffs.emit(_p, _v.set(rnd(1.1), 0.7 + Math.random() * 0.8, rnd(1.1)), { color: MIST, alpha: 0.15, life: 2.6 + Math.random() * 1.8, size: [0.9, 3.4], force: [-0.05, 0.35] })
    }
    for (let i = this.spray.take(20 * n, dt); i > 0; i--) {
      _p.set(splash.x + rnd(0.9), y + 0.08, splash.z + rnd(0.9))
      this.puffs.emit(_p, _v.set(rnd(3), 2.4 + Math.random() * 2.2, rnd(3)), { color: SPRAY, alpha: 0.5, life: 0.75, size: [0.05, 0.13], force: [8, 0.1] })
    }
    if (far < 40 && Math.random() < dt * 5 * n) {
      this.puffs.emit(_p.set(top.x + rnd(0.7), top.y - Math.random() * 4, top.z + rnd(0.7)), _v.set(rnd(0.4), -1.5, rnd(0.4)), { color: MIST, alpha: 0.1, life: 1.6, size: [0.4, 1.3], force: [2, 0.6] })
    }
  }

  /** What the visitor stands on: water, stone, sand or grass. */
  surfaceAt(p, wet) {
    return wet ? 'water' : this.ctx.surfaceAt(p.x, p.z, p.y)
  }

  /** Between the columns and tall steles, steps ring. */
  echoes(p) {
    return ['about', 'experience', 'projects'].some((id) => Math.hypot(p.x - this.ctx.landmarks[id].x, p.z - this.ctx.landmarks[id].z) < 11)
  }

  /** One foot comes down at `foot`. */
  step(foot, side, t, { surface, speed, facing }) {
    const { ctx, puffs, prints } = this
    if (surface === 'water') {
      ctx.pond.ripple(foot.x, foot.z, 0.1 + Math.min(speed, 4) * 0.05, t)
      const y = ctx.pond.centre.y + 0.03
      for (let i = 0; i < 3; i++) puffs.emit(_p.set(foot.x + rnd(0.2), y, foot.z + rnd(0.2)), _v.set(rnd(1.6), 1 + Math.random() * 1.2, rnd(1.6)), { color: SPRAY, alpha: 0.5, life: 0.5, size: [0.03, 0.1], force: [7, 0] })
      return
    }
    const soft = surface === 'sand' || surface === 'grass'
    // the ground's tilt, from three nearby heights
    const h = (x, z) => ctx.collider.ground(x, z, foot.y + 0.3)
    _p.set(foot.x, h(foot.x, foot.z) + 0.018, foot.z)
    _n.set(0, 1, 0)
    if (soft) _n.set((ctx.terrainHeight(foot.x - 0.3, foot.z) - ctx.terrainHeight(foot.x + 0.3, foot.z)) / 0.6, 1, (ctx.terrainHeight(foot.x, foot.z - 0.3) - ctx.terrainHeight(foot.x, foot.z + 0.3)) / 0.6).normalize()
    if (this.wet > 0.05) prints.press(_p, _n, facing, side, 'wet', t, this.wet)
    else if (soft) prints.press(_p, _n, facing, side, surface, t)
    if (this.wet < 0.5 && speed > 4.5 && surface !== 'grass') {
      const n = surface === 'sand' ? 3 : 1
      for (let i = 0; i < n; i++) puffs.emit(_p, _v.set(-Math.sin(facing) * 0.7 + rnd(0.8), 0.35 + Math.random() * 0.4, -Math.cos(facing) * 0.7 + rnd(0.8)), { color: DUST, alpha: surface === 'sand' ? 0.24 : 0.13, life: 1.1, size: [0.16, 0.85], force: [-0.1, 0.5] })
    }
  }

  /** Both feet come down hard. `impact` is 0 to 1. */
  land(p, impact, surface, t) {
    if (surface === 'water') return this.splash(p, 0.25 + impact * 0.5, t)
    if (surface === 'grass' || this.wet > 0.5) return
    const n = Math.round(4 + impact * 10)
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2
      _v.set(Math.cos(a) * (1.6 + impact * 2.4), 0.3 + Math.random() * 0.4, Math.sin(a) * (1.6 + impact * 2.4))
      this.puffs.emit(_p.set(p.x + Math.cos(a) * 0.2, p.y + 0.07, p.z + Math.sin(a) * 0.2), _v, { color: surface === 'sand' ? DUST : STONE, alpha: 0.18 + impact * 0.2, life: 0.9 + Math.random() * 0.5, size: [0.2, 0.8 + impact * 0.5], force: [0, 0.4] })
    }
  }

  splash(p, size, t) {
    const { pond } = this.ctx
    pond.ripple(p.x, p.z, size, t)
    pond.ripple(p.x, p.z, size * 0.6, t + 0.28)
    const n = Math.round(10 + size * 26)
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2
      const out = 0.6 + Math.random() * 2.2 * size
      this.puffs.emit(_p.set(p.x + Math.cos(a) * 0.3, pond.centre.y + 0.04, p.z + Math.sin(a) * 0.3), _v.set(Math.cos(a) * out, (2 + Math.random() * 3) * (0.5 + size), Math.sin(a) * out), { color: SPRAY, alpha: 0.55, life: 0.8, size: [0.05, 0.17], force: [9, 0] })
    }
  }

  /** Stone dust shaken loose at `p`. */
  rubble(p, n = 14, spread = 0.8) {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2
      this.puffs.emit(_v2.set(p.x + Math.cos(a) * spread, p.y + rnd(0.2), p.z + Math.sin(a) * spread), _v.set(Math.cos(a) * 0.9, 0.2 + Math.random() * 0.5, Math.sin(a) * 0.9), { color: STONE, alpha: 0.24, life: 1.5 + Math.random(), size: [0.25, 1.2], force: [0.35, 0.3] })
    }
  }

  /** Six times a second is plenty for loudness that eases from one value to the next. */
  #listen(t, dt, hero) {
    this.heard += dt
    if (this.heard < 0.16) return
    this.heard = 0
    const { ctx } = this
    const { x, y, z } = hero.pos
    const right = _v.setFromMatrixColumn(this.camera.matrixWorld, 0)
    const side = (sx, sz) => {
      const d = Math.hypot(sx - x, sz - z) + 2
      return ((sx - x) * right.x + (sz - z) * right.z) / d
    }
    const near = (d, half) => 1 / (1 + (d / half) ** 2)
    const { splash } = ctx.falls
    const { centre, radius } = ctx.pond
    let fire = 0
    let firePan = 0
    for (const f of ctx.flames) {
      if (!f.lit) continue
      const d = Math.hypot(f.world.x - x, f.world.y - y, f.world.z - z)
      if (d > 14) continue
      const v = near(d, 2.6) * f.group.scale.x
      if (v > fire) firePan = side(f.world.x, f.world.z)
      fire = Math.max(fire, v)
    }
    let leaves = 0
    for (const tree of ctx.trees) {
      const d = Math.hypot(tree.x - x, tree.z - z)
      if (d < 14) leaves += near(d, 5)
    }
    const height = Math.max(0, y - ctx.terrainHeight(x, z))
    this.sound.surroundings({
      wind: gustAt(x, z, t) * weather.uWind.value * (1 + Math.min(1, height / 12)),
      height: Math.min(1, height / 14),
      leaves: Math.min(1, leaves * 0.6),
      falls: near(Math.hypot(splash.x - x, splash.z - z), 11),
      fallsPan: side(splash.x, splash.z),
      water: near(Math.max(0, Math.hypot(centre.x - x, centre.z - z) - radius * 0.8), 7),
      fire: Math.min(1, fire * 1.3),
      firePan,
      meadow: ctx.surfaceAt(x, z, y) === 'grass' ? 1 : 0.15,
    })
  }
}

const rnd = (k) => (Math.random() - 0.5) * 2 * k
const _p = new THREE.Vector3()
const _v = new THREE.Vector3()
const _v2 = new THREE.Vector3()
const _n = new THREE.Vector3()
const _m = new THREE.Matrix4()
