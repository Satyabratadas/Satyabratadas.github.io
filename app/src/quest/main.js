// The Chronicle: an on-foot, ancient-world take on the portfolio.
// Walk a sunlit valley, read the temples, light six flames and gather sun relics.
import * as THREE from 'three'
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js'
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js'
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js'
import { GTAOPass } from 'three/examples/jsm/postprocessing/GTAOPass.js'
import { Pass } from 'three/examples/jsm/postprocessing/Pass.js'
import { buildWorld, SITES, WATER_Y, HERO_H, HERO_RADIUS, overPond } from './world.js'
import { buildHero, animateHero, animateMantle, footOf, playOnce } from './hero.js'
import { Nature } from './nature/index.js'
import { SunShafts } from './nature/shafts.js'
import { dress, installHaze } from './nature/surface.js'
import { SUN_DIR, WIND, gustAt, weather } from './nature/weather.js'
import { Inscriptions } from './rites/inscriptions.js'
import { flameRite } from './rites/ignite.js'
import { Seal } from './rites/seal.js'
import { QuestSound } from './audio.js'
import { renderPanel } from '../world/panels.js'
import { bindStatsPanel } from '../world/live.js'
import { icon } from '../world/icons.js'
import { Quality, isSoftwareRenderer } from '../shared/quality.js'
import { Pipeline, followShadow, setShadowSize } from '../shared/pipeline.js'
import { LoadProgress, compileScene, gpuIdle, trackAssets, uploadTextures, warmUp } from '../shared/loading.js'
import { createRenderer, guardContext, showFallback } from '../shared/fallback.js'
import { Progress } from '../shared/progress.js'
import { arrivedFrom, onReturn, passTo } from '../shared/portal.js'
import { mountSaved } from '../shared/saved.js'
import { Sequence, skips } from '../shared/sequence.js'
import { isForControl, mountGraphicsMenu, releaseFocusAfterClick, pauseSoundWhenHidden } from '../shared/hud.js'
import '../world/world.css'
import './quest.css'

const $ = (s) => document.querySelector(s)
const isTouch = window.matchMedia('(pointer: coarse)').matches
const lowPower = isTouch || (navigator.hardwareConcurrency ?? 8) <= 4
const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches
if (isTouch) document.body.classList.add('is-touch')

const TEMPLE = {
  about: { name: 'Shrine of Origins', lore: 'The Shrine of Origins. Every chronicle begins with a name, and a face. Touch the crystal to learn who the Seeker is.', spawn: 15 },
  experience: { name: 'Hall of Chronicles', lore: 'The Hall of Chronicles. Each stele marks a chapter of his craft, and they grow taller as the story nears the present day.', spawn: 17 },
  projects: { name: "Artisan's Gallery", lore: "The Artisan's Gallery. The murals within show works his own hands have forged. Study any one of them.", spawn: 19 },
  hackathons: { name: 'Ziggurat of Trials', lore: 'The Ziggurat of Trials. Climb the great stair. The golden chalices at the summit mark contests he has won.', spawn: 21.5 },
  skills: { name: 'Garden of Runes', lore: 'The Garden of Runes. Every stone bears the name of a tool he has mastered, beneath the Tree of Knowledge.', spawn: 17 },
  contact: { name: 'Signal Tower', lore: 'The Signal Tower. Climb the spiral to its summit and light the beacon, and your message will reach him.', spawn: 13 },
}

/* ================================================================ renderer */

installHaze() // before the first shader is built

const canvas = $('#scene')
const renderer = createRenderer(THREE, canvas)
const quality = new Quality({
  lowPower,
  software: isSoftwareRenderer(renderer.getContext()),
  levels: {
    // shafts: samples per ray · mirror: pond reflection as a share of the screen · motes and life: 0 to 1
    high: { samples: 4, shadow: 4096, ao: 0.5, bloom: 1, grass: 1, shafts: 14, mirror: 0.5, motes: 1, life: 1 },
    medium: { samples: 2, shadow: 2048, ao: 0.4, bloom: 0.75, grass: 0.65, shafts: 8, mirror: 0.35, motes: 0.6, life: 0.7 },
    low: { samples: 0, shadow: 1024, ao: 0, bloom: 0.5, grass: 0.3, shafts: 0, mirror: 0, motes: 0.35, life: 0.45 },
  },
  onChange: () => applyQuality(),
})
renderer.setPixelRatio(quality.pixelRatio)
renderer.setSize(window.innerWidth, window.innerHeight)
renderer.shadowMap.enabled = true
renderer.shadowMap.type = THREE.PCFShadowMap
renderer.toneMapping = THREE.ACESFilmicToneMapping
renderer.toneMappingExposure = 0.62

const scene = new THREE.Scene()
scene.fog = new THREE.Fog('#d9b496', 70, 340)
const camera = new THREE.PerspectiveCamera(50, window.innerWidth / window.innerHeight, 0.1, 1500)
camera.position.set(0, 44, 97) // on the intro orbit, with the valley in view

const composer = new Pipeline(renderer, quality.settings.samples)
composer.addPass(new RenderPass(scene, camera))

// ambient occlusion: contact shadows in corners, under columns and between stones.
// Sky, fire, particles and water are hidden while the AO pass draws its normals.
class Toggle extends Pass {
  constructor(fn) {
    super()
    this.needsSwap = false
    this.fn = fn
  }
  render() {
    this.fn()
  }
}
const fxObjects = []
const visibleFx = []
let gtao = null
if (!lowPower) {
  gtao = new GTAOPass(scene, camera, window.innerWidth, window.innerHeight)
  gtao.updateGtaoMaterial({ radius: 1.4, distanceExponent: 1.6, thickness: 1.5, scale: 1.1, samples: 12 })
  gtao.updatePdMaterial({ lumaPhi: 10, depthPhi: 2, normalPhi: 3, radius: 5, rings: 2, samples: 12 })
  gtao.blendIntensity = 0.85
  composer.addPass(new Toggle(() => {
    for (const object of fxObjects) {
      if (!object?.visible) continue
      object.visible = false
      visibleFx.push(object)
    }
  }))
  composer.addPass(gtao)
  composer.addPass(new Toggle(() => {
    for (const object of visibleFx) object.visible = true
    visibleFx.length = 0
  }))
}
let shafts = null // needs the depth the AO pass draws, so phones go without
const bloom = new UnrealBloomPass(new THREE.Vector2(window.innerWidth, window.innerHeight), 0.45, 0.5, 5)
composer.addPass(bloom)
composer.addPass(new OutputPass())

/* ================================================================ lights */

const skyLight = new THREE.HemisphereLight('#c9d4ff', '#6a5236', 1.1)
scene.add(skyLight)
const sun = new THREE.DirectionalLight('#ffc98e', 5.2)
sun.castShadow = true
sun.shadow.mapSize.setScalar(quality.settings.shadow)
Object.assign(sun.shadow.camera, { left: -40, right: 40, top: 40, bottom: -40, near: 1, far: 260 })
sun.shadow.bias = -0.0003
sun.shadow.normalBias = 0.04
sun.shadow.radius = 3
scene.add(sun, sun.target)
if (gtao) {
  shafts = new SunShafts({ camera, sun, depth: () => gtao.enabled && gtao.depthTexture })
  composer.insertPass(shafts, composer.passes.indexOf(bloom))
}
const SUN_OFFSET = SUN_DIR.clone().multiplyScalar(110)

function applyQuality() {
  const s = quality.settings
  composer.setSamples(s.samples)
  setShadowSize(sun, s.shadow)
  if (gtao) gtao.enabled = s.ao > 0
  shafts?.setSteps(s.shafts)
  if (ctx.grass) ctx.grass.density = s.grass
  onResize()
  refreshGraphicsMenu()
}

// a small pool of flickering firelights, handed to the flames nearest the hero
const fireLights = Array.from({ length: lowPower ? 3 : 6 }, () => {
  const l = new THREE.PointLight('#ff8f45', 0, 16, 2)
  scene.add(l)
  return l
})

/* ================================================================ state */

const manager = new THREE.LoadingManager()
const ctx = { scene, manager, lowPower, updaters: [] }
const sound = new QuestSound()

let nature = null // the living side of the valley, once it is built
let inscriptions = null // the carvings that light up with the flames
let discoveries = null // the optional puzzles, loaded in the background
let discoveriesTried = 0
let passage = null // the quest's ending and the way to the other world, loaded when it comes near
const progress = new Progress('quest')

const hero = buildHero({ manager, dress })
scene.add(hero.root, hero.blob)
hero.root.userData.dynamic = true

const SPAWN = { x: 2.5, z: 10.5, facing: Math.PI }
const P = {
  pos: new THREE.Vector3(SPAWN.x, 0.2, SPAWN.z),
  vel: new THREE.Vector3(),
  vy: 0,
  facing: SPAWN.facing,
  grounded: true,
  air: 0,
  jumped: false,
  mantle: null,
  coyote: 0,
  jumpBuf: 0,
  visY: 0.2,
  speed: 0,
  wading: false,
  swimming: false,
}
const cam = { yaw: 0, pitch: 0.24, dist: 5.6, wantDist: 5.6, curDist: 5.6, dragging: false }
let state = 'loading' // loading | intro | cine | play
let panelOpen = false
let helpOpen = false
let welcomePending = false
let elapsed = 0
const focus = new THREE.Vector3() // where shadows and firelight are needed: the hero, or what a cinematic shows

/* ================================================================ particles */

const MAX_P = 700
const pMesh = new THREE.InstancedMesh(new THREE.OctahedronGeometry(1, 0), new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }), MAX_P)
pMesh.frustumCulled = false
pMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage)
scene.add(pMesh)
const parts = Array.from({ length: MAX_P }, () => ({ life: 0, max: 1, p: new THREE.Vector3(), v: new THREE.Vector3(), size: 0.2, grav: 0, drag: 0.8 }))
let pCursor = 0
const _m = new THREE.Matrix4()
const _q = new THREE.Quaternion()
const _s = new THREE.Vector3()
const _c = new THREE.Color()
const _e = new THREE.Euler()
for (let i = 0; i < MAX_P; i++) {
  pMesh.setMatrixAt(i, _m.makeScale(0, 0, 0))
  pMesh.setColorAt(i, _c.set('#ffffff'))
}
function emit(pos, vel, color, life, size, grav = 0, drag = 0.8) {
  const i = pCursor
  pCursor = (pCursor + 1) % MAX_P
  const p = parts[i]
  p.p.copy(pos)
  p.v.copy(vel)
  p.life = p.max = life
  p.size = size
  p.grav = grav
  p.drag = drag
  pMesh.setColorAt(i, color)
  pMesh.instanceColor.needsUpdate = true
}
function burst(pos, color, n = 28, speed = 6, size = 0.12, grav = 6, life = 1.2) {
  const c = new THREE.Color(color).multiplyScalar(6)
  for (let i = 0; i < n; i++) {
    const v = new THREE.Vector3(Math.random() - 0.5, Math.random() * 0.9 + 0.2, Math.random() - 0.5).normalize().multiplyScalar(speed * (0.4 + Math.random() * 0.6))
    emit(pos, v, c, life * (0.6 + Math.random() * 0.6), size, grav)
  }
}
function updateParticles(dt) {
  for (let i = 0; i < MAX_P; i++) {
    const p = parts[i]
    if (p.life <= 0) continue
    p.life -= dt
    p.v.y -= p.grav * dt
    p.v.multiplyScalar(1 - dt * p.drag)
    p.p.addScaledVector(p.v, dt)
    const k = Math.max(0, p.life / p.max) * p.size
    _q.setFromEuler(_e.set(p.life * 4, p.life * 3, 0))
    pMesh.setMatrixAt(i, _m.compose(p.p, _q, _s.set(k, k, k)))
  }
  pMesh.instanceMatrix.needsUpdate = true
}

fxObjects.push(pMesh, hero.blob)

/* ================================================================ input */

const keys = new Set()
const joy = { x: 0, y: 0, active: false }
const MOVE_KEYS = ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space']
window.addEventListener('keydown', (e) => {
  if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement || isForControl(e)) return
  if (MOVE_KEYS.includes(e.code) && !panelOpen) e.preventDefault()
  if (state === 'intro' && (e.code === 'Enter' || e.code === 'Space')) return start()
  if (state === 'cine') return skips(e, cine) ? cine.skip() : undefined
  if (state === 'riddle') return discoveries.key(e)
  if (helpOpen) {
    if (['Escape', 'Enter', 'Space', 'KeyH'].includes(e.code)) closeHelp()
    return
  }
  if (e.code === 'Escape') {
    if (panelOpen) closePanel()
    else if (dlg.active) closeDialog()
    return
  }
  if (panelOpen) return
  keys.add(e.code)
  if (e.code === 'KeyE' || e.code === 'Enter') useKey()
  if (e.code === 'Space' && !e.repeat) P.jumpBuf = 0.15
  if (e.code === 'KeyH') openHelp()
  if (e.code === 'KeyR') respawn()
})
window.addEventListener('keyup', (e) => keys.delete(e.code))
window.addEventListener('blur', () => keys.clear())
pauseSoundWhenHidden(sound)
const down = (...c) => c.some((k) => keys.has(k))

// Mouse look. Click the scene to capture the cursor (pointer lock): moving the mouse
// then turns the camera freely; Esc frees it. Click-and-drag also works anywhere.
let locked = false
let drag = null
const PITCH_MIN = -0.35
const PITCH_MAX = 1.2
const look = (dx, dy, k) => {
  cam.yaw -= dx * k
  cam.pitch = THREE.MathUtils.clamp(cam.pitch + dy * k * 0.85, PITCH_MIN, PITCH_MAX)
}
const canLook = () => state === 'play' && !panelOpen && !helpOpen
function requestLock() {
  if (isTouch || locked || !canLook() || !canvas.requestPointerLock) return
  try {
    const r = canvas.requestPointerLock()
    if (r && r.catch) r.catch(() => {})
  } catch {
    // the browser refused (e.g. too soon after Esc); dragging still works
  }
}
function releaseLock() {
  if (document.pointerLockElement) document.exitPointerLock()
}
document.addEventListener('pointerlockchange', () => {
  locked = document.pointerLockElement === canvas
  document.body.classList.toggle('mouse-locked', locked)
  keys.clear()
})
document.addEventListener('mousemove', (e) => {
  if (locked) look(e.movementX, e.movementY, 0.0026)
})
canvas.addEventListener('pointerdown', (e) => {
  if (state === 'cine') return cine.skip()
  if (state === 'riddle') return discoveries.tap(e)
  if (locked) return
  drag = { id: e.pointerId, x: e.clientX, y: e.clientY, moved: 0 }
  cam.dragging = true
  canvas.setPointerCapture(e.pointerId)
})
canvas.addEventListener('pointermove', (e) => {
  if (locked || !drag || e.pointerId !== drag.id) return
  const dx = e.clientX - drag.x
  const dy = e.clientY - drag.y
  drag.x = e.clientX
  drag.y = e.clientY
  drag.moved += Math.abs(dx) + Math.abs(dy)
  look(dx, dy, 0.0055)
})
const endDrag = (e) => {
  if (!drag || e.pointerId !== drag.id) return
  // a click (not a drag) with the mouse captures the cursor for free look
  if (e.type === 'pointerup' && e.pointerType === 'mouse' && drag.moved < 6) requestLock()
  drag = null
  cam.dragging = false
}
canvas.addEventListener('pointerup', endDrag)
canvas.addEventListener('pointercancel', endDrag)
canvas.addEventListener(
  'wheel',
  (e) => {
    e.preventDefault()
    cam.wantDist = THREE.MathUtils.clamp(cam.wantDist + e.deltaY * 0.008, 2.4, 14)
  },
  { passive: false },
)

if (isTouch) {
  const base = $('#joy')
  const knob = $('#joy-knob')
  let id = null
  const R = 50
  const set = (e) => {
    const r = base.getBoundingClientRect()
    let dx = e.clientX - (r.left + r.width / 2)
    let dy = e.clientY - (r.top + r.height / 2)
    const len = Math.hypot(dx, dy)
    if (len > R) {
      dx = (dx / len) * R
      dy = (dy / len) * R
    }
    knob.style.transform = `translate(${dx}px, ${dy}px)`
    joy.x = dx / R
    joy.y = dy / R
  }
  base.addEventListener('pointerdown', (e) => {
    id = e.pointerId
    base.setPointerCapture(id)
    joy.active = true
    set(e)
  })
  base.addEventListener('pointermove', (e) => e.pointerId === id && set(e))
  const end = (e) => {
    if (e.pointerId !== id) return
    id = null
    joy.active = false
    joy.x = joy.y = 0
    knob.style.transform = ''
  }
  base.addEventListener('pointerup', end)
  base.addEventListener('pointercancel', end)
  $('#t-jump').addEventListener('pointerdown', () => (P.jumpBuf = 0.15))
  $('#t-act').addEventListener('pointerdown', () => useKey())
}

/* ================================================================ HUD */

const hud = $('#hud')
const promptEl = $('#prompt')
const panel = $('#panel')
const panelBody = $('#panel-body')
const toastEl = $('#toast')
const fade = $('#fade')

for (const el of document.querySelectorAll('[data-icon]')) el.insertAdjacentHTML('afterbegin', icon(el.dataset.icon))
for (const li of document.querySelectorAll('#help li[data-icon]')) li.classList.add('has-icon')

function toast(html, ms = 2800) {
  toastEl.innerHTML = html
  toastEl.classList.add('show')
  clearTimeout(toast.t)
  toast.t = setTimeout(() => toastEl.classList.remove('show'), ms)
}

// quest log
const questList = $('#quest-list')
questList.innerHTML = SITES.map(
  (s) =>
    `<li><button data-zone="${s.id}" style="--zc:${s.color}" title="Travel to the ${TEMPLE[s.id].name}">
      <span class="q-flame"></span>
      <span class="q-name"><b>${TEMPLE[s.id].name}</b><small>${s.label}</small></span>
      <span class="q-go">${icon('pointer', 14)}</span>
    </button></li>`,
).join('')
questList.addEventListener('click', (e) => {
  const b = e.target.closest('button[data-zone]')
  if (b) travelTo(b.dataset.zone)
})
$('#quest-toggle').addEventListener('click', () => $('#quest-log').classList.toggle('collapsed'))
if (isTouch && matchMedia('(max-width: 860px), (max-height: 500px)').matches) $('#quest-log').classList.add('collapsed')
$('#btn-stats').addEventListener('click', () => state === 'play' && openPanel('stats'))

// compass
const compass = $('#compass-strip')
const marks = [
  ...['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'].map((t, i) => ({ b: (i * Math.PI) / 4, html: `<span class="c-dir ${t.length === 1 ? 'major' : ''}">${t}</span>` })),
  ...SITES.map((s) => ({ b: Math.atan2(s.x, -s.z), site: s, html: `<span class="c-site" style="--zc:${s.color}">${icon(s.id, 16)}<em></em></span>` })),
]
function addMark(m) {
  if (!marks.includes(m)) marks.push(m)
  m.el = document.createElement('div')
  m.el.className = 'c-mark'
  m.el.innerHTML = m.html
  compass.appendChild(m.el)
  m.dist = m.el.querySelector('em')
}
marks.forEach(addMark)
function updateCompass() {
  const heading = -cam.yaw
  for (const m of marks) {
    let b = m.b
    if (m.site) {
      const l = ctx.landmarks[m.site.id]
      b = Math.atan2(l.x - P.pos.x, -(l.z - P.pos.z))
      const d = Math.hypot(l.x - P.pos.x, l.z - P.pos.z)
      m.dist.textContent = d > 12 ? `${Math.round(d)}m` : ''
      m.el.classList.toggle('lit', lit.has(m.site.id))
    }
    let rel = b - heading
    rel = Math.atan2(Math.sin(rel), Math.cos(rel))
    const show = Math.abs(rel) < 1.6
    m.el.style.opacity = show ? String(1 - Math.max(0, Math.abs(rel) - 1.1) / 0.5) : '0'
    m.el.style.transform = `translateX(${(rel / 1.6) * 50}cqw)`
  }
}

// panels
const EXTRA = { stats: { name: 'Live Feed', label: 'Live Stats', color: '#4ade80' } }
let unbindPanel = null
let pendingFlame = null
function openPanel(id, focus) {
  const site = SITES.find((s) => s.id === id)
  const meta = site ? { name: TEMPLE[id].name, label: site.label, color: site.color } : EXTRA[id]
  if (!meta) return
  keys.clear()
  releaseLock()
  panel.style.setProperty('--zc', meta.color)
  $('#panel-eyebrow').textContent = meta.name
  $('#panel-title').textContent = meta.label
  unbindPanel?.()
  panelBody.innerHTML = renderPanel(id, focus)
  unbindPanel = id === 'stats' ? bindStatsPanel(panelBody) : null
  panelBody.scrollTop = 0
  panel.classList.add('open')
  panel.setAttribute('aria-hidden', 'false')
  panelOpen = true
  document.body.classList.add('panel-open')
  sound.play('open')
  history.replaceState(null, '', `#${id}`)
  if (site && !lit.has(id)) pendingFlame = id
  if (focus !== undefined) setTimeout(() => panelBody.querySelector(`[data-focus="${focus}"]`)?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 380)
  $('#panel-close').focus({ preventScroll: true })
}
function closePanel() {
  unbindPanel?.()
  unbindPanel = null
  panel.classList.remove('open')
  panel.setAttribute('aria-hidden', 'true')
  panelOpen = false
  document.body.classList.remove('panel-open')
  sound.play('close')
  history.replaceState(null, '', location.pathname)
  canvas.focus({ preventScroll: true })
  if (pendingFlame) {
    const id = pendingFlame
    pendingFlame = null
    setTimeout(() => lightFlame(id), 350)
  }
}
$('#panel-close').addEventListener('click', closePanel)

// help
const helpEl = $('#help')
function openHelp() {
  releaseLock()
  helpOpen = true
  refreshSaved()
  keys.clear()
  helpEl.classList.add('open')
  helpEl.setAttribute('aria-hidden', 'false')
  $('#help-ok').focus({ preventScroll: true })
}
function closeHelp() {
  helpOpen = false
  helpEl.classList.remove('open')
  helpEl.setAttribute('aria-hidden', 'true')
  localStorage.setItem('sd_quest_help', '1')
  canvas.focus({ preventScroll: true })
  if (welcomePending) {
    welcomePending = false
    welcome()
  }
}
const refreshSaved = mountSaved($('#help-saved'), {
  summary() {
    if (progress.empty) return ''
    const { found } = progress.data
    return `Kept in this browser: ${lit.size} of ${SITES.length} flames, ${relicsTaken} of ${ctx.relics.length} sun relics, ${found.length} of ${SITES.length} discoveries.`
  },
  finished: () => complete,
  replay() {
    closeHelp()
    finaleDue = true
  },
  reset() {
    progress.reset()
    window.location.reload()
  },
})
$('#help-ok').addEventListener('click', closeHelp)
$('#btn-help').addEventListener('click', openHelp)
helpEl.addEventListener('click', (e) => e.target === helpEl && closeHelp())

const refreshGraphicsMenu = mountGraphicsMenu($('#btn-gfx'), quality)
releaseFocusAfterClick(hud)

// sound toggle
const btnSound = $('#btn-sound')
const syncSound = () => {
  btnSound.innerHTML = icon(sound.muted ? 'muted' : 'sound')
  btnSound.title = sound.muted ? 'Unmute (sound is off)' : 'Mute sound'
}
syncSound()
btnSound.addEventListener('click', () => {
  sound.unlock()
  sound.setMuted(!sound.muted)
  syncSound()
})

/* ================================================================ dialogue */

const dlgEl = $('#dialog')
const dlgWho = $('#dlg-who')
const dlgText = $('#dlg-text')
const dlg = { active: false, lines: [], i: 0, shown: 0, hold: 0, blip: 0, onDone: null }
function say(lines, onDone) {
  dlg.lines = lines
  dlg.i = 0
  dlg.onDone = onDone ?? null
  dlg.active = true
  document.body.classList.add('talking')
  showLine()
  dlgEl.classList.add('show')
}
function showLine() {
  const l = dlg.lines[dlg.i]
  dlg.shown = 0
  dlg.hold = 0
  dlg.blip = 0
  dlgWho.textContent = l.who ?? 'The Oracle'
  dlgText.textContent = ''
  dlgEl.style.setProperty('--zc', l.color ?? '#7ff3ff')
  sound.speak(l.voice)
}
function advanceDialog() {
  if (!dlg.active) return
  const l = dlg.lines[dlg.i]
  if (dlg.shown < l.text.length) {
    dlg.shown = l.text.length
    dlgText.innerHTML = l.text
    return
  }
  dlg.i++
  if (dlg.i >= dlg.lines.length) closeDialog()
  else showLine()
}
function closeDialog() {
  dlg.active = false
  document.body.classList.remove('talking')
  sound.stopVoice()
  dlgEl.classList.remove('show')
  const cb = dlg.onDone
  dlg.onDone = null
  cb?.()
}
function updateDialog(dt) {
  if (!dlg.active) return
  const l = dlg.lines[dlg.i]
  if (dlg.shown < l.text.length) {
    dlg.shown = Math.min(l.text.length, dlg.shown + dt * 52)
    // keep tags intact while typing
    const raw = l.text.slice(0, Math.floor(dlg.shown)).replace(/<[^>]*$/, '')
    dlgText.innerHTML = raw
    dlg.blip += dt
    if (!l.voice && dlg.blip > 0.07) {
      dlg.blip = 0
      sound.play('talk')
    }
  } else {
    dlg.hold += dt
    if (!sound.speaking && dlg.hold > 2.2 + l.text.length * 0.035) advanceDialog()
  }
}
dlgEl.addEventListener('click', advanceDialog)

/* ================================================================ quest logic */

const lit = new Set()
const narrated = new Set()
let relicsTaken = 0
let complete = false // the ending has played, or had played on an earlier visit
let finaleDue = false

const seal = new Seal()

function showFlames() {
  for (const b of questList.querySelectorAll('[data-zone]')) b.classList.toggle('lit', lit.has(b.dataset.zone))
  $('#flame-count').textContent = `${lit.size}/6`
  ctx.obelisk.runeMat.color.set('#ffb347').multiplyScalar((0.4 + lit.size * 0.45) * 2.6)
}

function setCamera(eye, target) {
  camera.position.copy(eye)
  lookTarget.copy(target)
  camera.lookAt(target)
}

/** Wake a temple's flame, with the full rite unless the visitor prefers no motion. */
function lightFlame(id) {
  if (lit.has(id)) return
  cine?.skip() // one rite at a time
  lit.add(id)
  progress.add('flames', id)
  const site = SITES.find((s) => s.id === id)
  const announce = () => {
    showFlames()
    seal.show(lit, site, TEMPLE[id].name)
  }
  const after = () => (finaleDue ||= lit.size === SITES.length)
  if (reducedMotion) {
    for (const f of [ctx.templeFlames[id], ctx.plazaFlames[id]]) f.setLit(true)
    sound.play('flame')
    announce()
    after()
    return
  }
  playCine(flameRite({
    id, ctx, inscriptions, nature, sound, emit, focus,
    cam: setCamera,
    onPlaza: announce,
    done: () => {
      endCine()
      after()
    },
  }))
}

/** Put back what this visitor lit and found before. */
function restoreProgress() {
  SITES.forEach((s, i) => {
    if (!progress.has('flames', s.id)) return
    lit.add(s.id)
    narrated.add(s.id)
    for (const f of [ctx.templeFlames[s.id], ctx.plazaFlames[s.id]]) f.setLit(true)
    inscriptions.restore(i)
  })
  ctx.relics.forEach((r, i) => {
    r.taken = progress.has('relics', i)
    r.g.visible = !r.taken
  })
  relicsTaken = ctx.relics.filter((r) => r.taken).length
  $('#relic-count').textContent = `${relicsTaken}/${ctx.relics.length}`
  showFlames()
  seal.sync(lit)
}

/* ---------------------------------------------------------------- the ending */

let passageLoad = null
/** Fetch and prepare the ending ahead of time. It resolves either way; `passage` tells how it went. */
function loadPassage() {
  passageLoad ??= import('./passage/index.js').then(async ({ Passage }) => {
    const made = new Passage({ ctx, scene, camera, sun, sky: skyLight, inscriptions, nature, sound, emit, calm: reducedMotion })
    await compileScene(renderer, made.group, camera, composer.sceneTarget, { world: scene })
    made.forget()
    scene.add(made.group)
    fxObjects.push(...made.effects)
    passage = made
  }).catch((err) => {
    console.warn('The ending could not be loaded', err)
    passageLoad = null
  })
  return passageLoad
}

/** The way out appears in the quest log, on the compass and at the portal itself. */
function showWayOut() {
  complete = true
  $('#btn-portal').hidden = false
  if (!passage || ctx.landmarks.portal) return
  ctx.landmarks.portal = { x: passage.place.x, z: passage.place.z }
  ctx.interacts.push({ ...passage.place, r: 3.6, kind: 'portal', label: 'Enter the island of light', color: '#8fd8ff' })
  addMark({ b: 0, site: { id: 'portal' }, html: `<span class="c-site" style="--zc:#8fd8ff">${icon('spark', 16)}<em></em></span>` })
}

/** Play the ending, for the first time or again. */
async function finale() {
  finaleDue = false
  await loadPassage()
  if (state !== 'play' || panelOpen || helpOpen || travelling) return (finaleDue = true) // something was opened meanwhile
  const first = !progress.data.done
  progress.finish()
  const after = () => {
    showWayOut()
    if (!first) return toast('Step through the portal, or stay as long as you like.', 4200)
    setTimeout(() => say([
      { voice: 'finale-1', text: 'All six flames burn as one. The obelisk wakes, and the valley remembers.' },
      { voice: 'finale-2', text: 'You have read the whole chronicle of <b>Satyabrata Das</b>. His story is still being written.' },
      { voice: 'finale-3', text: 'Perhaps you are part of the next chapter. The <b>Signal Tower</b> will carry your message to him.' },
      ...(passage && reducedMotion ? [{ who: 'Inscription', color: '#ffcf7a', text: passage.steps.map((x) => `<b>${x.year}</b> ${x.theme}`).join(' · ') }] : []),
      { who: 'Inscription', color: '#8fd8ff', text: 'Beyond the ring lies the island of light: the same story, told by a machine. Step through when you are ready.' },
    ]), 1200)
    toast('<b>The Chronicle is complete.</b> <a href="#" data-contact>Send word to the Seeker →</a>', 9000)
  }
  if (!passage || reducedMotion) {
    // no camera move: the valley simply is as the ending leaves it
    ctx.obelisk.beam.visible = true
    passage?.restore()
    sound.play('complete')
    return after()
  }
  if (dlg.active) closeDialog()
  placeHero(passage.stand.x, passage.stand.z, passage.facing)
  const rest = { eye: camera.position.clone(), target: lookTarget.clone() }
  playCine(passage.finale({
    rest, focus,
    cam: setCamera,
    captions: caps,
    done: () => {
      endCine()
      cam.curDist = cam.wantDist // the flight ended exactly on the hero's own view
      after()
    },
  }), passage.captions())
}

/** Leave for the other world. This page and its valley are gone before the next one loads. */
function enterPortal() {
  if (state !== 'play') return
  const go = () => {
    fade.classList.add('on')
    setTimeout(() => passTo(`${import.meta.env.BASE_URL}world/`, 'quest'), 480)
  }
  if (panelOpen) closePanel()
  if (dlg.active) closeDialog()
  toastEl.classList.remove('show')
  fade.classList.add('neon')
  if (passage?.open && !reducedMotion) {
    playCine(passage.leave({ from: { eye: camera.position.clone(), target: lookTarget.clone() }, cam: setCamera, done: go }))
  } else {
    state = 'cine'
    cine = new Sequence({ duration: 0.05, done: go })
  }
}
$('#btn-portal').addEventListener('click', enterPortal)
onReturn(() => {
  fade.classList.remove('on', 'neon')
  if (!complete) return
  if (state === 'cine') endCine()
  placeHero(passage?.stand.x ?? SPAWN.x, passage?.stand.z ?? SPAWN.z, passage?.facing ?? SPAWN.facing)
})

toastEl.addEventListener('click', (e) => {
  const link = e.target.closest('a')
  if (!link) return
  if (link.dataset.contact !== undefined) openPanel('contact')
  else if (link.dataset.replay !== undefined && state === 'play') finaleDue = true
  else return
  e.preventDefault()
  toastEl.classList.remove('show')
})

function oracleHint() {
  const next = SITES.find((s) => !lit.has(s.id))
  if (!next) {
    say([{ voice: 'complete-hint', text: 'The chronicle is complete, traveler. Yet the valley holds more: have you found every sun relic?' }])
    return
  }
  say([
    { voice: [`flames-${lit.size}`, `hint-${next.id}`], text: `${lit.size} of 6 flames burn. Seek the <b style="color:${next.color}">${TEMPLE[next.id].name}</b> next. Its marker glows on your compass.` },
    { voice: 'travel-hint', text: 'Or open the quest log and choose any temple. The old roads will carry you there in a breath.' },
  ])
}

/* ---------------------------------------------------------------- interact */

let nearI = null
function findInteract() {
  let best = null
  let bd = Infinity
  for (const it of ctx.interacts) {
    if (it.kind === 'portal' && !passage.open) continue
    if (it.minY !== undefined && P.pos.y < it.minY) continue
    if (it.minY === undefined && P.pos.y > 5) continue
    const d = Math.hypot(P.pos.x - it.x, P.pos.z - it.z)
    if (d < it.r && d < bd) {
      best = it
      bd = d
    }
  }
  if (best !== nearI) {
    nearI = best
    if (best && state === 'play') {
      const color = best.zone ? SITES.find((s) => s.id === best.zone).color : best.color ?? '#7ff3ff'
      promptEl.innerHTML = `${isTouch ? 'Tap' : '<kbd>E</kbd>'} <span>${best.label}</span>`
      promptEl.style.setProperty('--zc', color)
      promptEl.classList.add('show')
      sound.play('near')
    } else promptEl.classList.remove('show')
  }
}
function interact() {
  if (state !== 'play' || panelOpen || P.mantle || !nearI) return false
  playOnce(hero, 'Interact')
  if (nearI.kind === 'zone') openPanel(nearI.zone, nearI.focus)
  else if (nearI.kind === 'riddle') startDiscovery(nearI.zone)
  else if (nearI.kind === 'portal') enterPortal()
  else if (nearI.kind === 'oracle') oracleHint()
  else if (nearI.kind === 'obelisk') {
    say([
      {
        who: 'Inscription',
        color: '#ffcf7a',
        text: `"Here stands the Chronicle of the Seeker. Light the six flames and the stone shall speak." <b>${lit.size}/6</b> flames burn.`,
      },
    ])
    if (complete) toast('<a href="#" data-replay>Watch the ending again →</a>', 6000)
  }
  return true
}
function useKey() {
  if (state !== 'play') return
  if (nearI && (!dlg.active || nearI.kind === 'zone' || nearI.kind === 'riddle')) {
    if (dlg.active) closeDialog()
    return interact()
  }
  if (dlg.active) advanceDialog()
}
promptEl.addEventListener('click', () => interact())

/* -------------------------------------------------------------- discoveries */

/** Fetch the optional puzzles once the visitor is walking. Without them the altars just stay quiet. */
async function loadDiscoveries() {
  if (discoveries || performance.now() < discoveriesTried) return
  discoveriesTried = Infinity
  try {
    const { Discoveries } = await import('./discoveries/index.js')
    discoveries = new Discoveries({
      ctx, scene, camera, canvas, sound, emit, progress,
      calm: reducedMotion,
      names: Object.fromEntries(SITES.map((s) => [s.id, TEMPLE[s.id].name])),
      prepare: (group) => compileScene(renderer, group, camera, composer.sceneTarget, { world: scene }),
      found: (id) => markFound(id, true),
      ended: () => {
        state = 'play'
        snapCamera()
        cam.curDist = cam.wantDist * 1.4
        canvas.focus({ preventScroll: true })
      },
      read: (id) => openPanel(id),
      tell: (html) => toast(html, 3600),
    })
    for (const s of SITES) if (progress.has('found', s.id)) markFound(s.id)
  } catch (err) {
    console.warn('The temple discoveries could not be loaded', err)
    discoveriesTried = performance.now() + 20000
  }
}

function startDiscovery(id) {
  if (!discoveries) return
  keys.clear()
  releaseLock()
  if (dlg.active) closeDialog()
  promptEl.classList.remove('show')
  nearI = null
  state = 'riddle'
  riddleTime = 0
  discoveries.start(id)
}
let riddleTime = 0

function markFound(id, isNew = false) {
  const name = questList.querySelector(`[data-zone="${id}"] .q-name b`)
  if (!name || name.querySelector('.q-found')) return
  name.insertAdjacentHTML('beforeend', `<span class="q-found${isNew ? ' new' : ''}" title="Discovery made" aria-label="Discovery made">✦</span>`)
}

function narrate() {
  for (const s of SITES) {
    if (narrated.has(s.id)) continue
    const l = ctx.landmarks[s.id]
    if (Math.hypot(P.pos.x - l.x, P.pos.z - l.z) < 26) {
      narrated.add(s.id)
      say([{ voice: `site-${s.id}`, text: TEMPLE[s.id].lore, color: s.color }])
      break
    }
  }
}

/* ---------------------------------------------------------------- travel */

function placeHero(x, z, facing) {
  P.pos.set(x, 0, z)
  P.pos.y = ctx.collider.ground(x, z, 50)
  P.visY = P.pos.y
  P.vel.set(0, 0, 0)
  P.vy = 0
  P.coyote = 0
  P.jumpBuf = 0
  P.air = 0
  P.jumped = false
  P.mantle = null
  P.grounded = true
  P.wading = false
  P.swimming = false
  P.facing = facing
  cam.yaw = facing + Math.PI
  cam.pitch = 0.24
  snapCamera()
}

let travelling = false
function travelTo(id, thenOpen = false) {
  const s = SITES.find((x) => x.id === id)
  if (!s) return
  if (state === 'cine') cine.skip() // reading comes first
  if (state !== 'play') return
  travelling = true
  if (panelOpen) closePanel()
  sound.play('travel')
  fade.classList.add('on')
  setTimeout(() => {
    const l = ctx.landmarks[id]
    const back = TEMPLE[id].spawn
    placeHero(l.x - s.dir.x * back, l.z - s.dir.z * back, Math.atan2(s.dir.x, s.dir.z))
    narrated.add(id)
    fade.classList.remove('on')
    burst(P.pos.clone().setY(P.pos.y + 0.6), s.color, 30, 5)
    setTimeout(() => (travelling = false), 500)
    if (thenOpen) setTimeout(() => openPanel(id), 500)
    else say([{ voice: `site-${id}`, text: TEMPLE[id].lore, color: s.color }])
  }, 420)
}

function respawn() {
  placeHero(SPAWN.x, SPAWN.z, SPAWN.facing)
  burst(P.pos.clone().setY(P.pos.y + 0.6), '#7ff3ff', 30, 5)
  toast('Back at the plaza.')
}

/* ================================================================ movement */

const G = 28
const JUMP_V = 9.6
const WALK_SPEED = 1.45
const SWIM_SPEED = 2.25
const FLOAT_Y = WATER_Y - 1.04
const _wish = new THREE.Vector3()
const _tgt = new THREE.Vector3()
const _foot = new THREE.Vector3()
const footing = (x, z) => ctx.collider.ground(x, z, P.pos.y)

function startMantle(ledge) {
  const { edge, nx, nz, hangX, hangZ } = ledge
  const hang = new THREE.Vector3(hangX, edge.y - 1.34, hangZ)
  hang.y = Math.max(hang.y, ctx.collider.ground(hang.x, hang.z, P.pos.y))
  const facing = Math.atan2(-nx, -nz)
  const turn = facing - P.facing
  P.mantle = { ...ledge, hang, start: P.pos.clone(), startFacing: P.facing, turn: Math.atan2(Math.sin(turn), Math.cos(turn)), time: 0 }
  P.vel.set(0, 0, 0)
  P.vy = 0
  P.coyote = 0
  P.jumpBuf = 0
  P.air = 0
  P.jumped = false
  P.grounded = false
  P.wading = false
}

function updateMantle(dt) {
  const m = P.mantle
  m.time += dt
  const progress = Math.min(1, m.time / 1.03)
  const reach = THREE.MathUtils.smoothstep(progress, 0, 0.20)
  const pull = THREE.MathUtils.smoothstep(progress, 0.29, 0.79)
  const finish = THREE.MathUtils.smoothstep(progress, 0.67, 0.98)
  P.pos.copy(m.start).lerp(m.hang, reach)
  P.pos.y += (m.top.y + 0.09 - m.hang.y) * pull - 0.09 * THREE.MathUtils.smoothstep(progress, 0.82, 1)
  P.pos.x = THREE.MathUtils.lerp(P.pos.x, m.top.x, finish)
  P.pos.z = THREE.MathUtils.lerp(P.pos.z, m.top.z, finish)
  P.facing = m.startFacing + m.turn * reach
  P.visY = P.pos.y
  hero.root.position.copy(P.pos)
  hero.root.rotation.y = P.facing
  hero.blob.material.opacity = 0
  animateMantle(hero, m, progress, dt)
  if (progress >= 1) {
    P.mantle = null
    P.grounded = true
    sound.play('step', 0.6)
  }
}

function updateHero(dt) {
  if (P.mantle) return updateMantle(dt)
  const playing = state === 'play' && !panelOpen && !helpOpen
  const wasFacing = P.facing
  let ix = 0
  let iz = 0
  if (playing) {
    ix = (down('KeyD', 'ArrowRight') ? 1 : 0) - (down('KeyA', 'ArrowLeft') ? 1 : 0)
    iz = (down('KeyW', 'ArrowUp') ? 1 : 0) - (down('KeyS', 'ArrowDown') ? 1 : 0)
    if (joy.active) {
      ix = joy.x
      iz = -joy.y
    }
  }
  // during a discovery the hero steps aside and watches
  const aside = state === 'riddle' && (riddleTime += dt) < 2.5 ? discoveries.stand : null
  let len = Math.hypot(ix, iz)
  if (len > 1) {
    ix /= len
    iz /= len
    len = 1
  }
  const fx = -Math.sin(cam.yaw)
  const fz = -Math.cos(cam.yaw)
  _wish.set(fx * iz + Math.cos(cam.yaw) * ix, 0, fz * iz - Math.sin(cam.yaw) * ix)
  if (aside) {
    const away = Math.hypot(aside.x - P.pos.x, aside.z - P.pos.z)
    if (away > 0.18) {
      len = Math.min(1, away)
      _wish.set(((aside.x - P.pos.x) / away) * len, 0, ((aside.z - P.pos.z) / away) * len)
    } else {
      const turn = aside.facing - P.facing
      P.facing += Math.atan2(Math.sin(turn), Math.cos(turn)) * (1 - Math.exp(-6 * dt))
    }
  }
  const reaching = (P.grounded && P.jumpBuf > 0) || (P.jumped && P.vy > -5)
  if (playing && reaching && !P.swimming && len > 0.2) {
    const ledge = ctx.collider.ledge(P.pos, _wish.x / len, _wish.z / len)
    if (ledge) {
      startMantle(ledge)
      return updateMantle(dt)
    }
  }
  const stickRun = joy.active ? THREE.MathUtils.smoothstep(len, 0.8, 1) : 0
  const run = aside ? 0.22 : down('ShiftLeft', 'ShiftRight') ? 1 : stickRun
  const landSpeed = THREE.MathUtils.lerp(WALK_SPEED, 8.4, run)
  const max = P.swimming ? SWIM_SPEED : P.wading ? 1.1 : landSpeed
  _tgt.copy(_wish).multiplyScalar(max)
  const accel = P.swimming ? 6 : P.grounded ? (len > 0 ? 11 : 14) : 2.5
  P.vel.lerp(_tgt, 1 - Math.exp(-accel * dt))
  if (len > 0.1) {
    const want = Math.atan2(_wish.x, _wish.z)
    let d = want - P.facing
    d = Math.atan2(Math.sin(d), Math.cos(d))
    P.facing += d * (1 - Math.exp(-13 * dt))
  }

  // horizontal move with a slope limit against the terrain
  const ox = P.pos.x
  const oz = P.pos.z
  P.pos.x += P.vel.x * dt
  P.pos.z += P.vel.z * dt
  const hNew = ctx.terrainHeight(P.pos.x, P.pos.z)
  const moved = Math.hypot(P.pos.x - ox, P.pos.z - oz)
  if (hNew > P.pos.y + 0.25 && hNew - ctx.terrainHeight(ox, oz) > moved * 1.15) {
    P.pos.x = ox
    P.pos.z = oz
    P.vel.multiplyScalar(0.3)
  }
  const r = Math.hypot(P.pos.x, P.pos.z)
  if (r > 112) {
    P.pos.x *= 112 / r
    P.pos.z *= 112 / r
  }
  ctx.collider.resolve(P.pos, HERO_RADIUS, P.pos.y)

  // The bank and island use the regular ground collider. Float across deeper water.
  const g = ctx.collider.ground(P.pos.x, P.pos.z, P.pos.y)
  const inPond = overPond(P.pos.x, P.pos.z)
  const wasSwimming = P.swimming
  const depth = inPond ? WATER_Y - g : 0
  P.swimming = depth > (wasSwimming ? 0.85 : 1.05) &&
    (wasSwimming || (P.vy <= 0 && P.pos.y + (P.vy - G * dt) * dt <= WATER_Y - 0.35))
  if (P.swimming && !wasSwimming) {
    sound.play('splash', 1.5)
    nature.splash(P.pos, 0.3 + Math.min(0.7, -P.vy / 14), elapsed)
    P.vel.clampLength(0, SWIM_SPEED)
  }

  P.coyote = P.grounded ? 0.12 : P.coyote - dt
  P.jumpBuf -= dt
  if (!P.swimming && playing && P.jumpBuf > 0 && P.coyote > 0) {
    P.vy = JUMP_V
    P.grounded = false
    P.jumped = true
    P.coyote = 0
    P.jumpBuf = 0
    sound.play('jump')
    nature.land(P.pos, 0.12, nature.surfaceAt(P.pos, P.wading), elapsed)
  }
  P.vy -= G * dt
  let ny = P.pos.y + P.vy * dt
  if (P.vy > 0 && !P.swimming) {
    const clearance = ctx.collider.ceiling(P.pos.x, P.pos.z, P.pos.y + HERO_H, HERO_RADIUS) - HERO_H
    if (ny >= clearance) {
      ny = Math.max(P.pos.y, clearance - 0.002)
      P.vy = 0
    }
  }
  if (P.swimming) {
    ny = Math.max(g, FLOAT_Y)
    P.vy = 0
    P.grounded = false
    P.jumped = false
    P.air = 0
    P.coyote = 0
    P.jumpBuf = 0
  } else if (ny <= g) {
    if (!P.grounded && P.air > 0.25) {
      const impact = Math.min(1, -P.vy / 18)
      hero.land = impact
      const wet = inPond && g < WATER_Y - 0.08
      sound.play(wet ? 'splash' : 'land', 0.4 + impact)
      nature.land(_foot.set(P.pos.x, g, P.pos.z), impact, nature.surfaceAt(_foot, wet), elapsed)
    }
    ny = g
    P.vy = 0
    P.grounded = true
    P.jumped = false
    P.air = 0
  } else if (P.grounded && P.vy <= 0 && P.pos.y - g < 0.7) {
    ny = g
    P.vy = 0
  } else {
    P.grounded = false
    P.air += dt
  }
  P.pos.y = ny
  P.wading = inPond && P.pos.y < WATER_Y - 0.08 && !P.swimming
  if (P.pos.y < -30) respawn()

  const speed = Math.min(P.vel.length(), Math.hypot(P.pos.x - ox, P.pos.z - oz) / Math.max(dt, 0.0001))
  const tread = P.swimming ? 1 - THREE.MathUtils.smoothstep(speed, 0.25, 0.65) : 0
  const visualY = P.swimming ? Math.max(g, P.pos.y - 0.16 * tread) : P.pos.y
  P.visY = P.grounded || P.swimming ? THREE.MathUtils.lerp(P.visY, visualY, 1 - Math.exp(-(P.swimming ? 9 : 22) * dt)) : visualY
  if (P.grounded) P.visY = THREE.MathUtils.clamp(P.visY, visualY - 0.12, visualY + 0.075)
  if (Math.abs(P.visY - P.pos.y) > 1.2) P.visY = P.pos.y
  hero.root.position.set(P.pos.x, P.visY, P.pos.z)
  hero.root.rotation.y = P.facing
  const turned = P.facing - wasFacing
  const step = animateHero(hero, {
    speed, grounded: P.grounded, swimming: P.swimming, vy: P.vy, dt, calm: reducedMotion, ground: footing,
    push: (speed - P.speed) / Math.max(dt, 0.001),
    turn: Math.atan2(Math.sin(turned), Math.cos(turned)) / Math.max(dt, 0.001),
  })
  P.speed = speed
  if (step) {
    const wet = P.wading || P.swimming
    if (P.swimming) _foot.copy(P.pos)
    else footOf(hero, step, _foot)
    const surface = nature.surfaceAt(P.pos, wet)
    sound.play(wet ? 'splash' : 'step', Math.min(1, 0.4 + speed / 10), { surface, inside: nature.echoes(P.pos) })
    nature.step(_foot.setY(P.pos.y), step, elapsed, { surface, speed, facing: P.facing })
  }
  // blob shadow
  hero.blob.position.set(P.pos.x, g + 0.04, P.pos.z)
  const hgt = P.pos.y - g
  hero.blob.scale.setScalar(Math.max(0.4, 1 - hgt * 0.15))
  hero.blob.material.opacity = inPond && g < WATER_Y ? 0 : Math.max(0.08, 0.28 - hgt * 0.04)
}

/* ================================================================ camera */

const _look = new THREE.Vector3()
const _want = new THREE.Vector3()
const lookTarget = new THREE.Vector3()
function camOffset(out, dist) {
  const cp = Math.cos(cam.pitch)
  return out.set(Math.sin(cam.yaw) * cp * dist, Math.sin(cam.pitch) * dist, Math.cos(cam.yaw) * cp * dist)
}
function heroHead(out) {
  return out.set(P.pos.x, P.visY + 1.62, P.pos.z)
}
function snapCamera() {
  heroHead(lookTarget)
  camOffset(_want, cam.wantDist)
  camera.position.copy(lookTarget).add(_want)
  cam.curDist = cam.wantDist
  camera.lookAt(lookTarget)
}
function updateCamera(dt) {
  focus.copy(P.pos)
  if (state === 'cine') return cine.step(dt)
  if (state === 'riddle') return discoveries.view(dt, lookTarget)
  if (state !== 'play') {
    const a = elapsed * 0.04
    _want.set(Math.sin(a) * 95, 42 + Math.sin(elapsed * 0.2) * 5, Math.cos(a) * 95)
    camera.position.lerp(_want, 1 - Math.exp(-1.2 * dt))
    lookTarget.lerp(_look.set(0, 6, 0), 1 - Math.exp(-2 * dt))
    camera.lookAt(lookTarget)
    return
  }
  heroHead(_look)
  lookTarget.lerp(_look, 1 - Math.exp(-14 * dt))
  // pull the camera in when something blocks the view
  let allowed = cam.wantDist
  const dir = camOffset(_want, 1)
  for (let i = 1; i <= 10; i++) {
    const d = (i / 10) * cam.wantDist
    if (ctx.collider.blocked(lookTarget.x + dir.x * d, lookTarget.y + dir.y * d, lookTarget.z + dir.z * d)) {
      allowed = Math.max(1.6, d - 0.6)
      break
    }
  }
  cam.curDist = allowed < cam.curDist ? THREE.MathUtils.lerp(cam.curDist, allowed, 1 - Math.exp(-20 * dt)) : THREE.MathUtils.lerp(cam.curDist, allowed, 1 - Math.exp(-3 * dt))
  camera.position.copy(lookTarget).addScaledVector(dir, cam.curDist)
  const terrain = ctx.terrainHeight(camera.position.x, camera.position.z)
  const floor = (overPond(camera.position.x, camera.position.z) ? Math.max(terrain, WATER_Y) : terrain) + 0.4
  if (camera.position.y < floor) camera.position.y = floor
  camera.lookAt(lookTarget)
}

/* ---------------------------------------------------------------- cinematic */

let cine = null // the sequence that is playing
const caps = $('#cine-caps')
function playCine(sequence, captions = '') {
  cine = sequence
  state = 'cine'
  keys.clear()
  releaseLock()
  promptEl.classList.remove('show')
  nearI = null
  document.body.classList.add('cine')
  caps.innerHTML = `${captions}<button class="cap-skip">Skip ⏭</button>`
  caps.querySelector('.cap-skip').addEventListener('click', () => sequence.skip())
}
/** Hand the picture back to the hero's own camera, which settles in from a little further away. */
function endCine() {
  cine = null
  state = 'play'
  document.body.classList.remove('cine')
  caps.innerHTML = ''
  snapCamera()
  cam.curDist = cam.wantDist * 1.4
  hud.classList.add('show')
  canvas.focus({ preventScroll: true })
}

function startCinematic() {
  const V = (x, y, z) => new THREE.Vector3(x, y, z)
  heroHead(_look)
  camOffset(_want, cam.wantDist)
  const end = _look.clone().add(_want)
  const pts = [camera.position.clone(), V(-40, 34, 98), V(-6, 22, 70), V(16, 15, 34), V(8, 9, 22), end]
  const looks = [lookTarget.clone(), V(-30, 2, 60), V(0, 8, 55), V(0, 9, 0), V(0, 6, -10), _look.clone()]
  const path = new THREE.CatmullRomCurve3(pts, false, 'centripetal')
  const gaze = new THREE.CatmullRomCurve3(looks, false, 'centripetal')
  const duration = 10
  playCine(new Sequence({
    duration,
    update(t) {
      const k = t / duration
      const e = k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2
      camera.position.copy(path.getPointAt(e))
      lookTarget.copy(gaze.getPointAt(e))
      camera.lookAt(lookTarget)
    },
    done: endIntro,
  }), `
    <p class="cap cap-1" style="--d:0.5s"><span>${'THE CHRONICLE'.split('').map((c, i) => `<b style="--i:${i}">${c === ' ' ? '&nbsp;' : c}</b>`).join('')}</span></p>
    <p class="cap cap-2" style="--d:3.2s">Long ago, in a valley of stone and sunlight, a seeker carved his journey into the earth.</p>
    <p class="cap cap-3" style="--d:6.4s">Six temples. Six flames. <em>Your quest begins.</em></p>`)
}
function endIntro() {
  endCine()
  cam.curDist = cam.wantDist
  quality.retry()
  setTimeout(() => {
    const id = location.hash.slice(1)
    if (SITES.some((s) => s.id === id)) return travelTo(id, true)
    if (!localStorage.getItem('sd_quest_help')) {
      welcomePending = true
      openHelp()
    } else welcome()
  }, 500)
}

function welcome() {
  if (lit.size) return oracleHint() // somebody who has been here before
  say([
    { voice: 'intro-1', text: 'Welcome, traveler. You stand in the <b>Valley of Chronicles</b>.' },
    { voice: 'intro-2', text: 'Here lies the story of <b>Satyabrata Das</b>, a seeker of vision who builds machines that see.' },
    { voice: 'intro-3', text: 'Six temples guard his story. Read what is carved inside each one, and its sacred flame will wake.' },
    { voice: 'intro-4', text: 'Follow the stone roads. The compass above shows the way, and I am here if you need a hint.' },
  ])
}

/* ================================================================ world tick */

function updateRelics(t, dt) {
  const cy = P.pos.y + 0.9
  ctx.relics.forEach((r, i) => {
    if (r.taken) return
    r.g.rotation.y += dt * 1.8
    r.g.position.y = r.y + Math.sin(t * 2.2 + r.phase) * 0.18
    if (Math.hypot(P.pos.x - r.x, P.pos.z - r.z) < 1.3 && Math.abs(cy - r.g.position.y) < 1.5) {
      r.taken = true
      r.g.visible = false
      relicsTaken++
      progress.add('relics', i)
      burst(r.g.position, '#ffd27a', 40, 6, 0.1, 2, 1.4)
      sound.play('relic')
      $('#relic-count').textContent = `${relicsTaken}/${ctx.relics.length}`
      const el = $('#relics')
      el.classList.remove('pop')
      void el.offsetWidth
      el.classList.add('pop')
      toast(
        relicsTaken === ctx.relics.length
          ? `<b>All ${ctx.relics.length} sun relics found.</b> A true explorer. So is he. <a href="#" data-contact>Say hello →</a>`
          : `Sun relic found · <b>${relicsTaken}/${ctx.relics.length}</b>`,
        relicsTaken === ctx.relics.length ? 7000 : 1600,
      )
      if (relicsTaken === ctx.relics.length) sound.play('complete')
    }
  })
}

const _fw = new THREE.Vector3()
function updateFireLights() {
  const near = []
  for (const f of ctx.flames) {
    if (!f.lit) continue
    f.group.getWorldPosition(_fw)
    const d = (_fw.x - focus.x) ** 2 + (_fw.z - focus.z) ** 2
    if (d < 45 * 45) near.push({ f, d, x: _fw.x, y: _fw.y, z: _fw.z })
  }
  near.sort((a, b) => a.d - b.d)
  const gate = passage?.portal.light
  if (gate?.level) near.unshift({ gate })
  fireLights.forEach((l, i) => {
    const n = near[i]
    l.color.set(n?.gate ? n.gate.color : '#ff8f45')
    if (n?.gate) {
      l.position.copy(n.gate)
      l.intensity = n.gate.level
      l.distance = 13
      return
    }
    if (!n) {
      l.intensity = 0
      return
    }
    const big = n.f.group.scale.x
    l.position.set(n.x, n.y + 0.62 * big, n.z)
    l.intensity = (big > 0.5 ? 11 : 4.5) * n.f.flicker
    l.distance = big > 0.5 ? 10 : 5.5
  })
}

const sparkPos = new THREE.Vector3()
const sparkVel = new THREE.Vector3()
function emitFireSpark(f, lift = 1) {
  const scale = f.group.scale.x
  sparkPos.set((Math.random() - 0.5) * 0.6, 0.53 + Math.random() * 0.3, (Math.random() - 0.5) * 0.6)
    .multiplyScalar(scale).add(f.world)
  const wind = 0.12 + 0.9 * gustAt(f.world.x, f.world.z, elapsed) * weather.uWind.value
  sparkVel.set((Math.random() - 0.5) * 0.6 + WIND.x * wind, 0.95 + Math.random() * 1.25, (Math.random() - 0.5) * 0.6 + WIND.z * wind)
    .multiplyScalar(Math.sqrt(scale) * lift)
  emit(
    sparkPos, sparkVel,
    _c.set(Math.random() < 0.3 ? '#ffc064' : '#ff711c').multiplyScalar(2.5),
    0.5 + Math.random() * 0.75,
    (0.013 + Math.random() * 0.019) * Math.sqrt(scale),
    -0.18, 0.65,
  )
}

function updateFire(t, dt) {
  // embers drifting up from lit braziers near the hero
  for (const f of ctx.flames) {
    if (!f.lit) continue
    f.group.getWorldPosition(f.world)
    const d = Math.hypot(f.world.x - focus.x, f.world.z - focus.z)
    if (d > 38 || Math.random() > dt * (f.group.scale.x > 0.5 ? 3.1 : 0.95) * f.flicker) continue
    emitFireSpark(f)
  }
  // petals from the Tree of Knowledge
  if (ctx.petalOrigin && Math.hypot(ctx.petalOrigin.x - P.pos.x, ctx.petalOrigin.z - P.pos.z) < 40 && Math.random() < dt * (2 + 14 * gustAt(ctx.petalOrigin.x, ctx.petalOrigin.z, t) * weather.uWind.value)) {
    // a gust shakes them loose, and carries them
    const a = Math.random() * Math.PI * 2
    const d = Math.random() * 4.5
    const wind = 0.3 + 1.6 * gustAt(ctx.petalOrigin.x, ctx.petalOrigin.z, t) * weather.uWind.value
    emit(
      new THREE.Vector3(ctx.petalOrigin.x + Math.cos(a) * d, 6 + Math.random() * 3, ctx.petalOrigin.z + Math.sin(a) * d),
      new THREE.Vector3(WIND.x * wind + (Math.random() - 0.5) * 0.5, -0.6, WIND.z * wind + (Math.random() - 0.5) * 0.5),
      _c.set('#ffc2d8').multiplyScalar(2.2).clone(),
      5,
      0.09,
      0,
      0.05,
    )
  }
  // once the quest is complete the obelisk's beam pulses and showers light
  if (complete && state !== 'cine') {
    ctx.obelisk.uBeam.value = 0.9 + (reducedMotion ? 0 : Math.sin(t * 3) * 0.1)
    if (Math.random() < dt * 20) {
      const s = SITES[Math.floor(Math.random() * SITES.length)]
      emit(ctx.obelisk.top, new THREE.Vector3((Math.random() - 0.5) * 6, 4 + Math.random() * 6, (Math.random() - 0.5) * 6), _c.set(s.color).multiplyScalar(6).clone(), 2.4, 0.12, 4, 0.3)
    }
  }
}

let last = performance.now()
let frameNo = 0
const lockHint = $('#lock-hint')
function updateLockHint() {
  const show = !isTouch && state === 'play' && !panelOpen && !helpOpen
  lockHint.classList.toggle('show', show)
  lockHint.innerHTML = locked ? '<kbd>Esc</kbd> free the cursor' : '<b>Click</b> the scene to look around with the mouse'
}

function frame() {
  const now = performance.now()
  // nothing needs 60+ FPS while a panel or the help card is being read
  const reading = panelOpen || helpOpen
  if (reading && now - last < 31) return
  if (!reading) quality.frame(now - last)
  const dt = Math.min((now - last) / 1000, 0.05)
  last = now
  elapsed += dt
  frameNo++
  for (const u of ctx.updaters) u(elapsed, dt)
  updateHero(dt)
  if (state === 'play') {
    findInteract()
    if (!dlg.active && !panelOpen) narrate()
    updateRelics(elapsed, dt)
    if (frameNo % 2 === 0) updateCompass()
    if (frameNo % 15 === 0) updateLockHint()
    if (!discoveries) loadDiscoveries()
    if (lit.size > 3 && !passageLoad) loadPassage()
    if (passage?.portal.holds(P.pos)) enterPortal()
    if (finaleDue && !panelOpen && !helpOpen && !travelling) finale()
  }
  discoveries?.update(elapsed, dt, P.pos)
  updateDialog(dt)
  updateFire(elapsed, dt)
  // however a flame was lit, its carvings end up glowing
  SITES.forEach((s, i) => lit.has(s.id) && state !== 'cine' && inscriptions.settle(i, dt))
  updateFireLights()
  updateParticles(dt)
  updateCamera(dt)
  nature.update(elapsed, dt, P)
  passage?.update(dt)
  ctx.sky.position.copy(camera.position)
  followShadow(sun, focus, SUN_OFFSET)
  if (frameNo % 6 === 0) ctx.grass.update(camera.position)
  nature.beforeRender(renderer)
  composer.render()
}

/* ================================================================ boot */

function onResize() {
  const w = window.innerWidth
  const h = window.innerHeight
  camera.aspect = w / h
  camera.updateProjectionMatrix()
  const ratio = quality.pixelRatio
  const s = quality.settings
  renderer.setPixelRatio(ratio)
  renderer.setSize(w, h)
  composer.setPixelRatio(ratio)
  composer.setSize(w, h)
  // Bloom is measured in its own pixels: size it from the display, not from the current
  // render resolution, so the glow keeps its width when Auto changes resolution.
  const k = Math.min(window.devicePixelRatio, 2) * s.bloom
  bloom.setSize(w * k, h * k)
  nature?.setQuality(s, w * ratio, h * ratio)
  // Ambient occlusion is soft by nature: half resolution looks the same at a quarter of the cost.
  if (s.ao) gtao?.setSize(Math.round(w * ratio * s.ao), Math.round(h * ratio * s.ao))
}
let shownRatio = window.devicePixelRatio
window.addEventListener('resize', () => {
  if (window.devicePixelRatio === shownRatio) return onResize()
  shownRatio = window.devicePixelRatio
  quality.refresh()
})
guardContext(canvas, {
  onLost: () => renderer.setAnimationLoop(null),
  onRestored: () => {
    buildEnvironment()
    last = performance.now()
    renderer.setAnimationLoop(frame)
  },
})

/** Reflections and ambient light come from the sky itself. */
function buildEnvironment() {
  const pmrem = new THREE.PMREMGenerator(renderer)
  const envScene = new THREE.Scene()
  envScene.add(new THREE.Mesh(ctx.sky.geometry, ctx.sky.material))
  ctx.sky.material.uniforms.uSeen.value = 0
  scene.environment = pmrem.fromScene(envScene, 0.03, 0.1, 1000).texture
  ctx.sky.material.uniforms.uSeen.value = 1
  pmrem.dispose()
}

function start() {
  if (state !== 'intro') return
  sound.unlock()
  $('#q-intro').classList.add('gone')
  if (reducedMotion) return endIntro()
  sound.play('whoosh')
  startCinematic()
}
$('#intro-start').addEventListener('click', start)

async function boot() {
  const from = arrivedFrom()
  const loading = new LoadProgress({
    bar: $('#intro-bar'),
    status: $('#intro-status'),
    stages: { fonts: 1, world: 5, shaders: 5, assets: 3 },
  })
  const assets = trackAssets(manager, (f) => loading.set('assets', f))
  loading.set('fonts', 0, 'Unearthing the valley…')
  // carved lettering needs the display font before textures are drawn
  if (document.fonts) {
    await Promise.race([
      Promise.all([document.fonts.load('700 48px Cinzel'), document.fonts.load('500 30px Cinzel')]),
      new Promise((r) => setTimeout(r, 2500)),
    ])
  }
  loading.set('fonts', 1)

  await buildWorld(ctx, (f) => loading.set('world', f))
  // grass blades are too thin to occlude anything, and drawing them again for AO is not cheap;
  // the AO pass knows neither the holes in leaf cards nor their sway, so they would get dark halos
  scene.traverse((o) => o.isMesh && o.material.alphaTest && o.material.userData.sway && fxObjects.push(o))
  nature = new Nature({ ctx, scene, camera, sun, sound, calm: reducedMotion, lowPower })
  scene.environmentIntensity = 0.55
  inscriptions = new Inscriptions({ ctx, calm: reducedMotion, fog: scene.fog })
  scene.add(inscriptions.mesh)
  fxObjects.push(inscriptions.mesh, ctx.sky, ...nature.effects, ctx.obelisk.beam, ...ctx.flames.map((f) => f.volume), ...ctx.grass.chunks)
  buildEnvironment()

  restoreProgress()
  if (progress.data.done || lit.size === SITES.length) {
    await loadPassage()
    ctx.obelisk.beam.visible = true
    passage?.restore()
    showWayOut()
  }
  placeHero(SPAWN.x, SPAWN.z, SPAWN.facing)
  camera.position.set(0, 44, 97)
  lookTarget.set(0, 6, 0)

  renderer.debug.checkShaderErrors = import.meta.env.DEV
  loading.set('shaders', 0, 'Waking the torches…')
  await compileScene(renderer, scene, camera, composer.sceneTarget, { onProgress: (f) => loading.set('shaders', f) })
  loading.set('assets', 0, 'Calling the traveler…')
  await assets.settled(9000)
  nature.mirror(hero.root)
  await compileScene(renderer, hero.root, camera, composer.sceneTarget, { world: scene })
  await gpuIdle(renderer)
  await uploadTextures(renderer, scene)
  applyQuality()
  loading.set('assets', 0.95, 'Lighting the valley…')
  await warmUp(renderer, composer, scene, camera, 1500)
  last = performance.now()
  renderer.setAnimationLoop(frame)

  loading.set('assets', 1)
  state = 'intro'
  const awaits = lit.size ? `Welcome back. ${lit.size} of ${SITES.length} flames still burn.` : from ? 'The island’s light fades behind you. The valley awaits.' : 'The valley awaits.'
  $('#intro-status').textContent = assets.failed.length ? `${awaits} Some carvings could not be loaded.` : awaits
  document.body.classList.add('ready')
  const btn = $('#intro-start')
  btn.disabled = false
  btn.focus({ preventScroll: true })

  if (import.meta.env.DEV) window.__quest = { P, ctx, cam, lightFlame, travelTo, placeHero, renderer, composer, scene, camera, sun, inscriptions, progress, lit, gtao, bloom, shafts, nature, hero, sound, quality, get state() { return state }, get cine() { return cine }, get passage() { return passage }, replay: () => (finaleDue = true), enterPortal, get discoveries() { return discoveries } }
}

boot().catch((err) => {
  console.error(err)
  showFallback({ title: 'The valley didn’t finish loading', text: 'Something went wrong while building it. Reloading may help.', retry: true })
})
