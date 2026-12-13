// The Chronicle: an on-foot, ancient-world take on the portfolio.
// Walk a sunlit valley, read the temples, light six flames and gather sun relics.
import * as THREE from 'three'
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js'
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js'
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js'
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js'
import { GTAOPass } from 'three/examples/jsm/postprocessing/GTAOPass.js'
import { Pass } from 'three/examples/jsm/postprocessing/Pass.js'
import { buildWorld, SITES, SUN_DIR, WATER_Y, HERO_H, HERO_RADIUS, overPond } from './world.js'
import { buildHero, animateHero, animateMantle, playOnce } from './hero.js'
import { QuestSound } from './audio.js'
import { renderPanel } from '../world/panels.js'
import { bindStatsPanel } from '../world/live.js'
import { icon } from '../world/icons.js'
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

const canvas = $('#scene')
let renderer
try {
  renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' })
  if (!renderer.getContext()) throw new Error('no context')
} catch {
  $('#intro-status').textContent = 'Your browser can’t run the 3D world. Taking you to the classic portfolio…'
  setTimeout(() => location.replace('/'), 2800)
  throw new Error('WebGL unavailable')
}
renderer.setPixelRatio(Math.min(window.devicePixelRatio, lowPower ? 1.5 : 2))
renderer.setSize(window.innerWidth, window.innerHeight)
renderer.shadowMap.enabled = true
renderer.shadowMap.type = THREE.PCFShadowMap
renderer.toneMapping = THREE.ACESFilmicToneMapping
renderer.toneMappingExposure = 0.62

const scene = new THREE.Scene()
scene.fog = new THREE.Fog('#d9b496', 70, 340)
const camera = new THREE.PerspectiveCamera(50, window.innerWidth / window.innerHeight, 0.1, 1500)
camera.position.set(-70, 55, 130)

const rt = new THREE.WebGLRenderTarget(window.innerWidth, window.innerHeight, { type: THREE.HalfFloatType, samples: lowPower ? 2 : 4 })
const composer = new EffectComposer(renderer, rt)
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
const bloom = new UnrealBloomPass(new THREE.Vector2(window.innerWidth, window.innerHeight), 0.45, 0.5, 5)
composer.addPass(bloom)
composer.addPass(new OutputPass())

/* ================================================================ lights */

scene.add(new THREE.HemisphereLight('#c9d4ff', '#6a5236', 1.1))
const sun = new THREE.DirectionalLight('#ffc98e', 5.2)
sun.castShadow = true
sun.shadow.mapSize.set(lowPower ? 1024 : 4096, lowPower ? 1024 : 4096)
Object.assign(sun.shadow.camera, { left: -40, right: 40, top: 40, bottom: -40, near: 1, far: 260 })
sun.shadow.bias = -0.0003
sun.shadow.normalBias = 0.04
sun.shadow.radius = 3
scene.add(sun, sun.target)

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

const hero = buildHero({ manager })
scene.add(hero.root, hero.blob)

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
  wading: false,
  swimming: false,
}
const cam = { yaw: 0, pitch: 0.24, dist: 5.6, wantDist: 5.6, curDist: 5.6, dragging: false }
let state = 'loading' // loading | intro | cine | play
let panelOpen = false
let helpOpen = false
let welcomePending = false
let elapsed = 0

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

// golden dust motes drifting around the hero
const MOTES = lowPower ? 160 : 380
const moteGeo = new THREE.BufferGeometry()
const motePos = new Float32Array(MOTES * 3)
for (let i = 0; i < MOTES; i++) motePos.set([(Math.random() - 0.5) * 50, Math.random() * 14, (Math.random() - 0.5) * 50], i * 3)
moteGeo.setAttribute('position', new THREE.BufferAttribute(motePos, 3))
const moteTex = (() => {
  const c = document.createElement('canvas')
  c.width = c.height = 64
  const g = c.getContext('2d')
  const grd = g.createRadialGradient(32, 32, 0, 32, 32, 32)
  grd.addColorStop(0, 'rgba(255,240,200,1)')
  grd.addColorStop(0.4, 'rgba(255,200,120,0.5)')
  grd.addColorStop(1, 'rgba(255,180,90,0)')
  g.fillStyle = grd
  g.fillRect(0, 0, 64, 64)
  return new THREE.CanvasTexture(c)
})()
const motes = new THREE.Points(moteGeo, new THREE.PointsMaterial({ size: 0.22, map: moteTex, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, color: '#ffd9a0' }))
motes.frustumCulled = false
scene.add(motes)
fxObjects.push(pMesh, motes, hero.blob)
function updateMotes(t, dt) {
  const a = moteGeo.attributes.position
  for (let i = 0; i < MOTES; i++) {
    let x = a.array[i * 3] + Math.sin(t * 0.3 + i) * dt * 0.4 + dt * 0.5
    let y = a.array[i * 3 + 1] + Math.sin(t * 0.7 + i * 1.3) * dt * 0.2
    let z = a.array[i * 3 + 2] + Math.cos(t * 0.25 + i) * dt * 0.4
    const dx = x - P.pos.x
    const dz = z - P.pos.z
    if (dx > 25) x -= 50
    if (dx < -25) x += 50
    if (dz > 25) z -= 50
    if (dz < -25) z += 50
    if (y > P.pos.y + 14) y -= 14
    if (y < P.pos.y) y += 14
    a.array[i * 3] = x
    a.array[i * 3 + 1] = y
    a.array[i * 3 + 2] = z
  }
  a.needsUpdate = true
}

/* ================================================================ input */

const keys = new Set()
const joy = { x: 0, y: 0, active: false }
const MOVE_KEYS = ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space']
window.addEventListener('keydown', (e) => {
  if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return
  if (MOVE_KEYS.includes(e.code) && !panelOpen) e.preventDefault()
  if (state === 'intro' && (e.code === 'Enter' || e.code === 'Space')) return start()
  if (state === 'cine') return endCinematic()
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
  if (state === 'cine') return endCinematic()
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
$('#btn-stats').addEventListener('click', () => state === 'play' && openPanel('stats'))

// compass
const compass = $('#compass-strip')
const marks = [
  ...['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'].map((t, i) => ({ b: (i * Math.PI) / 4, html: `<span class="c-dir ${t.length === 1 ? 'major' : ''}">${t}</span>` })),
  ...SITES.map((s) => ({ b: Math.atan2(s.x, -s.z), site: s, html: `<span class="c-site" style="--zc:${s.color}">${icon(s.id, 16)}<em></em></span>` })),
]
for (const m of marks) {
  m.el = document.createElement('div')
  m.el.className = 'c-mark'
  m.el.innerHTML = m.html
  compass.appendChild(m.el)
  m.dist = m.el.querySelector('em')
}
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
$('#help-ok').addEventListener('click', closeHelp)
$('#btn-help').addEventListener('click', openHelp)
helpEl.addEventListener('click', (e) => e.target === helpEl && closeHelp())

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
let finaleAt = 0

function lightFlame(id) {
  if (lit.has(id)) return
  lit.add(id)
  const site = SITES.find((s) => s.id === id)
  for (const f of [ctx.templeFlames[id], ctx.plazaFlames[id]]) {
    f.setLit(true)
    f.group.getWorldPosition(f.world)
    for (let i = 0; i < 12; i++) emitFireSpark(f, 1.65)
  }
  sound.play('flame')
  questList.querySelector(`[data-zone="${id}"]`)?.classList.add('lit')
  $('#flame-count').textContent = `${lit.size}/6`
  ctx.obelisk.runeMat.color.copy(new THREE.Color('#ffb347').multiplyScalar((0.4 + lit.size * 0.45) * 2.6))
  if (lit.size === SITES.length) {
    finale()
  } else {
    toast(`The flame of the <b style="color:${site.color}">${TEMPLE[id].name}</b> awakens · <b>${lit.size}/6</b>`, 3200)
  }
}

function finale() {
  finaleAt = elapsed
  ctx.obelisk.beam.visible = true
  sound.play('complete')
  setTimeout(
    () =>
      say([
        { voice: 'finale-1', text: 'All six flames burn as one. The obelisk wakes, and the valley remembers.' },
        { voice: 'finale-2', text: 'You have read the whole chronicle of <b>Satyabrata Das</b>. His story is still being written.' },
        { voice: 'finale-3', text: 'Perhaps you are part of the next chapter. The <b>Signal Tower</b> will carry your message to him.' },
      ]),
    1200,
  )
  toast('<b>The Chronicle is complete.</b> <a href="#" data-contact>Send word to the Seeker →</a>', 9000)
}
toastEl.addEventListener('click', (e) => {
  if (e.target.closest('[data-contact]')) {
    e.preventDefault()
    openPanel('contact')
  }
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
      const color = best.zone ? SITES.find((s) => s.id === best.zone).color : '#7ff3ff'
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
  else if (nearI.kind === 'oracle') oracleHint()
  else if (nearI.kind === 'obelisk')
    say([
      {
        who: 'Inscription',
        color: '#ffcf7a',
        text: `"Here stands the Chronicle of the Seeker. Light the six flames and the stone shall speak." <b>${lit.size}/6</b> flames burn.`,
      },
    ])
  return true
}
function useKey() {
  if (state !== 'play') return
  if (nearI && (!dlg.active || nearI.kind === 'zone')) {
    if (dlg.active) closeDialog()
    return interact()
  }
  if (dlg.active) advanceDialog()
}
promptEl.addEventListener('click', () => interact())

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

function travelTo(id, thenOpen = false) {
  const s = SITES.find((x) => x.id === id)
  if (!s || state !== 'play') return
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
  let len = Math.hypot(ix, iz)
  if (len > 1) {
    ix /= len
    iz /= len
    len = 1
  }
  const fx = -Math.sin(cam.yaw)
  const fz = -Math.cos(cam.yaw)
  _wish.set(fx * iz + Math.cos(cam.yaw) * ix, 0, fz * iz - Math.sin(cam.yaw) * ix)
  const reaching = (P.grounded && P.jumpBuf > 0) || (P.jumped && P.vy > -5)
  if (playing && reaching && !P.swimming && len > 0.2) {
    const ledge = ctx.collider.ledge(P.pos, _wish.x / len, _wish.z / len)
    if (ledge) {
      startMantle(ledge)
      return updateMantle(dt)
    }
  }
  const stickRun = joy.active ? THREE.MathUtils.smoothstep(len, 0.8, 1) : 0
  const run = down('ShiftLeft', 'ShiftRight') ? 1 : stickRun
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
    burst(P.pos.clone().setY(WATER_Y + 0.05), '#d8f6ff', 14, 3.5, 0.08, 6, 0.55)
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
    burst(P.pos.clone().setY(P.pos.y + 0.1), '#e8d2a8', 10, 3, 0.07, 6, 0.5)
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
      const wet = inPond && g < WATER_Y
      sound.play(wet ? 'splash' : 'land', 0.4 + impact)
      burst(P.pos.clone().setY((wet ? WATER_Y : g) + 0.05), wet ? '#bfefff' : '#e8d2a8', 8 + impact * 14, 3.5, 0.08, 8, 0.5)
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
  const step = animateHero(hero, { speed, grounded: P.grounded, swimming: P.swimming, vy: P.vy, dt })
  const wet = P.wading || P.swimming
  if (step) {
    sound.play(wet ? 'splash' : 'step', Math.min(1, 0.4 + speed / 10))
    if (wet) burst(P.pos.clone().setY(WATER_Y + 0.05), '#d8f6ff', 5, 2.5, 0.06, 6, 0.45)
    else if (speed > 7) emit(P.pos.clone().setY(P.pos.y + 0.08), new THREE.Vector3((Math.random() - 0.5) * 1.5, 0.8, (Math.random() - 0.5) * 1.5), _c.set('#d9c09a').multiplyScalar(0.7).clone(), 0.6, 0.12, 0, 2)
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
  if (state === 'cine') return updateCinematic()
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

let cine = null
const caps = $('#cine-caps')
function startCinematic() {
  const V = (x, y, z) => new THREE.Vector3(x, y, z)
  heroHead(_look)
  camOffset(_want, cam.wantDist)
  const end = _look.clone().add(_want)
  const pts = [camera.position.clone(), V(-40, 34, 98), V(-6, 22, 70), V(16, 15, 34), V(8, 9, 22), end]
  const looks = [lookTarget.clone(), V(-30, 2, 60), V(0, 8, 55), V(0, 9, 0), V(0, 6, -10), _look.clone()]
  cine = { t0: elapsed, dur: 10, path: new THREE.CatmullRomCurve3(pts, false, 'centripetal'), look: new THREE.CatmullRomCurve3(looks, false, 'centripetal') }
  document.body.classList.add('cine')
  caps.innerHTML = `
    <p class="cap cap-1" style="--d:0.5s"><span>${'THE CHRONICLE'.split('').map((c, i) => `<b style="--i:${i}">${c === ' ' ? '&nbsp;' : c}</b>`).join('')}</span></p>
    <p class="cap cap-2" style="--d:3.2s">Long ago, in a valley of stone and sunlight, a seeker carved his journey into the earth.</p>
    <p class="cap cap-3" style="--d:6.4s">Six temples. Six flames. <em>Your quest begins.</em></p>
    <button class="cap-skip">Skip ⏭</button>`
  caps.querySelector('.cap-skip').addEventListener('click', endCinematic)
}
function updateCinematic() {
  const k = Math.min(1, (elapsed - cine.t0) / cine.dur)
  const e = k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2
  camera.position.copy(cine.path.getPointAt(e))
  lookTarget.copy(cine.look.getPointAt(e))
  camera.lookAt(lookTarget)
  if (k >= 1) endCinematic()
}
function endCinematic() {
  if (state !== 'cine') return
  cine = null
  state = 'play'
  document.body.classList.remove('cine')
  caps.innerHTML = ''
  snapCamera()
  hud.classList.add('show')
  canvas.focus({ preventScroll: true })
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
  for (const r of ctx.relics) {
    if (r.taken) continue
    r.g.rotation.y += dt * 1.8
    r.g.position.y = r.y + Math.sin(t * 2.2 + r.phase) * 0.18
    if (Math.hypot(P.pos.x - r.x, P.pos.z - r.z) < 1.3 && Math.abs(cy - r.g.position.y) < 1.5) {
      r.taken = true
      r.g.visible = false
      relicsTaken++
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
  }
}

const _fw = new THREE.Vector3()
function updateFireLights() {
  const near = []
  for (const f of ctx.flames) {
    if (!f.lit) continue
    f.group.getWorldPosition(_fw)
    const d = (_fw.x - P.pos.x) ** 2 + (_fw.z - P.pos.z) ** 2
    if (d < 45 * 45) near.push({ f, d, x: _fw.x, y: _fw.y, z: _fw.z })
  }
  near.sort((a, b) => a.d - b.d)
  fireLights.forEach((l, i) => {
    const n = near[i]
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
  sparkVel.set((Math.random() - 0.34) * 0.64, 0.95 + Math.random() * 1.25, (Math.random() - 0.5) * 0.55)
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
    const d = Math.hypot(f.world.x - P.pos.x, f.world.z - P.pos.z)
    if (d > 38 || Math.random() > dt * (f.group.scale.x > 0.5 ? 3.1 : 0.95) * f.flicker) continue
    emitFireSpark(f)
  }
  // petals from the Tree of Knowledge
  if (ctx.petalOrigin && Math.hypot(ctx.petalOrigin.x - P.pos.x, ctx.petalOrigin.z - P.pos.z) < 40 && Math.random() < dt * 6) {
    const a = Math.random() * Math.PI * 2
    const d = Math.random() * 4.5
    emit(
      new THREE.Vector3(ctx.petalOrigin.x + Math.cos(a) * d, 6 + Math.random() * 3, ctx.petalOrigin.z + Math.sin(a) * d),
      new THREE.Vector3(0.6 + Math.random() * 0.4, -0.6, (Math.random() - 0.5) * 0.6),
      _c.set('#ffc2d8').multiplyScalar(2.2).clone(),
      5,
      0.09,
      0,
      0.05,
    )
  }
  // finale: the obelisk beam pulses and showers light
  if (finaleAt) {
    const k = Math.min(1, (t - finaleAt) / 2)
    ctx.obelisk.beam.material.opacity = k * (0.32 + Math.sin(t * 3) * 0.08)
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
  }
  updateDialog(dt)
  updateFire(elapsed, dt)
  updateFireLights()
  updateParticles(dt)
  updateMotes(elapsed, dt)
  updateCamera(dt)
  ctx.sky.position.copy(camera.position)
  sun.position.copy(P.pos).addScaledVector(SUN_DIR, 110)
  sun.target.position.copy(P.pos)
  composer.render()
}

/* ================================================================ boot */

function onResize() {
  const w = window.innerWidth
  const h = window.innerHeight
  camera.aspect = w / h
  camera.updateProjectionMatrix()
  renderer.setSize(w, h)
  composer.setSize(w, h)
  bloom.setSize(w, h)
  gtao?.setSize(w, h)
}
window.addEventListener('resize', onResize)

function start() {
  if (state !== 'intro') return
  sound.unlock()
  $('#q-intro').classList.add('gone')
  state = 'cine'
  if (reducedMotion) return endCinematic()
  sound.play('whoosh')
  startCinematic()
}
$('#intro-start').addEventListener('click', start)

async function boot() {
  const status = $('#intro-status')
  const bar = $('#intro-bar')
  // carved lettering needs the display font before textures are drawn
  if (document.fonts) {
    await Promise.race([
      Promise.all([document.fonts.load('700 48px Cinzel'), document.fonts.load('500 30px Cinzel')]),
      new Promise((r) => setTimeout(r, 2500)),
    ])
  }
  let assetsDone = false
  manager.onProgress = (_u, loaded, total) => {
    bar.style.width = `${Math.round((loaded / total) * 90)}%`
    status.textContent = `Unearthing the valley ${loaded}/${total}`
  }
  const ready = () => {
    if (assetsDone) return
    assetsDone = true
    state = 'intro'
    bar.style.width = '100%'
    status.textContent = 'The valley awaits.'
    document.body.classList.add('ready')
    const btn = $('#intro-start')
    btn.disabled = false
    btn.focus({ preventScroll: true })
  }
  manager.onLoad = ready
  setTimeout(ready, 9000)

  buildWorld(ctx)
  fxObjects.push(ctx.sky, ctx.water, ctx.obelisk.beam, ...ctx.flames.map((f) => f.volume))
  // reflections and ambient light come from the sky itself
  const pmrem = new THREE.PMREMGenerator(renderer)
  const envScene = new THREE.Scene()
  envScene.add(new THREE.Mesh(ctx.sky.geometry, ctx.sky.material))
  scene.environment = pmrem.fromScene(envScene, 0.03, 0.1, 1000).texture
  scene.environmentIntensity = 0.55

  $('#relic-count').textContent = `0/${ctx.relics.length}`
  placeHero(SPAWN.x, SPAWN.z, SPAWN.facing)
  camera.position.set(-70, 55, 130)
  lookTarget.set(0, 6, 0)
  renderer.setAnimationLoop(frame)

  if (import.meta.env.DEV) window.__quest = { P, ctx, cam, lightFlame, travelTo, get state() { return state } }
}

boot()
