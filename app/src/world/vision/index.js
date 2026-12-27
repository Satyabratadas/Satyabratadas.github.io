// Vision Mode: how a perception stack might see the island.
//
// This is SIMULATED perception. Boxes come from projecting real scene geometry through the real
// camera, distances from the car's position, occlusion and LiDAR from ray casts, and the path
// from the game's own drive model. No ML model runs here and no confidence scores are shown.
import * as THREE from 'three'
import { predictPath } from '../drive.js'
import { compileScene } from '../../shared/loading.js'
import { springTo } from '../../shared/motion.js'
import { GROUND_CLASSES, GroundOverlay, Lidar, PathRibbon } from './overlays.js'
import { TYPES, Tracker, clampRect, edgePoint, placeLabels, projectBox } from './perception.js'
import './vision.css'

const RATE = { high: 5600, medium: 3200, low: 1500 }
const FONT = '600 11px "JetBrains Mono", ui-monospace, monospace'
const FONT_SMALL = '500 10px "JetBrains Mono", ui-monospace, monospace'
const GLYPHS = 'ABCDEFGHKLMNPRSTUVXYZ0123456789/#'

const _v = new THREE.Vector3()
const _p = new THREE.Vector3()
const _size = new THREE.Vector3()
const _mvp = new THREE.Matrix4()
const _vp = new THREE.Matrix4()
const _inv = new THREE.Matrix4()
const IDENTITY = new THREE.Matrix4()

export class VisionMode {
  constructor({ scene, camera, renderer, composer, ctx, shards, player, getPhysics, getInput, getNearZone, quality, hud, isTouch, reducedMotion }) {
    Object.assign(this, { scene, camera, renderer, composer, player, shards, getPhysics, getInput, getNearZone, quality, isTouch, reducedMotion })
    this.on = false
    this.k = 0 // 0 = off, 1 = fully on
    this.exposure = renderer.toneMappingExposure
    this.tracker = new Tracker()
    this.sensor = new THREE.Vector3()

    this.objects = [
      ...ctx.zones.map((z) => ({ key: `zone-${z.id}`, name: z.title, type: 'zone', object: z.frame, box: z.bounds, inside: true, color: z.color, zone: z })),
      ...shards.map((s, i) => ({ key: `shard-${i}`, name: 'Data shard', type: 'shard', object: s.mesh, box: new THREE.Box3(new THREE.Vector3(-0.45, -0.45, -0.45), new THREE.Vector3(0.45, 0.45, 0.45)), shard: s })),
      ...ctx.percepts,
    ].map((o, i) => ({ ...o, order: i, sight: 1, checkedAt: -1, distance: 0, rect: { x0: 0, y0: 0, x1: 0, y1: 0 } }))

    this.group = new THREE.Group()
    this.group.name = 'vision'
    this.ground = new GroundOverlay(ctx, isTouch ? 1024 : 2048)
    this.lidar = new Lidar(isTouch ? RATE.low : RATE[quality.level])
    this.path = new PathRibbon()
    this.group.add(this.ground.mesh, this.lidar.points, this.path.mesh)
    this.group.visible = false
    scene.add(this.group)

    this.focus = null
    this.bracket = { at: [0, 0, 0, 0], vel: [0, 0, 0, 0], live: false }
    this.pulseAt = 0
    this.#buildHud(hud)
  }

  /** Compile the overlay shaders before the first toggle, so switching on never stutters. */
  prepare() {
    return compileScene(this.renderer, this.group, this.camera, this.composer.sceneTarget, { world: this.scene })
  }

  set(on, t) {
    if (this.on === on) return
    this.on = on
    document.body.classList.toggle('vision', on)
    this.panel.setAttribute('aria-hidden', String(!on))
    if (!on) return
    this.group.visible = true
    this.ground.uniforms.uReveal.value = this.reducedMotion ? 200 : 0
    this.pulseAt = t + 1.6
    this.bracket.live = false
    this.reservedAt = -1
  }

  update(dt, t) {
    this.k = Math.min(1, Math.max(0, this.k + (dt / (this.reducedMotion ? 0.01 : 0.45)) * (this.on ? 1 : -1)))
    const k = this.k * this.k * (3 - 2 * this.k)
    this.renderer.toneMappingExposure = this.exposure * (1 - 0.3 * k)
    if (!this.on && this.k === 0) {
      if (this.group.visible) {
        this.group.visible = false
        this.g.clearRect(0, 0, this.canvas.width, this.canvas.height)
      }
      return
    }
    const { player } = this
    const physics = this.getPhysics()
    this.sensor.set(player.pos.x, player.pos.y + 1.7, player.pos.z)

    const u = this.ground.uniforms
    u.uK.value = this.lidar.uniforms.uK.value = k
    u.uOrigin.value.set(player.pos.x, player.pos.z)
    u.uReveal.value = Math.min(200, u.uReveal.value + dt * 62)
    const since = (t - this.pulseAt) * 34
    u.uPulse.value = this.reducedMotion ? -1 : since
    if (since > 60) this.pulseAt = t + 0.5

    this.lidar.uniforms.uScale.value = this.renderer.getPixelRatio()
    if (this.on) this.lidar.update(dt, t, this.sensor, physics)
    else this.lidar.uniforms.uTime.value = t

    const path = predictPath({ x: player.pos.x, y: player.pos.y, z: player.pos.z, vy: player.vy, speed: player.speed, heading: player.heading, grounded: player.grounded }, this.getInput())
    const event = this.path.update(dt, t, path, physics)
    this.path.uniforms.uK.value = k * this.path.visible

    this.#detect(t, physics)
    this.#draw(dt, t, k)
    if (t - (this.textAt ?? -1) > 0.1) {
      this.textAt = t
      this.#updateHud(t, event)
    }
  }

  /* ------------------------------------------------------------ detection */

  #detect(t, physics) {
    const { camera } = this
    const w = window.innerWidth
    const h = window.innerHeight
    camera.updateMatrixWorld()
    _vp.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse)
    this.seen = []
    this.away = []
    this.hiddenCount = 0
    const near = this.getNearZone()

    for (const o of this.objects) {
      if (o.shard?.taken || o.gone?.()) continue
      const type = TYPES[o.type]
      const matrix = o.object ? o.object.matrixWorld : IDENTITY
      // range from the car to the nearest surface of the box, in metres
      _v.copy(this.sensor)
      if (o.object) {
        _v.applyMatrix4(_inv.copy(matrix).invert())
        o.box.clampPoint(_v, _p).applyMatrix4(matrix)
      } else o.box.clampPoint(_v, _p)
      o.distance = _p.distanceTo(this.sensor)
      if (o.distance > type.range) continue

      const r = projectBox(o.box, _mvp.multiplyMatrices(_vp, matrix), w, h)
      const big = r && Math.max(r.x1 - r.x0, r.y1 - r.y0) > 9
      if (!big) {
        if (!r && (o.type === 'zone' || (o.type === 'shard' && this.tracker.get(o.key)))) this.away.push(o)
        continue
      }
      if (t - o.checkedAt > 0.12 + (o.order % 5) * 0.015) {
        o.checkedAt = t
        o.sight = this.#lineOfSight(o, matrix, physics)
      }
      o.track = this.tracker.observe(o.key, o.sight > 0.2, t)
      if (!o.track) continue
      if (o.track.occluded) {
        this.hiddenCount++
        // keep showing where it was for a moment; places stay marked for as long as they matter
        if (t - o.track.seenAt > (o.type === 'zone' ? Infinity : 1.2)) continue
      }
      o.rect = clampRect(r, w, h)
      const off = Math.abs((r.x0 + r.x1) / 2 - w / 2) / w
      o.score = (o.distance * (0.6 + off * 1.6)) / type.weight + (o.track.occluded ? 30 : 0) - (o.zone && o.zone === near ? 100 : 0)
      this.seen.push(o)
    }
    this.seen.sort((a, b) => a.score - b.score)
    this.seen.length = Math.min(this.seen.length, this.isTouch ? 9 : 20)

    // the target only changes when something else is clearly better
    const best = this.seen.find((o) => ['zone', 'project', 'shard'].includes(o.type) && !o.track.occluded) ?? null
    const current = this.seen.includes(this.focus) && !this.focus.track.occluded ? this.focus : null
    if (!current || (best && best.score < current.score * 0.72 - 0.5)) this.focus = best
  }

  /** Share of a few points on the object that the camera can see past everything else. */
  #lineOfSight(o, matrix, physics) {
    if (!physics) return 1
    const eye = this.camera.position
    o.box.getSize(_size)
    const slack = Math.hypot(_size.x, _size.z) / 2 + (o.zone ? 1.5 : 0.8) // do not let an object hide itself
    let clear = 0
    const samples = [[0, 0.5], [0, 0.95], [-0.42, 0.6], [0.42, 0.6]]
    for (const [side, up] of samples) {
      _p.set(
        (o.box.min.x + o.box.max.x) / 2 + side * _size.x,
        o.box.min.y + up * _size.y,
        (o.box.min.z + o.box.max.z) / 2 + side * _size.z,
      ).applyMatrix4(matrix)
      _v.subVectors(_p, eye)
      const len = _v.length()
      _v.divideScalar(len)
      const hit = physics.range(eye, _v.x, _v.y, _v.z, len)
      if (!hit || hit.distance > len - slack * (o.object ? o.object.matrixWorld.getMaxScaleOnAxis() : 1)) clear++
    }
    return clear / samples.length
  }

  /* ------------------------------------------------------------ 2D overlay */

  #resize() {
    const dpr = Math.min(window.devicePixelRatio, this.quality.level === 'low' ? 1 : 2)
    const w = Math.round(window.innerWidth * dpr)
    const h = Math.round(window.innerHeight * dpr)
    if (this.canvas.width !== w || this.canvas.height !== h) {
      this.canvas.width = w
      this.canvas.height = h
    }
    this.g.setTransform(dpr, 0, 0, dpr, 0, 0)
  }

  /** Rectangles of HUD elements that labels must stay clear of. Layout is read once a second. */
  #reserved(t) {
    if (t - (this.reservedAt ?? -1) > 1 || !this.reservedRects) {
      this.reservedAt = t
      this.reservedRects = ['.id-block', '.toolbar', '#vision-hud', '#dock', '.map-wrap', '#facecam.open', '#prompt.show', '.touch-btns', '#joy', '#panel.open']
        .map((s) => document.querySelector(s)?.getBoundingClientRect())
        .filter((r) => r?.width)
        .map((r) => ({ x0: r.left, y0: r.top, x1: r.right, y1: r.bottom }))
    }
    return this.reservedRects
  }

  #draw(dt, t, k) {
    const { g } = this
    const w = window.innerWidth
    const h = window.innerHeight
    this.#resize()
    g.clearRect(0, 0, w, h)
    g.globalAlpha = k
    g.lineJoin = 'round'

    const pulse = this.ground.uniforms.uPulse.value
    for (const o of this.seen) {
      const color = o.color ?? TYPES[o.type].color
      const age = t - o.track.since
      const enter = this.reducedMotion ? 1 : Math.min(1, age / 0.32)
      const e = 1 - (1 - enter) ** 3
      const grow = (1 - e) * 26
      const r = { x0: o.rect.x0 - grow, y0: o.rect.y0 - grow, x1: o.rect.x1 + grow, y1: o.rect.y1 + grow }
      const swept = pulse > 0 ? Math.exp(-(((pulse - o.distance) / 1.6) ** 2)) : 0
      const quiet = o.type === 'obstacle'
      g.globalAlpha = k * e * (o.track.occluded ? 0.4 : quiet ? 0.6 : 0.95)
      this.#box(r, color, { dashed: o.track.occluded, heavy: swept, thin: quiet })
    }
    this.#drawFocus(dt, t, k)
    // arrows first: labels then keep clear of them
    const arrows = this.#drawAway(t, k, w, h)
    this.#drawLabels(t, k, w, h, arrows)
    g.globalAlpha = 1
  }

  #box(r, color, { dashed, heavy, thin }) {
    const { g } = this
    const bw = r.x1 - r.x0
    const bh = r.y1 - r.y0
    const c = Math.max(4, Math.min(18, Math.min(bw, bh) * 0.28))
    g.strokeStyle = color
    if (!thin) {
      g.lineWidth = 1
      const a = g.globalAlpha
      g.globalAlpha = a * (0.28 + heavy * 0.5)
      g.setLineDash(dashed ? [4, 5] : [])
      g.strokeRect(r.x0, r.y0, bw, bh)
      g.setLineDash([])
      g.globalAlpha = a
    }
    if (dashed) return
    g.lineWidth = (thin ? 1.2 : 2) + heavy * 1.5
    g.beginPath()
    for (const [x, y, sx, sy] of [[r.x0, r.y0, 1, 1], [r.x1, r.y0, -1, 1], [r.x1, r.y1, -1, -1], [r.x0, r.y1, 1, -1]]) {
      g.moveTo(x + sx * c, y)
      g.lineTo(x, y)
      g.lineTo(x, y + sy * c)
    }
    g.stroke()
  }

  /** Large sprung brackets around the current target, plus a beam from the car to it. */
  #drawFocus(dt, t, k) {
    const o = this.focus
    const b = this.bracket
    if (!o) {
      b.live = false
      return
    }
    const pad = 9 + (this.reducedMotion ? 0 : Math.sin(t * 3.4) * 1.6)
    const target = [o.rect.x0 - pad, o.rect.y0 - pad, o.rect.x1 + pad, o.rect.y1 + pad]
    if (!b.live) {
      const cx = (target[0] + target[2]) / 2
      const cy = (target[1] + target[3]) / 2
      b.at = [cx - 220, cy - 160, cx + 220, cy + 160]
      b.vel = [0, 0, 0, 0]
      b.live = true
    }
    if (this.reducedMotion) b.at = target
    else springTo(b.at, b.vel, target, dt, 520, 30)
    const [x0, y0, x1, y1] = b.at
    const { g } = this
    const color = o.color ?? TYPES[o.type].color
    const c = Math.max(12, Math.min(34, (x1 - x0) * 0.22, (y1 - y0) * 0.3))
    g.globalAlpha = k
    g.strokeStyle = '#f8fafc'
    g.lineWidth = 3
    g.lineCap = 'round'
    g.beginPath()
    for (const [x, y, sx, sy] of [[x0, y0, 1, 1], [x1, y0, -1, 1], [x1, y1, -1, -1], [x0, y1, 1, -1]]) {
      g.moveTo(x + sx * c, y)
      g.lineTo(x, y)
      g.lineTo(x, y + sy * c)
    }
    g.stroke()
    g.lineCap = 'butt'

    // beam: a faint curve with a bright pulse running from the car to the target
    _v.copy(this.sensor).project(this.camera)
    if (_v.z > 1) return
    const sx = (_v.x * 0.5 + 0.5) * window.innerWidth
    const sy = (0.5 - _v.y * 0.5) * window.innerHeight
    const ex = (x0 + x1) / 2
    const ey = Math.min(y1, sy - 20)
    const length = Math.hypot(ex - sx, ey - sy)
    if (length < 50) return
    const mx = (sx + ex) / 2
    const my = (sy + ey) / 2 - Math.min(90, length * 0.22)
    const curve = () => {
      g.beginPath()
      g.moveTo(sx, sy)
      g.quadraticCurveTo(mx, my, ex, ey)
      g.stroke()
    }
    g.strokeStyle = color
    g.lineWidth = 1.5
    g.globalAlpha = k * 0.3
    curve()
    if (this.reducedMotion) return
    g.globalAlpha = k * 0.95
    g.lineWidth = 2.5
    const run = length * 1.15
    g.setLineDash([Math.min(70, run * 0.25), run])
    g.lineDashOffset = -((t * 0.75) % 1) * run
    curve()
    g.setLineDash([])
  }

  #drawLabels(t, k, w, h, arrows) {
    const { g } = this
    const labelled = this.seen.filter((o) => o.type !== 'obstacle' || o.distance < 9).slice(0, this.isTouch ? 5 : 12)
    // the target is described first, so it always gets a label
    if (this.focus) labelled.sort((a, b) => (b === this.focus) - (a === this.focus))
    for (const o of labelled) {
      o.lines = [o.name.toUpperCase(), `ID ${o.track.id}  ${o.track.occluded ? 'OCCLUDED' : `${o.distance.toFixed(1)} m`}`]
      const width = Math.max(this.#measure(o.lines[0], FONT), this.#measure(o.lines[1], FONT_SMALL))
      o.lw = Math.ceil(width) + 17
      o.lh = 31
    }
    placeLabels(labelled, [...this.#reserved(t), ...arrows], w, h)
    for (const o of labelled) {
      if (!o.at) continue
      const { x, y } = o.at
      g.globalAlpha = k * (o.track.occluded ? 0.6 : 1)
      g.fillStyle = 'rgba(6, 10, 24, 0.82)'
      g.fillRect(x, y, o.lw, o.lh)
      g.fillStyle = o.color ?? TYPES[o.type].color
      g.fillRect(x, y, 2, o.lh)
      g.textBaseline = 'top'
      g.font = FONT
      g.fillStyle = '#f1f5f9'
      g.fillText(o.lines[0], x + 9, y + 4)
      g.font = FONT_SMALL
      g.fillStyle = '#a9b8cc'
      g.fillText(o.lines[1], x + 9, y + 18)
    }
  }

  #measure(text, font) {
    this.widths ??= new Map()
    const key = font + text.replace(/\d/g, '0') // digits share one width in this font
    if (!this.widths.has(key)) {
      this.g.font = font
      this.widths.set(key, this.g.measureText(text).width)
    }
    return this.widths.get(key)
  }

  /** Arrows at the edge of the view for known things that are not in it. Returns their rectangles. */
  #drawAway(t, k, w, h) {
    const { g } = this
    const list = this.away.sort((a, b) => a.distance - b.distance).slice(0, this.isTouch ? 2 : 4)
    const inset = { x: 26, top: 74, bottom: this.isTouch ? 130 : 150 }
    const reserved = this.#reserved(t)
    const drawn = []
    for (const o of list) {
      _v.copy(o.zone ? o.zone.landmark : o.object.position)
      if (o.zone) _v.y = 5
      _v.applyMatrix4(this.camera.matrixWorldInverse)
      const p = edgePoint(_v, w, h, inset)
      const id = this.tracker.get(o.key)?.id
      const text = `${id ? `${id}  ` : ''}${Math.round(o.distance)} m`
      const tw = this.#measure(text, FONT_SMALL)
      const right = p.x > w / 2
      const area = () => ({ x0: p.x - (right ? tw + 20 : 10), x1: p.x + (right ? 10 : tw + 20), y0: p.y - 10, y1: p.y + 10 })
      const inside = (r) => {
        const a = area()
        return a.x0 < r.x1 + 6 && a.x1 > r.x0 - 6 && a.y0 < r.y1 + 6 && a.y1 > r.y0 - 6
      }
      const block = reserved.find(inside)
      if (block) p.y = block.y1 + 30 < h - inset.bottom ? block.y1 + 30 : block.y0 - 30
      if (reserved.some(inside) || drawn.some(inside)) continue
      const plate = area()
      drawn.push(plate)
      g.globalAlpha = k
      g.fillStyle = 'rgba(6, 10, 24, 0.72)'
      g.fillRect(plate.x0, plate.y0, plate.x1 - plate.x0, plate.y1 - plate.y0)
      const color = o.color ?? TYPES[o.type].color
      g.globalAlpha = k * 0.9
      g.save()
      g.translate(p.x, p.y)
      g.rotate(p.angle)
      g.fillStyle = color
      g.beginPath()
      g.moveTo(9, 0)
      g.lineTo(-5, -7)
      g.lineTo(-1, 0)
      g.lineTo(-5, 7)
      g.closePath()
      g.fill()
      g.restore()
      g.font = FONT_SMALL
      g.fillStyle = '#e2e8f0'
      g.textBaseline = 'middle'
      g.fillText(text, right ? p.x - tw - 14 : p.x + 14, p.y)
    }
    return drawn
  }

  /* ------------------------------------------------------------ readout */

  #buildHud(hud) {
    this.canvas = document.createElement('canvas')
    this.canvas.id = 'vision-canvas'
    this.canvas.setAttribute('aria-hidden', 'true')
    this.g = this.canvas.getContext('2d')
    hud.prepend(this.canvas)
    this.panel = document.createElement('section')
    this.panel.id = 'vision-hud'
    this.panel.className = 'glass'
    this.panel.setAttribute('aria-label', 'Vision Mode readout')
    this.panel.setAttribute('aria-hidden', 'true')
    this.panel.innerHTML = `
      <header><b>Vision Mode</b><span>Simulated</span></header>
      <dl class="v-target">
        <div class="v-wide"><dt>Object</dt><dd data-v="object"></dd></div>
        <div><dt>Track ID</dt><dd data-v="id"></dd></div>
        <div><dt>Distance</dt><dd data-v="distance"></dd></div>
        <div class="v-wide"><dt>Type</dt><dd data-v="type"></dd></div>
        <div class="v-wide"><dt>Action</dt><dd data-v="action"></dd></div>
      </dl>
      <dl class="v-stats">
        <div><dt>In view</dt><dd data-v="tracks"></dd></div>
        <div><dt>Occluded</dt><dd data-v="hidden"></dd></div>
        <div><dt>LiDAR</dt><dd data-v="lidar"></dd></div>
        <div><dt>Path</dt><dd data-v="path"></dd></div>
      </dl>
      <ul class="v-legend" aria-label="Ground classes">${GROUND_CLASSES.map(([n, c]) => `<li style="--c:${c}">${n}</li>`).join('')}</ul>
      <p class="v-note">Calculated from the 3D scene, not by an ML model.</p>`
    hud.append(this.panel)
    this.out = Object.fromEntries([...this.panel.querySelectorAll('[data-v]')].map((el) => [el.dataset.v, el]))
  }

  #write(name, text) {
    if (this.out[name].textContent !== text) this.out[name].textContent = text
  }

  #action(o) {
    const press = this.isTouch ? 'TAP OPEN' : 'PRESS E'
    if (o.type === 'zone') return this.getNearZone() === o.zone ? press : 'DRIVE INTO THE BEAM'
    if (o.type === 'project') return this.isTouch ? 'TAP THE SCREEN' : 'CLICK THE SCREEN'
    return 'DRIVE THROUGH IT'
  }

  #updateHud(t, event) {
    const o = this.focus
    if (o !== this.shownFocus) {
      this.shownFocus = o
      this.decodeFrom = t
      this.panel.style.setProperty('--vc', o ? (o.color ?? TYPES[o.type].color) : '#64748b')
    }
    const name = o ? o.name.toUpperCase() : 'SEARCHING'
    // names resolve left to right when the target changes
    const known = this.reducedMotion ? name.length : Math.floor((t - this.decodeFrom) * 34)
    this.#write('object', known >= name.length ? name : [...name].map((c, i) => (i < known || c === ' ' ? c : GLYPHS[Math.floor(Math.random() * GLYPHS.length)])).join(''))
    this.#write('id', o ? o.track.id : '---')
    this.#write('distance', o ? `${o.distance.toFixed(1)} m` : '---')
    this.#write('type', o ? TYPES[o.type].label : 'NO TARGET IN VIEW')
    this.#write('action', o ? this.#action(o) : 'KEEP EXPLORING')
    this.#write('tracks', String(this.seen.filter((x) => !x.track.occluded).length))
    this.#write('hidden', String(this.hiddenCount))
    this.#write('lidar', this.getPhysics() ? `${(this.lidar.returns / 1000).toFixed(1)}k pts/s` : 'offline')
    this.#write('path', !event ? 'clear' : `${event.kind} ${event.t.toFixed(1)} s`)
    this.out.path.classList.toggle('v-risk', !!event)
  }
}
