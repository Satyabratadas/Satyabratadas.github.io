// The hologram viewer: one stage, one set of controls, any number of demos. It draws through the
// game's own renderer and bloom, and the island is paused meanwhile, so only one 3D scene ever runs.
import * as THREE from 'three'
import { compileScene } from '../../shared/loading.js'
import { clamp, damp } from '../../shared/motion.js'
import { icon } from '../icons.js'
import { HOLOGRAMS } from './catalog.js'
import { frame } from './fit.js'
import { Kit, projector } from './kit.js'
import './holo.css'

const DETAIL = { high: 1, medium: 0.7, low: 0.4 }
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c])
const link = (label, href, cls = '') => `<a class="${cls}" href="${esc(href)}" target="_blank" rel="noreferrer">${esc(label)} ↗</a>`

export class HoloViewer {
  constructor({ renderer, composer, renderPass, quality, sound, reducedMotion, isTouch, onClose }) {
    Object.assign(this, { renderer, composer, renderPass, quality, sound, reducedMotion, isTouch, onClose })
    this.active = false
    this.scene = new THREE.Scene()
    this.scene.background = new THREE.Color('#050817')
    this.camera = new THREE.PerspectiveCamera(38, 1, 0.1, 200)
    this.raycaster = new THREE.Raycaster()
    this.pointer = new THREE.Vector2()
    this.view = { yaw: 0, pitch: 0.3, zoom: 1, toYaw: 0, toPitch: 0.3, toZoom: 1 }
    this.#buildDom()
  }

  /* ------------------------------------------------------------ page elements */

  #buildDom() {
    const el = document.createElement('section')
    el.id = 'holo'
    el.hidden = true
    el.setAttribute('role', 'dialog')
    el.setAttribute('aria-modal', 'true')
    el.setAttribute('aria-labelledby', 'holo-title')
    el.innerHTML = `
      <div class="holo-stage" tabindex="0" role="group" aria-label="3D view. Use the arrow keys to turn it, plus and minus to zoom, 0 to reset."></div>
      <header class="holo-head">
        <div><p class="holo-eyebrow">Project hologram</p><h2 id="holo-title"></h2></div>
        <nav class="holo-links" aria-label="Project links"></nav>
      </header>
      <button class="holo-close" type="button">${icon('close', 16)}<span>Back to the project</span></button>
      <div class="holo-dock glass">
        <div class="holo-steps" role="group" aria-label="Parts of this hologram"></div>
        <p class="holo-caption"></p>
        <div class="holo-controls"></div>
        <p class="holo-source"><b class="holo-basis"></b> <span></span></p>
      </div>
      <div class="holo-tip" hidden></div>
      <p class="holo-say" role="status"></p>`
    document.body.append(el)
    const $ = (s) => el.querySelector(s)
    this.el = el
    this.ui = {
      stage: $('.holo-stage'), head: $('.holo-head'), title: $('#holo-title'), links: $('.holo-links'), close: $('.holo-close'), dock: $('.holo-dock'),
      steps: $('.holo-steps'), caption: $('.holo-caption'), controls: $('.holo-controls'), basis: $('.holo-basis'), source: $('.holo-source span'), tip: $('.holo-tip'), say: $('.holo-say'),
    }
    this.ui.close.addEventListener('click', () => this.close())
    this.ui.steps.addEventListener('click', (e) => {
      const b = e.target.closest('button')
      if (b) this.go(Number(b.dataset.i))
    })
    el.addEventListener('keydown', (e) => this.#onKey(e))
    this.#bindStage()
  }

  #onKey(e) {
    e.stopPropagation() // the game must not drive, honk or open panels underneath
    if (e.metaKey || e.ctrlKey || e.altKey) return
    if (e.code === 'Escape') {
      e.preventDefault()
      return this.close()
    }
    if (e.code === 'Tab') {
      // keep focus inside the dialog
      const stops = [...this.el.querySelectorAll('a[href], button, input, select, [tabindex="0"]')].filter((n) => n.offsetParent !== null || n === this.ui.stage)
      const first = stops[0]
      const last = stops.at(-1)
      if (e.shiftKey && document.activeElement === first) (e.preventDefault(), last.focus())
      else if (!e.shiftKey && document.activeElement === last) (e.preventDefault(), first.focus())
      return
    }
    if (e.target !== this.ui.stage) return
    const v = this.view
    const turn = { ArrowLeft: [-0.25, 0], ArrowRight: [0.25, 0], ArrowUp: [0, 0.14], ArrowDown: [0, -0.14] }[e.code]
    if (turn) this.#turn(...turn)
    else if (e.key === '+' || e.key === '=') v.toZoom = clamp(v.toZoom * 0.86, 0.45, 1.5)
    else if (e.key === '-') v.toZoom = clamp(v.toZoom / 0.86, 0.45, 1.5)
    else if (e.key === '0') this.#resetView()
    else return
    e.preventDefault()
  }

  #turn(yaw, pitch) {
    const v = this.view
    const f = this.step?.fit ?? this.demo.fit
    v.toYaw += yaw
    // charts and papers have a front: do not let them be turned to their back
    if (f.maxYaw) v.toYaw = clamp(v.toYaw, f.yaw - f.maxYaw, f.yaw + f.maxYaw)
    v.toPitch = clamp(v.toPitch + pitch, 0.02, 1.35)
  }

  #resetView(now = false) {
    const f = this.step?.fit ?? this.demo.fit
    Object.assign(this.view, { toYaw: f.yaw ?? 0, toPitch: f.pitch ?? 0.3, toZoom: 1 })
    if (now) Object.assign(this.view, { yaw: this.view.toYaw, pitch: this.view.toPitch, zoom: 1.08 })
  }

  #bindStage() {
    const { stage } = this.ui
    const held = new Map()
    let moved = 0
    let spread = 0
    const gap = () => {
      const [a, b] = [...held.values()]
      return Math.hypot(a.x - b.x, a.y - b.y)
    }
    stage.addEventListener('pointerdown', (e) => {
      held.set(e.pointerId, { x: e.clientX, y: e.clientY })
      stage.setPointerCapture(e.pointerId)
      moved = 0
      if (held.size === 2) spread = gap()
    })
    stage.addEventListener('pointermove', (e) => {
      const p = held.get(e.pointerId)
      if (!p) return e.pointerType === 'mouse' && this.#hover(e)
      const dx = e.clientX - p.x
      const dy = e.clientY - p.y
      Object.assign(p, { x: e.clientX, y: e.clientY })
      moved += Math.abs(dx) + Math.abs(dy)
      if (held.size === 2) {
        const now = gap()
        this.view.toZoom = clamp((this.view.toZoom * spread) / Math.max(now, 1), 0.45, 1.5)
        spread = now
      } else if (moved > 5) {
        this.ui.tip.hidden = true
        this.#turn(-dx * 0.006, dy * 0.005)
      }
    })
    const up = (e) => {
      if (held.delete(e.pointerId) && moved <= 5 && e.type === 'pointerup') this.#press(e)
    }
    stage.addEventListener('pointerup', up)
    stage.addEventListener('pointercancel', up)
    stage.addEventListener('pointerleave', () => (this.ui.tip.hidden = true))
    stage.addEventListener(
      'wheel',
      (e) => {
        e.preventDefault()
        this.view.toZoom = clamp(this.view.toZoom * Math.exp(e.deltaY * 0.0012), 0.45, 1.5)
      },
      { passive: false },
    )
  }

  #hit(e) {
    const picks = this.step?.picks
    if (!picks?.length) return null
    this.pointer.set((e.clientX / window.innerWidth) * 2 - 1, 1 - (e.clientY / window.innerHeight) * 2)
    this.raycaster.setFromCamera(this.pointer, this.camera)
    const hit = this.raycaster.intersectObjects(picks.map((p) => p.object), false)[0]
    return hit && { hit, pick: picks.find((p) => p.object === hit.object) }
  }

  #hover(e) {
    const found = this.#hit(e)
    const text = found?.pick.text?.(found.hit)
    this.ui.stage.style.cursor = found?.pick.press ? 'pointer' : ''
    this.#tip(e, text)
  }

  #tip(e, text) {
    const { tip } = this.ui
    tip.hidden = !text
    if (!text) return
    tip.textContent = text
    const w = tip.offsetWidth
    tip.style.transform = `translate(${clamp(e.clientX - w / 2, 8, window.innerWidth - w - 8)}px, ${Math.max(8, e.clientY - tip.offsetHeight - 16)}px)`
  }

  #press(e) {
    const found = this.#hit(e)
    if (!found) return (this.ui.tip.hidden = true)
    found.pick.press?.(found.hit)
    this.#tip(e, found.pick.text?.(found.hit))
    this.refresh()
  }

  /* ------------------------------------------------------------ open and close */

  /** @param {{ name: string, links: [string, string][] }} project the visitor's card, so its own links stay at hand */
  async open(id, project) {
    if (this.active || this.opening) return
    this.opening = true
    try {
      const { default: build } = await HOLOGRAMS[id].load()
      const kit = new Kit({ reduced: this.reducedMotion, detail: DETAIL[this.quality.level], narrow: window.innerWidth < 600 })
      this.kit = kit
      this.demo = build(kit)
      this.demo.id = id
      kit.refresh = () => this.refresh()
      this.floor = projector(kit, this.demo.accent)
      this.scene.add(kit.root)
      this.step = null
      for (const s of this.demo.steps) s.group.visible = true
      await compileScene(this.renderer, this.scene, this.camera, this.composer.sceneTarget)
      for (const s of this.demo.steps) s.group.visible = false
    } catch (err) {
      this.kit?.dispose()
      this.kit = this.demo = null
      throw err
    } finally {
      this.opening = false
    }

    const { ui, demo } = this
    this.saved = { scene: this.renderPass.scene, camera: this.renderPass.camera, exposure: this.renderer.toneMappingExposure }
    this.renderPass.scene = this.scene
    this.renderPass.camera = this.camera
    this.renderer.toneMappingExposure = 1.05
    this.active = true
    this.el.style.setProperty('--zc', demo.accent)
    ui.title.textContent = project.name
    const known = new Set(project.links.map(([, href]) => href))
    ui.links.innerHTML = [...project.links, ...(demo.links ?? []).filter(([, href]) => !known.has(href))].map(([l, h]) => link(l, h, 'w-pill')).join('')
    ui.steps.innerHTML = demo.steps.map((s, i) => `<button type="button" data-i="${i}">${esc(s.name)}</button>`).join('')
    ui.steps.hidden = demo.steps.length < 2
    this.el.hidden = false
    document.body.classList.add('holo-open')
    this.go(0)
    this.#resetView(true)
    this.born = 0
    ui.close.focus({ preventScroll: true })
    this.sound.play('open')
  }

  close() {
    if (!this.active) return
    this.active = false
    this.renderPass.scene = this.saved.scene
    this.renderPass.camera = this.saved.camera
    this.renderer.toneMappingExposure = this.saved.exposure
    this.demo.dispose?.()
    this.kit.dispose()
    this.kit = this.demo = this.step = null
    this.ui.controls.innerHTML = ''
    this.ui.tip.hidden = true
    this.el.hidden = true
    clearTimeout(this.sayTimer)
    this.ui.say.textContent = ''
    document.body.classList.remove('holo-open')
    this.sound.play('close')
    this.onClose()
  }

  /* ------------------------------------------------------------ steps and controls */

  go(i) {
    const next = this.demo.steps[i]
    if (!next || next === this.step) return
    if (this.step) {
      this.step.leave?.()
      this.step.group.visible = false
    }
    this.step = next
    next.group.visible = true
    this.since = 0
    next.enter?.()
    ;[...this.ui.steps.children].forEach((b, k) => (k === i ? b.setAttribute('aria-current', 'step') : b.removeAttribute('aria-current')))
    this.ui.steps.children[i].scrollIntoView({ block: 'nearest', inline: 'nearest' })
    this.ui.tip.hidden = true
    this.ui.basis.textContent = next.basis
    this.ui.source.innerHTML = next.source.map((s) => (Array.isArray(s) ? ` ${link(s[0], s[1])}` : `${/^[.,:]/.test(s) ? '' : ' '}${esc(s)}`)).join('')
    this.#buildControls(next.controls ?? [])
    this.#resetView()
    this.refresh()
    this.#layout()
  }

  #buildControls(list) {
    const box = this.ui.controls
    box.innerHTML = ''
    this.bound = list.map((c, i) => {
      if (c.type === 'button') {
        const b = document.createElement('button')
        b.type = 'button'
        b.className = 'holo-btn'
        b.addEventListener('click', () => (c.press(), this.refresh()))
        box.append(b)
        return () => {
          const text = c.label()
          if (b.textContent !== text) b.textContent = text
          if (c.pressed) b.setAttribute('aria-pressed', String(c.pressed()))
          b.disabled = !!c.disabled?.()
        }
      }
      const row = document.createElement('label')
      row.className = 'holo-field'
      row.innerHTML = `<span>${esc(c.label)}</span>`
      if (c.type === 'select') {
        const s = document.createElement('select')
        s.innerHTML = c.options.map((o, k) => `<option value="${k}">${esc(o)}</option>`).join('')
        s.addEventListener('change', () => (c.set(Number(s.value)), this.refresh()))
        row.append(s)
        box.append(row)
        return () => (s.value = String(c.get()))
      }
      const input = Object.assign(document.createElement('input'), { type: 'range', min: c.min, max: c.max, step: c.step ?? 1, id: `holo-c${i}` })
      const out = document.createElement('output')
      out.htmlFor = input.id
      input.addEventListener('input', () => (c.set(Number(input.value)), this.refresh()))
      row.append(input, out)
      box.append(row)
      return () => {
        const v = c.get()
        if (Number(input.value) !== v) input.value = v
        input.style.setProperty('--fill', `${((v - c.min) / (c.max - c.min)) * 100}%`)
        const text = c.text(v)
        if (out.textContent !== text) out.textContent = text
        input.setAttribute('aria-valuetext', text)
      }
    })
    box.hidden = !list.length
  }

  /** Bring the text and controls in line with the demo. Cheap enough to call whenever something changes. */
  refresh() {
    if (!this.step) return
    for (const sync of this.bound) sync()
    const text = this.step.caption()
    if (text === this.captionText) return
    this.captionText = text
    this.ui.caption.textContent = text
    // screen readers get the text once it has settled, not on every animation step
    clearTimeout(this.sayTimer)
    this.sayTimer = setTimeout(() => (this.ui.say.textContent = text), 900)
  }

  /* ------------------------------------------------------------ frame */

  /** Where the hologram may appear: the part of the window the text and controls leave free. */
  #layout() {
    const w = window.innerWidth
    const h = window.innerHeight
    const dock = this.ui.dock.getBoundingClientRect()
    const head = this.ui.head.getBoundingClientRect()
    const beside = dock.width < w * 0.62 && dock.top < h * 0.3 // sideways phones: controls sit on the right
    this.free = beside ? { x: 0, y: head.bottom, w: dock.left, h: h - head.bottom - 8 } : { x: 0, y: head.bottom, w, h: Math.max(80, dock.top - head.bottom) }
    this.size = { w, h }
  }

  update(dt, t) {
    if (this.size.w !== window.innerWidth || this.size.h !== window.innerHeight || (this.checkAt ?? 0) < t) {
      this.checkAt = t + 0.25 // captions can grow by a line, which moves the dock
      this.#layout()
    }
    this.kit.time.value = this.kit.reduced ? 0 : t
    this.since += dt
    this.born += dt
    // the picture unfolds from the projector, then stands still
    const ease = (s, d) => (this.kit.reduced ? 1 : 1 - (1 - Math.min(1, s / d)) ** 3)
    this.kit.root.scale.y = Math.max(0.001, ease(this.born, 0.6))
    const base = this.step.base ?? this.demo.base
    this.floor.scale.setScalar(this.kit.reduced || this.born < 0.1 ? base : damp(this.floor.scale.x, base, 7, dt))
    this.step.group.scale.setScalar(0.93 + 0.07 * ease(this.since, 0.45))
    this.demo.update?.(dt, t)
    this.step.update?.(dt, t)
    this.#frameCamera(dt, t)
  }

  #frameCamera(dt, t) {
    const v = this.view
    const f = this.step.fit ?? this.demo.fit
    for (const k of ['Yaw', 'Pitch', 'Zoom']) v[k.toLowerCase()] = this.kit.reduced ? v[`to${k}`] : damp(v[k.toLowerCase()], v[`to${k}`], 8, dt)
    const { w, h } = this.size
    const free = this.free
    const tan = Math.tan(THREE.MathUtils.degToRad(this.camera.fov / 2))
    const unit = (2 * tan) / h // one pixel, per unit of depth
    const { d, x, y } = frame(f, v.yaw, v.pitch, free.w * 0.95 * unit, free.h * 0.95 * unit, v.zoom)
    const sway = this.kit.reduced ? 0 : Math.sin(t * 0.35) * 0.04
    const yaw = v.yaw + sway
    const cy = ((f.y0 ?? 0) + f.h) / 2
    this.camera.position.set(Math.sin(yaw) * Math.cos(v.pitch) * d, cy + Math.sin(v.pitch) * d, Math.cos(yaw) * Math.cos(v.pitch) * d)
    this.camera.lookAt(0, cy, 0)
    this.camera.aspect = w / h
    // put the middle of the content in the middle of the free area; this also updates the projection
    this.camera.setViewOffset(w, h, w / 2 - (free.x + free.w / 2) + x / unit, h / 2 - (free.y + free.h / 2) - y / unit, w, h)
  }
}
