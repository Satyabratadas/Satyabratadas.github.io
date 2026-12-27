// The companion drone: puts the brain, the pilot, the body and the arrows together, and shows what it says.
import * as THREE from 'three'
import { compileScene, timeSlicer } from '../../shared/loading.js'
import { clamp, damp } from '../../shared/motion.js'
import { PROP_SITES } from '../builders.js'
import { icon } from '../icons.js'
import { Brain, NAME } from './brain.js'
import { Guide } from './guide.js'
import { Body, SIZE } from './model.js'
import { Pilot } from './pilot.js'
import { Space } from './space.js'
import './companion.css'

const _target = new THREE.Vector3()
const _forward = new THREE.Vector3()
const _right = new THREE.Vector3()
const _v = new THREE.Vector3()
const _c = new THREE.Color()
const _box = new THREE.Vector3()

export class Companion {
  constructor(deps) {
    const { scene, ctx, hud, isTouch, reducedMotion, getPhysics } = deps
    Object.assign(this, deps)
    this.on = false
    this.k = 0 // how much of it is there: 0 gone, 1 fully arrived
    this.body = new Body()
    this.guide = new Guide({ colliders: [...ctx.colliders, ...PROP_SITES.ramps.map(({ x, z }) => ({ x, z, r: 3.8 })), ...PROP_SITES.crates.map(({ x, z }) => ({ x, z, r: 2 }))], calm: reducedMotion })
    this.space = null
    this.props = (getPhysics()?.props ?? []).map((p) => {
      const g = p.mesh.geometry ?? p.mesh.children[0].geometry
      if (!g.boundingBox) g.computeBoundingBox()
      return { position: p.mesh.position, radius: g.boundingBox.getSize(_box).x * 0.62 }
    })
    this.near = []
    this.pilot = new Pilot({ space: null, balls: () => this.near, calm: reducedMotion })
    this.brain = new Brain({
      zones: ctx.zones.map((z) => ({ id: z.id, title: z.title, label: z.label, color: z.color, x: z.pad.x, z: z.pad.z })),
      touch: isTouch,
      met: !!localStorage.getItem('sd_companion_met'),
    })
    this.world = { x: 0, z: 0, heading: 0, speed: 0, near: null, visited: this.visited, shards: this.shards, reading: false, hold: false }
    this.last = new THREE.Vector3()
    this.carry = new THREE.Vector3()
    this.trick = null // { kind, t, dur, laps } a roll or a few laps round the rover
    this.party = 0 // laps to fly as soon as nobody is reading
    this.sparkle = 0
    this.wide = 0
    this.group = new THREE.Group()
    this.group.name = 'companion-group'
    this.group.userData.dynamic = true
    this.group.add(this.body.root, this.guide.mesh)
    this.group.visible = false
    scene.add(this.group)
    ctx.percepts.push({ key: 'companion', name: `${NAME}, your guide`, type: 'guide', object: this.body.root, gone: () => !this.on, box: new THREE.Box3(new THREE.Vector3(-0.55, -0.45, -0.5), new THREE.Vector3(0.55, 0.6, 0.5)) })
    this.#buildCard(hud)
  }

  #buildCard(hud) {
    const el = document.createElement('aside')
    el.id = 'companion'
    el.className = 'glass'
    el.setAttribute('aria-label', `${NAME}, your guide`)
    el.innerHTML = `
      <i class="c-eye" aria-hidden="true"></i>
      <div><b>${NAME}</b><p role="status"></p><button type="button" class="c-act" hidden></button></div>
      <button type="button" class="c-close" aria-label="Dismiss this message">${icon('close', 13)}</button>`
    hud.append(el)
    this.card = { el, text: el.querySelector('p'), act: el.querySelector('.c-act') }
    el.querySelector('.c-close').addEventListener('click', () => {
      this.brain.dismiss()
      this.#showLine()
    })
    this.card.act.addEventListener('click', () => {
      const { action } = this.brain.line ?? {}
      this.brain.dismiss()
      this.#showLine()
      if (action) this.act(action)
    })
  }

  /** Builds the map of solid things and compiles the shaders, both in the background. */
  async prepare() {
    await compileScene(this.renderer, this.group, this.camera, this.composer.sceneTarget, { world: this.scene })
    const own = new Set([this.group, this.rover, this.ctx.sky, this.ctx.grass?.mesh, this.particles.mesh, ...this.shards.flatMap((s) => [s.mesh, s.halo]), ...(this.getPhysics()?.props ?? []).map((p) => p.mesh)])
    this.scene.updateMatrixWorld()
    this.space = await new Space().addScene(this.scene, (o) => own.has(o) || o.name === 'vision', timeSlicer(3))
    this.pilot.space = this.space
    this.#sweep([...this.ctx.animated].filter((o) => !own.has(o) && o.visible && _v.setFromMatrixPosition(o.matrixWorld).setY(0).length() < 70))
  }

  /** Rings, crystals and trophies turn on the spot: note where they get to over the next seconds. */
  async #sweep(meshes) {
    for (let i = 0; i < 8; i++) {
      await new Promise((r) => setTimeout(r, 1100))
      await this.space.addMeshes(meshes, timeSlicer(3))
    }
  }

  set(on, { first = false } = {}) {
    if (this.on === on) return
    this.on = on
    const { clickables } = this.ctx
    if (on) clickables.push(this.body.target)
    else clickables.splice(clickables.indexOf(this.body.target), 1)
    if (!on) {
      this.brain.line = this.brain.next = null
      return this.#showLine()
    }
    this.group.visible = true
    this.#arrive()
    if (first) {
      this.brain.start(this.#look())
      localStorage.setItem('sd_companion_met', '1')
    } else this.brain.back()
  }

  /* ------------------------------------------------------------ what happens in the game */

  /** @param name 'jump' | 'land' | 'fell' | 'shard' | 'visited' | 'vision' | 'hologram' */
  event(name, data) {
    if (!this.on) return
    const w = this.#look()
    if (name === 'jump') {
      this.pilot.vel.y += 5
      this.airborne = true
    } else if (name === 'land') {
      this.airborne = false
      this.pilot.vel.y -= 3.5 * data.impact
      this.brain.landed(data.air)
    } else if (name === 'shard') {
      this.brain.shard(w)
      this.party = this.brain.partyUntil > this.brain.t ? 3 : 1
    } else if (name === 'visited') {
      this.brain.visited(w)
      if (this.brain.partyUntil > this.brain.t) this.party = 3
    } else this.brain[name](data)
  }

  /** Air time long enough for a roll: called while the rover is still up. */
  #roll() {
    if (this.reducedMotion || this.trick) return
    this.trick = { kind: 'roll', t: 0, dur: 0.75 }
  }

  #celebrate(laps) {
    this.party = 0
    if (!this.reducedMotion) this.trick = { kind: 'lap', t: 0, dur: laps * 1.15, laps }
    this.sound.play(laps > 1 ? 'companion-cheer' : 'companion-happy')
  }

  tap() {
    if (!this.on) return
    this.brain.tap(this.#look())
    if (!this.trick) this.#roll()
    this.sound.play('companion-happy')
  }

  #look() {
    const { player } = this
    return Object.assign(this.world, { x: player.pos.x, z: player.pos.z, heading: player.heading, speed: player.speed, near: this.getNear(), reading: this.isReading(), hold: this.card.el.matches(':hover, :focus-within') })
  }

  /* ------------------------------------------------------------ every frame */

  #home(out) {
    // beside the rover on the right of the picture; closer in on an upright phone
    this.camera.getWorldDirection(_forward).setY(0).normalize()
    _right.set(-_forward.z, 0, _forward.x)
    const narrow = this.camera.aspect < 0.8
    out.copy(this.player.pos)
    out.y = Math.max(out.y, 0) + (narrow ? 3.5 : 2.9)
    return out.addScaledVector(_right, narrow ? 1.5 : 2.9).addScaledVector(_forward, 0.6)
  }

  #arrive() {
    this.#home(_target)
    _target.y += 5
    this.pilot.place(_target)
    this.last.copy(this.player.pos)
    this.k = 0
  }

  update(dt, t) {
    if (!this.on && this.k <= 0) return
    this.k = clamp(this.k + (this.on ? 2.2 : -3.5) * dt, 0, 1)
    if (!this.on && this.k <= 0) {
      this.group.visible = false
      return
    }
    const { player, pilot, brain, body, guide } = this
    const w = this.#look()
    if (this.on) brain.update(dt, w)
    if (brain.line !== this.shown) this.#showLine()

    // how fast the rover really moves; a jump across the island is not movement
    this.carry.copy(player.pos).sub(this.last)
    this.last.copy(player.pos)
    const travelled = this.carry.length()
    if (dt > 0) this.carry.divideScalar(dt)
    if (travelled > 8) {
      this.carry.set(0, 0, 0)
      this.trick = null
      this.#arrive()
    }
    if (player.falling) this.carry.y = 0

    const goal = this.on ? brain.goal : null
    this.#home(_target)
    if (goal && !w.reading) {
      // lean out towards the place it is pointing to
      _v.set(goal.x - player.pos.x, 0, goal.z - player.pos.z)
      const d = _v.length()
      _target.addScaledVector(_v, Math.min(1.8, d * 0.08) / Math.max(d, 0.01))
    }
    if (!this.reducedMotion) {
      // three slow waves that never line up read as hovering, not as a loop
      _target.x += Math.sin(t * 0.9) * 0.1 + Math.sin(t * 2.3 + 1) * 0.04
      _target.y += Math.sin(t * 1.7) * 0.13 + Math.sin(t * 2.9 + 2) * 0.05
      _target.z += Math.cos(t * 1.1) * 0.1
    }
    if (this.party && !w.reading) this.#celebrate(this.party)
    if (this.airborne && player.air > 0.5) {
      this.airborne = false
      this.#roll()
    }

    let roll = 0
    if (this.trick) {
      const k = (this.trick.t += dt) / this.trick.dur
      const ease = k * k * (3 - 2 * k)
      if (k >= 1) this.trick = null
      else if (this.trick.kind === 'roll') roll = ease * Math.PI * 2
      else {
        const a = Math.atan2(_target.x - player.pos.x, _target.z - player.pos.z) + ease * this.trick.laps * Math.PI * 2
        const out = Math.sin(Math.min(1, k * 4) * Math.PI * 0.5) * 0.6
        _target.set(player.pos.x + Math.sin(a) * (2.9 + out), _target.y + Math.sin(k * Math.PI) * 1.1, player.pos.z + Math.cos(a) * (2.9 + out))
        this.#trail(dt)
      }
    }

    this.near.length = 0
    for (const p of this.props) if (p.position.distanceToSquared(pilot.pos) < 16) this.near.push(p)
    if (!pilot.step(dt, _target, this.carry, this.camera.position) && !player.falling) this.#arrive()

    // face the goal while pointing, otherwise where the rover is heading; look back at the visitor to talk
    const talking = !!brain.line
    if (talking) _v.copy(this.camera.position)
    else if (goal && guide.mesh.visible) _v.set(goal.x, 1, goal.z)
    else _v.set(player.pos.x + Math.sin(player.heading) * 12, 1, player.pos.z + Math.cos(player.heading) * 12)
    _v.sub(pilot.pos)
    pilot.face(Math.atan2(_v.x, _v.z), talking ? 5 : 3.2, dt)

    body.root.position.copy(pilot.pos)
    body.root.rotation.y = pilot.yaw
    body.root.scale.setScalar(Math.max(0.001, this.k * this.k * (3 - 2 * this.k) * SIZE))
    body.tilt.rotation.set(pilot.lean.x, 0, -pilot.lean.y + roll)
    // the ring lags behind the body and stays closer to level
    body.ring.rotation.x = damp(body.ring.rotation.x, -pilot.lean.x * 1.5, 5, dt)
    body.ring.rotation.z = damp(body.ring.rotation.z, pilot.lean.y * 1.5, 5, dt)
    if (!this.reducedMotion) body.ring.rotation.y = Math.sin(t * 0.6) * 0.25

    const off = Math.atan2(_v.x, _v.z) - pilot.yaw
    this.wide = damp(this.wide, player.grounded ? 0 : 1, 8, dt)
    body.express(dt, t, { mood: brain.mood, wide: this.wide, calm: this.reducedMotion, look: { x: clamp(Math.sin(off) * 2, -1, 1), y: clamp(_v.y / Math.max(4, Math.hypot(_v.x, _v.z)) , -0.8, 0.8) } })
    guide.update(dt, t, player.pos, goal, this.on && !w.reading && !w.near && !player.falling)
  }

  #trail(dt) {
    this.sparkle += dt * 46
    while (this.sparkle > 1) {
      this.sparkle--
      const p = this.pilot.pos
      _c.set(Math.random() < 0.5 ? '#67e8f9' : '#f0abfc').multiplyScalar(2.6)
      const r = () => (Math.random() - 0.5) * 0.5
      this.particles.emit(p.x + r(), p.y + r(), p.z + r(), r() * 2, r() * 2, r() * 2, _c, { life: 0.5 + Math.random() * 0.4, size: 0.09, grav: 1.5, drag: 1.2 })
    }
  }

  #showLine() {
    const { line } = this.brain
    const { el, text, act } = this.card
    this.shown = line
    el.classList.toggle('show', !!line)
    if (!line) return
    text.textContent = line.text
    act.hidden = !line.action
    act.textContent = line.action?.label ?? ''
    this.sound.play('companion-talk')
  }
}
