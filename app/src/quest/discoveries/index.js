// The six optional discoveries, one per temple. Nothing here is needed to read the portfolio: the
// tablets work with or without them, every one can be skipped, and Esc always leads back.
// This module is loaded in the background once the visitor is walking around.
import * as THREE from 'three'
import { SITES } from '../world.js'
import { dressAll } from '../nature/surface.js'
import { Table } from './kit.js'
import { Card } from './card.js'
import { origins } from './origins.js'
import { career } from './career.js'
import { projects } from './projects.js'
import { trials } from './trials.js'
import { skills } from './skills.js'
import { signal } from './signal.js'

const MAKE = { about: origins, experience: career, projects, hackathons: trials, skills, contact: signal }
const PROMPT = {
  about: 'Align the two cities',
  experience: 'Put the chapters in order',
  projects: 'Mend the broken network',
  hackathons: 'Wake the trophies',
  skills: 'Give each tool its place',
  contact: 'Carry the light',
}
const NEAR = 34 // metres: pieces are made when the visitor comes this close

const _p = new THREE.Vector3()
const _v = new THREE.Vector3()
const _c = new THREE.Color()

export class Discoveries {
  /**
   * `prepare(group)` builds the shaders for new pieces; `found(id)`, `ended()` and `read(id)` tell
   * the page what happened; `names` are the temples' names.
   */
  constructor({ ctx, scene, camera, canvas, sound, emit, calm, names, progress, prepare, found, ended, read, tell }) {
    Object.assign(this, { ctx, scene, camera, canvas, sound, emit, calm, names, progress, prepare, found, tell, ended })
    this.places = { ...ctx.altars }
    const hall = SITES.find((s) => s.id === 'hackathons')
    this.places.hackathons = { x: hall.x, z: hall.z, y: ctx.trophies[0].y, rot: hall.rot }
    this.sites = {}
    this.active = null
    this.checked = 0
    this.eye = new THREE.Vector3()
    this.target = new THREE.Vector3()
    this.gaze = new THREE.Vector3()
    this.want = new THREE.Vector3()
    this.covered = 0.36 // share of the screen's height that the card takes
    this.shift = 0
    this.ray = new THREE.Raycaster()
    this.pointer = new THREE.Vector2()
    this.card = new Card({
      onSkip: () => this.skip(),
      onLeave: () => this.leave(),
      onRead: () => {
        const { id } = this.active
        this.leave()
        read(id)
      },
    })
    for (const [id, at] of Object.entries(ctx.altars)) ctx.interacts.push({ x: at.x, z: at.z, r: 3.3, kind: 'riddle', zone: id, label: PROMPT[id] })
    for (const t of ctx.trophies) ctx.interacts.push({ x: t.x, z: t.z, r: 1.2, kind: 'riddle', zone: 'hackathons', label: PROMPT.hackathons, minY: t.y - 0.5 })
    this.onMove = (e) => this.active && (canvas.style.cursor = this.#under(e) ? 'pointer' : '')
    canvas.addEventListener('pointermove', this.onMove)
  }

  #make(id) {
    const { ctx, sound, calm, emit } = this
    const table = new Table({ ctx, place: this.places[id], calm, sound, emit })
    const site = { id, table, choices: [], solved: false }
    const ui = {
      say: (html, tone) => this.active === site && this.card.say(html, tone),
      offer: (choices) => {
        site.choices = choices
        if (this.active === site) this.card.offer(choices)
      },
      won: () => this.#won(site),
    }
    site.puzzle = MAKE[id](table, ui, {
      trophies: ctx.trophies,
      // dust of light above a waking trophy
      emitWorld: (at, hex) => {
        _p.set(at.x + (Math.random() - 0.5) * 0.7, 1.2, at.z + (Math.random() - 0.5) * 0.7)
        emit(table.group.localToWorld(_p), _v.set(0, 0.5 + Math.random() * 0.4, 0), _c.set(hex).multiplyScalar(4), 1.6, 0.016, -0.1, 0.4)
      },
      // the small tower lights, and so does the air above the real one
      beacon: () => {
        const top = ctx.templeFlames[id].group.getWorldPosition(new THREE.Vector3())
        for (let i = 0; i < 60; i++) {
          _p.copy(table.group.position).lerp(top, i / 60)
          _p.y += Math.sin((i / 60) * Math.PI) * 3
          emit(_p, _v.set((Math.random() - 0.5) * 0.5, 0.4, (Math.random() - 0.5) * 0.5), _c.set('#ffc266').multiplyScalar(5), 0.6 + (i / 60) * 1.6, 0.05, 0, 0.6)
        }
      },
    })
    site.puzzle.begin()
    if (this.progress.has('found', id)) site.puzzle.restore?.()
    dressAll(table.group)
    this.sites[id] = site
    table.group.visible = false
    this.scene.add(table.group)
    this.prepare(table.group).then(() => (table.group.visible = true))
    return site
  }

  start(id) {
    const site = this.sites[id] ?? this.#make(id)
    const { puzzle, table } = site
    this.active = site
    site.solved = site.skipping = false
    table.group.visible = true
    table.stop()
    const s = SITES.find((o) => o.id === id)
    this.card.open({ place: this.names[id], title: puzzle.title, color: s.color })
    puzzle.begin()
    if (puzzle.task) this.card.say(puzzle.task)
    this.card.focus()
    this.eye.copy(this.camera.position)
    this.camera.getWorldDirection(_v)
    this.gaze.copy(this.camera.position).addScaledVector(_v, 6)
    this.shift = 0
    document.body.classList.add('solving')
  }

  /** Where the hero waits and looks on: {x, z, facing}, or null to stay. */
  get stand() {
    const at = this.active?.puzzle.stand
    if (!at) return null
    const g = this.active.table.group
    g.localToWorld(_p.set(at[0], 0, at[1]))
    return { x: _p.x, z: _p.z, facing: Math.atan2(g.position.x - _p.x, g.position.z - _p.z) }
  }

  skip() {
    const site = this.active
    if (!site || site.solved || site.skipping) return
    site.skipping = true
    this.card.skip.hidden = true
    site.puzzle.solve()
  }

  #won(site) {
    if (site.solved) return
    site.solved = true
    this.progress.add('found', site.id)
    this.found(site.id)
    if (this.active === site) this.card.reward(site.puzzle.reward)
  }

  leave() {
    if (!this.active) return
    this.active.table.stop()
    this.active = null
    this.canvas.style.cursor = ''
    this.camera.clearViewOffset()
    this.card.close()
    document.body.classList.remove('solving')
    this.ended()
  }

  /** Keys while a discovery is open. */
  key(e) {
    if (e.code === 'Escape') this.leave()
    else this.card.key(e)
  }

  #under(e) {
    const { choices } = this.active
    this.pointer.set((e.clientX / window.innerWidth) * 2 - 1, 1 - (e.clientY / window.innerHeight) * 2)
    this.ray.setFromCamera(this.pointer, this.camera)
    let best = null
    for (const c of choices) {
      if (c.used || !c.object) continue
      const hit = this.ray.intersectObject(c.object, true)[0]
      if (hit && (!best || hit.distance < best.distance)) best = { distance: hit.distance, choice: c }
    }
    return best?.choice ?? null
  }

  /** A press on the scene: use the piece under the finger, if there is one. */
  tap(e) {
    this.#under(e)?.act()
  }

  /** Aim for a view with the whole table in the free part of the screen, above the card. */
  #frame() {
    const { puzzle, table } = this.active
    const { w, h, centre, eye } = puzzle.view
    const tan = Math.tan((this.camera.fov * Math.PI) / 360)
    const box = this.card.el.getBoundingClientRect()
    if (box.height) this.covered = Math.min(0.62, Math.max(0, (window.innerHeight - box.top) / window.innerHeight))
    const free = 1 - this.covered - 0.06
    const dist = 1.06 * Math.max(w / 2 / (tan * this.camera.aspect), h / 2 / (tan * free))
    _v.set(...eye).normalize()
    table.group.localToWorld(this.want.set(...centre).addScaledVector(_v, dist))
    table.group.localToWorld(this.target.set(...centre))
  }

  view(dt, lookTarget) {
    this.#frame()
    const rate = this.calm ? 60 : 3.6
    this.eye.lerp(this.want, 1 - Math.exp(-rate * dt))
    this.gaze.lerp(this.target, 1 - Math.exp(-rate * 1.3 * dt))
    this.camera.position.copy(this.eye)
    this.camera.lookAt(this.gaze)
    lookTarget.copy(this.gaze)
    // slide the picture up, so the table sits in the middle of what the card leaves free
    this.shift += ((this.covered - 0.05) / 2 - this.shift) * (1 - Math.exp(-rate * dt))
    const { innerWidth: w, innerHeight: h } = window
    this.camera.setViewOffset(w, h, 0, this.shift * h, w, h)
  }

  update(t, dt, hero) {
    this.checked -= dt
    if (this.checked <= 0) {
      this.checked = 0.4
      // one at a time, so making them never shows
      const next = Object.keys(this.places).find((id) => !this.sites[id] && Math.hypot(this.places[id].x - hero.x, this.places[id].z - hero.z) < NEAR)
      if (next) this.#make(next)
    }
    for (const site of Object.values(this.sites)) {
      const { position } = site.table.group
      const far = Math.hypot(position.x - this.camera.position.x, position.z - this.camera.position.z)
      if (site !== this.active && far > NEAR * 1.6) continue
      site.table.update(dt)
      site.puzzle.update?.(t, dt)
      if (this.active !== site && far < NEAR) {
        site.puzzle.approach?.(hero, (html, all) => {
          this.tell(html)
          if (all) this.#won(site)
        })
      }
    }
  }
}
