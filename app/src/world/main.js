import * as THREE from 'three'
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js'
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js'
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js'
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js'
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js'
import { buildWorld, buildShards, ISLAND_R, glow } from './builders.js'
import { buildCar, buildVegetation } from './models.js'
import { Sound } from './audio.js'
import { FaceControl } from './face.js'
import { renderPanel } from './panels.js'
import { mountLiveWidget, bindStatsPanel } from './live.js'
import { ZONES } from './data.js'
import { icon } from './icons.js'
import './world.css'

const $ = (sel) => document.querySelector(sel)
const isTouch = window.matchMedia('(pointer: coarse)').matches
const lowPower = isTouch || (navigator.hardwareConcurrency ?? 8) <= 4
const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches
if (isTouch) document.body.classList.add('is-touch')

/* ================================================================ renderer */

const canvas = $('#scene')
let renderer
try {
  renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' })
  if (!renderer.getContext()) throw new Error('no context')
} catch {
  $('#intro-status').textContent = 'Your browser can’t run the 3D world — taking you to the classic portfolio…'
  $('#intro-start').disabled = true
  setTimeout(() => location.replace('/'), 2800)
  throw new Error('WebGL unavailable')
}
renderer.setPixelRatio(Math.min(window.devicePixelRatio, lowPower ? 1.5 : 2))
renderer.setSize(window.innerWidth, window.innerHeight)
renderer.shadowMap.enabled = true
renderer.shadowMap.type = THREE.PCFShadowMap
renderer.toneMapping = THREE.ACESFilmicToneMapping
renderer.toneMappingExposure = 1.05

const scene = new THREE.Scene()
scene.fog = new THREE.FogExp2('#150d33', 0.0058)
const camera = new THREE.PerspectiveCamera(55, window.innerWidth / window.innerHeight, 0.1, 2000)
camera.position.set(70, 45, 90)

const pmrem = new THREE.PMREMGenerator(renderer)
scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture
scene.environmentIntensity = 0.35

const rt = new THREE.WebGLRenderTarget(window.innerWidth, window.innerHeight, { type: THREE.HalfFloatType, samples: lowPower ? 2 : 4 })
const composer = new EffectComposer(renderer, rt)
composer.addPass(new RenderPass(scene, camera))
const bloom = new UnrealBloomPass(new THREE.Vector2(window.innerWidth, window.innerHeight), 0.6, 0.5, 0.86)
composer.addPass(bloom)
composer.addPass(new OutputPass())

/* ================================================================ lights */

scene.add(new THREE.HemisphereLight('#7c6cff', '#0d3b4a', 1.1))
const moonLight = new THREE.DirectionalLight('#dbe4ff', 2.2)
const MOON_OFFSET = new THREE.Vector3(-55, 40, -12)
moonLight.castShadow = true
moonLight.shadow.mapSize.set(lowPower ? 1024 : 2048, lowPower ? 1024 : 2048)
Object.assign(moonLight.shadow.camera, { left: -40, right: 40, top: 40, bottom: -40, near: 1, far: 160 })
moonLight.shadow.bias = -0.0005
moonLight.shadow.normalBias = 0.04
scene.add(moonLight, moonLight.target)

/* ================================================================ state */

const manager = new THREE.LoadingManager()
const ctx = { scene, manager, lowPower }
const sound = new Sound()
let physics = null

const rover = buildCar({ lowPower })
scene.add(rover.root)

const SPAWN = { x: 0, z: 14, heading: Math.PI }
const player = {
  pos: new THREE.Vector3(SPAWN.x, 0, SPAWN.z),
  vy: 0,
  speed: 0,
  heading: SPAWN.heading,
  steerVis: 0,
  grounded: true,
  air: 0,
  lastGroundVy: 0,
  falling: false,
  spring: 0,
  springV: 0,
}

/* ================================================================ particles */

const MAX_P = 600
const pMesh = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial({ color: '#ffffff' }), MAX_P)
pMesh.frustumCulled = false
pMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage)
scene.add(pMesh)
const parts = Array.from({ length: MAX_P }, () => ({ life: 0, max: 1, p: new THREE.Vector3(), v: new THREE.Vector3(), size: 0.2, grav: 0 }))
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

function emit(pos, vel, color, life, size, grav = 0) {
  const i = pCursor
  pCursor = (pCursor + 1) % MAX_P
  const p = parts[i]
  p.p.copy(pos)
  p.v.copy(vel)
  p.life = p.max = life
  p.size = size
  p.grav = grav
  pMesh.setColorAt(i, color)
  pMesh.instanceColor.needsUpdate = true
}

function burst(pos, color, n = 28, speed = 7, size = 0.22, grav = 12, life = 1.1) {
  const c = new THREE.Color(color).multiplyScalar(3)
  for (let i = 0; i < n; i++) {
    const v = new THREE.Vector3(Math.random() - 0.5, Math.random() * 0.9 + 0.1, Math.random() - 0.5).normalize().multiplyScalar(speed * (0.4 + Math.random() * 0.6))
    emit(pos, v, c, life * (0.6 + Math.random() * 0.6), size, grav)
  }
}

function updateParticles(dt) {
  for (let i = 0; i < MAX_P; i++) {
    const p = parts[i]
    if (p.life <= 0) continue
    p.life -= dt
    p.v.y -= p.grav * dt
    p.v.multiplyScalar(1 - dt * 0.8)
    p.p.addScaledVector(p.v, dt)
    const k = Math.max(0, p.life / p.max) * p.size
    _q.setFromEuler(_e.set(p.life * 5, p.life * 3, 0))
    pMesh.setMatrixAt(i, _m.compose(p.p, _q, _s.set(k, k, k)))
  }
  pMesh.instanceMatrix.needsUpdate = true
}

/* ================================================================ input */

const keys = new Set()
const joy = { x: 0, y: 0, active: false }
const cam = { dist: 14, height: 6, yaw: 0, dragging: false }
let state = 'loading' // loading | intro | cine | play
let panelOpen = false
let nearZone = null

const GAME_KEYS = ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space']
window.addEventListener('keydown', (e) => {
  if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return
  if (GAME_KEYS.includes(e.code) && !panelOpen) e.preventDefault()
  if (state === 'intro' && (e.code === 'Enter' || e.code === 'Space')) return start()
  if (state === 'cine') return endCinematic()
  if (helpOpen) {
    if (['Escape', 'Enter', 'Space', 'KeyH'].includes(e.code)) closeHelp()
    return
  }
  if (e.code === 'Escape') {
    if (panelOpen) closePanel()
    return
  }
  if (panelOpen) return
  keys.add(e.code)
  if (e.code === 'KeyE' || e.code === 'Enter') interact()
  if (e.code === 'KeyH') openHelp()
  if (e.code === 'KeyR') respawn('Reset — crates rebuilt.', true)
  if (e.code === 'KeyF') toggleFace()
})
window.addEventListener('keyup', (e) => keys.delete(e.code))
window.addEventListener('blur', () => keys.clear())
const down = (...codes) => codes.some((c) => keys.has(c))

let pointerStart = null
canvas.addEventListener('pointerdown', (e) => {
  if (state === 'cine') return endCinematic()
  pointerStart = { x: e.clientX, y: e.clientY }
  if (e.pointerType === 'mouse') cam.dragging = true
})
window.addEventListener('pointermove', (e) => {
  if (cam.dragging && pointerStart) {
    cam.yaw -= e.movementX * 0.006
    cam.height = THREE.MathUtils.clamp(cam.height + e.movementY * 0.03, 2.5, 18)
  } else if (e.pointerType === 'mouse' && state === 'play') hoverCheck(e)
})
window.addEventListener('pointerup', (e) => {
  cam.dragging = false
  if (pointerStart && e.target === canvas && state === 'play') {
    if (Math.hypot(e.clientX - pointerStart.x, e.clientY - pointerStart.y) < 6) clickCheck(e)
  }
  pointerStart = null
})
canvas.addEventListener(
  'wheel',
  (e) => {
    e.preventDefault()
    cam.dist = THREE.MathUtils.clamp(cam.dist + e.deltaY * 0.015, 7, 34)
  },
  { passive: false },
)

const raycaster = new THREE.Raycaster()
const ndc = new THREE.Vector2()
function pick(e) {
  ndc.set((e.clientX / window.innerWidth) * 2 - 1, -(e.clientY / window.innerHeight) * 2 + 1)
  raycaster.setFromCamera(ndc, camera)
  return raycaster.intersectObjects(ctx.clickables ?? [], false)[0]?.object.userData
}
let lastHover = 0
function hoverCheck(e) {
  const now = performance.now()
  if (now - lastHover < 60) return
  lastHover = now
  canvas.style.cursor = pick(e) ? 'pointer' : ''
}
function clickCheck(e) {
  const d = pick(e)
  if (d?.zone) openPanel(d.zone, d.focus)
}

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
  $('#t-jump').addEventListener('pointerdown', () => jump())
  $('#t-act').addEventListener('pointerdown', () => interact())
}

/* ================================================================ HUD */

const hud = $('#hud')
const prompt = $('#prompt')
const panel = $('#panel')
const panelBody = $('#panel-body')
const toastEl = $('#toast')
const flash = $('#flash')
const shardCount = $('#shard-count')

function toast(html, ms = 2600) {
  toastEl.innerHTML = html
  toastEl.classList.add('show')
  clearTimeout(toast.t)
  toast.t = setTimeout(() => toastEl.classList.remove('show'), ms)
}

// panels that are not places on the island
const EXTRA_PANELS = [{ id: 'stats', title: 'Live Feed', label: 'Live Stats', color: '#4ade80' }]
let unbindPanel = null

function openPanel(id, focus) {
  const z = ZONES.find((x) => x.id === id) ?? EXTRA_PANELS.find((x) => x.id === id)
  if (!z) return
  keys.clear()
  if (ZONES.includes(z)) markVisited(id)
  panel.style.setProperty('--zc', z.color)
  $('#panel-eyebrow').textContent = z.title
  $('#panel-title').textContent = z.label
  unbindPanel?.()
  panelBody.innerHTML = renderPanel(id, focus)
  unbindPanel = id === 'stats' ? bindStatsPanel(panelBody) : null
  panelBody.scrollTop = 0
  panel.classList.add('open')
  panel.setAttribute('aria-hidden', 'false')
  panelOpen = true
  document.body.classList.add("panel-open")
  sound.play('open')
  history.replaceState(null, '', `#${id}`)
  if (focus !== undefined) {
    setTimeout(() => panelBody.querySelector(`[data-focus="${focus}"]`)?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 380)
  }
  $('#panel-close').focus({ preventScroll: true })
}

function closePanel() {
  unbindPanel?.()
  unbindPanel = null
  panel.classList.remove('open')
  panel.setAttribute('aria-hidden', 'true')
  panelOpen = false
  document.body.classList.remove("panel-open")
  sound.play('close')
  history.replaceState(null, '', location.pathname)
}
$('#panel-close').addEventListener('click', closePanel)

// icons for every [data-icon] element
for (const el of document.querySelectorAll('[data-icon]')) el.insertAdjacentHTML('afterbegin', icon(el.dataset.icon))
for (const li of document.querySelectorAll('#help li[data-icon]')) li.classList.add('has-icon')

// section dock (always-visible navigation)
const dockRow = $('#dock-row')
dockRow.innerHTML =
  ZONES.map(
    (z) =>
      `<button data-zone="${z.id}" style="--zc:${z.color}" title="Go to ${z.label}"><span class="d-ic">${icon(z.id, 19)}<i class="d-check">${icon('check', 11)}</i></span><span class="d-label" data-tiny="${z.tiny ?? z.short ?? z.label}">${z.short ?? z.label}</span></button>`,
  ).join('') +
  `<button data-panel="stats" class="d-live" style="--zc:#4ade80" title="Live LeetCode &amp; GitHub stats"><span class="d-ic">${icon('live', 19)}</span><span class="d-label" data-tiny="Live">Stats</span></button>` +
  `<a class="d-cv" href="/Satyabrata_Software_engineer_resume.pdf" target="_blank" rel="noreferrer" title="Open résumé (PDF)"><span class="d-ic">${icon('resume', 19)}</span><span class="d-label" data-tiny="CV">Résumé</span></a>`
dockRow.addEventListener('click', (e) => {
  const b = e.target.closest('button[data-zone]')
  if (b) travelTo(b.dataset.zone)
  const p = e.target.closest('button[data-panel]')
  if (p && state === 'play') openPanel(p.dataset.panel)
})

// always-on live activity widget (top-left); click for the full dashboards
const liveWidget = $('#live-widget')
mountLiveWidget(liveWidget)
liveWidget.addEventListener('click', () => state === 'play' && openPanel('stats'))
const visited = new Set()
function markVisited(id) {
  if (visited.has(id)) return
  visited.add(id)
  dockRow.querySelector(`[data-zone="${id}"]`)?.classList.add('visited')
  $('#dock-hint').textContent =
    visited.size === ZONES.length ? 'You have seen every section. Thanks for exploring!' : `${visited.size} of ${ZONES.length} sections explored`
}

// help card
const helpEl = $('#help')
let helpOpen = false
function openHelp() {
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
  localStorage.setItem('sd_help_seen', '1')
}
$('#help-ok').addEventListener('click', closeHelp)
$('#btn-help').addEventListener('click', openHelp)
helpEl.addEventListener('click', (e) => e.target === helpEl && closeHelp())

function placeCar(x, z, heading) {
  player.pos.set(x, 0, z)
  player.heading = heading
  player.speed = player.vy = 0
  player.falling = false
  player.grounded = true
  player.air = 0
  cam.yaw = 0
  physics?.teleportCar(x, 0, z)
  snapCamera()
}

function travelTo(id) {
  const z = ctx.zones.find((x) => x.id === id)
  if (!z || state !== 'play') return
  flash.classList.remove('go')
  void flash.offsetWidth
  flash.classList.add('go')
  sound.play('teleport')
  setTimeout(() => {
    placeCar(z.pad.x - z.dir.x * 3, z.pad.z - z.dir.z * 3, Math.atan2(z.dir.x, z.dir.z))
    burst(player.pos.clone().setY(0.5), z.color, 40, 9)
    openPanel(id)
  }, 180)
}

function interact() {
  if (state === 'play' && nearZone) openPanel(nearZone.id)
}
prompt.addEventListener('click', interact)

function respawn(msg, props = false) {
  placeCar(SPAWN.x, SPAWN.z, SPAWN.heading)
  if (props) physics?.resetProps()
  burst(player.pos.clone().setY(0.6), '#22d3ee', 40, 8)
  sound.play('teleport')
  if (msg) toast(msg)
}

function jump() {
  if (state !== 'play' || panelOpen || !player.grounded) return
  player.vy = 12.5
  player.grounded = false
  player.jumped = true
  sound.play('jump')
  burst(player.pos.clone().setY(0.2), '#a5f3fc', 14, 5, 0.18, 8, 0.6)
}

// sound toggle
const btnSound = $('#btn-sound')
const syncSoundBtn = () => {
  btnSound.innerHTML = icon(sound.muted ? 'muted' : 'sound')
  btnSound.title = sound.muted ? 'Unmute (sound is off)' : 'Mute sound'
}
syncSoundBtn()
btnSound.addEventListener('click', () => {
  sound.unlock()
  sound.setMuted(!sound.muted)
  syncSoundBtn()
})

/* ================================================================ face drive */

const facePanel = $('#facecam')
const faceStatus = $('#face-status')
const face = new FaceControl({
  video: $('#face-video'),
  canvas: $('#face-canvas'),
  onStatus: (msg, isError) => {
    faceStatus.textContent = msg
    faceStatus.classList.toggle('err', !!isError)
  },
})
async function toggleFace() {
  if (face.state !== 'off') {
    face.stop()
    facePanel.classList.remove('open')
    $('#btn-face').classList.remove('on')
    faceReverse = 0
    return
  }
  facePanel.classList.add('open')
  $('#btn-face').classList.add('on')
  const ok = await face.start()
  if (ok) {
    sound.play('face')
    toast('Face drive is on. Look at the screen with a relaxed face to calibrate.', 4000)
  } else if (face.state === 'off') {
    $('#btn-face').classList.remove('on')
  }
}
$('#btn-face').addEventListener('click', () => {
  sound.unlock()
  toggleFace()
})
$('#face-off').addEventListener('click', () => toggleFace())
$('#face-recal').addEventListener('click', () => face.recalibrate())
const meter = (id) => $(`#m-${id} i`)
const meters = { steer: meter('steer'), smile: meter('smile'), jaw: meter('jaw'), brow: meter('brow'), pucker: meter('pucker') }
function updateFaceHud() {
  if (!face.active) return
  const m = face.metrics
  const st = Math.max(-1, Math.min(1, m.steer))
  // screen-left = steer left (matches the mirrored preview)
  meters.steer.style.left = st > 0 ? `${50 - st * 50}%` : '50%'
  meters.steer.style.width = `${Math.abs(st) * 50}%`
  meters.smile.style.width = `${m.smile * 100}%`
  meters.jaw.style.width = `${m.jaw * 100}%`
  meters.brow.style.width = `${m.brow * 100}%`
  meters.pucker.style.width = `${m.pucker * 100}%`
  facePanel.dataset.state = face.state
  $('#face-fps').textContent =
    face.state === 'calibrating'
      ? `calibrating ${Math.round(face.calibProgress * 100)}%`
      : face.face
        ? `${Math.round(face.fps)} FPS · ${face.inferMs.toFixed(1)} ms`
        : 'searching…'
}

/* ================================================================ minimap */

const mini = $('#minimap')
const mctx = mini.getContext('2d')
function drawMinimap(shards) {
  const S = mini.width
  const k = (S / 2 - 8) / ISLAND_R
  mctx.clearRect(0, 0, S, S)
  mctx.save()
  mctx.translate(S / 2, S / 2)
  mctx.fillStyle = 'rgba(10, 18, 40, 0.75)'
  mctx.strokeStyle = 'rgba(34, 211, 238, 0.7)'
  mctx.lineWidth = 2
  mctx.beginPath()
  mctx.arc(0, 0, ISLAND_R * k, 0, Math.PI * 2)
  mctx.fill()
  mctx.stroke()
  for (const z of ctx.zones) {
    mctx.strokeStyle = z.color
    mctx.globalAlpha = 0.35
    mctx.beginPath()
    mctx.moveTo(z.dir.x * 8 * k, z.dir.z * 8 * k)
    mctx.lineTo(z.pad.x * k, z.pad.z * k)
    mctx.stroke()
    mctx.globalAlpha = 1
    mctx.fillStyle = z.color
    mctx.beginPath()
    mctx.arc(z.pad.x * k, z.pad.z * k, nearZone === z ? 7 : 5, 0, Math.PI * 2)
    mctx.fill()
  }
  mctx.fillStyle = '#f0abfc'
  for (const s of shards) if (!s.taken) mctx.fillRect(s.x * k - 1.5, s.z * k - 1.5, 3, 3)
  mctx.translate(player.pos.x * k, player.pos.z * k)
  mctx.rotate(Math.PI - player.heading)
  mctx.fillStyle = '#ffffff'
  mctx.beginPath()
  mctx.moveTo(0, -7)
  mctx.lineTo(5, 5)
  mctx.lineTo(0, 2)
  mctx.lineTo(-5, 5)
  mctx.closePath()
  mctx.fill()
  mctx.restore()
}

/* ================================================================ camera */

const camTarget = new THREE.Vector3()
const lookTarget = new THREE.Vector3()
function desiredCamera(out) {
  const h = player.heading + cam.yaw
  out.set(player.pos.x - Math.sin(h) * cam.dist, Math.max(player.pos.y, -6) + cam.height, player.pos.z - Math.cos(h) * cam.dist)
  return out
}
function playerLook(out) {
  return out.set(player.pos.x + Math.sin(player.heading) * 3, player.pos.y + 2.6, player.pos.z + Math.cos(player.heading) * 3)
}
function snapCamera() {
  desiredCamera(camera.position)
  playerLook(lookTarget)
  camera.lookAt(lookTarget)
}

/* ================================================================ cinematic */

let cine = null
const caps = $('#cine-caps')
function startCinematic() {
  const V = (x, y, z) => new THREE.Vector3(x, y, z)
  const about = ctx.zones.find((z) => z.id === 'about').landmark
  const contact = ctx.zones.find((z) => z.id === 'contact').landmark
  const end = desiredCamera(new THREE.Vector3())
  const pathPts = [camera.position.clone(), V(30, 120, 70), V(-46, 34, -4), V(-30, 16, -52), V(4, 11, -58), V(20, 9, -18), V(6, 7.5, 18), end]
  const lookPts = [lookTarget.clone(), V(0, 0, 0), contact.clone().setY(10), about.clone().setY(8), about.clone().setY(6), V(0, 9, -4), V(0, 3, 6), playerLook(new THREE.Vector3())]
  cine = {
    t0: elapsed,
    dur: 8.2,
    path: new THREE.CatmullRomCurve3(pathPts, false, 'centripetal'),
    look: new THREE.CatmullRomCurve3(lookPts, false, 'centripetal'),
  }
  document.body.classList.add('cine')
  caps.innerHTML = `
    <p class="cap cap-1" style="--d:0.6s"><span>${'SATYABRATA DAS'.split('').map((c, i) => `<b style="--i:${i}">${c === ' ' ? '&nbsp;' : c}</b>`).join('')}</span></p>
    <p class="cap cap-2" style="--d:3.1s">Computer Vision · Machine Learning · Real-time Systems</p>
    <p class="cap cap-3" style="--d:5.6s">Six sections to explore. <em>Your move.</em></p>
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
  setTimeout(() => {
    if (!localStorage.getItem('sd_help_seen')) openHelp()
    const id = location.hash.slice(1)
    if (ZONES.some((z) => z.id === id)) travelTo(id)
    else if (EXTRA_PANELS.some((z) => z.id === id)) openPanel(id)
  }, 400)
}

/* ================================================================ loop */

let shards = []
let shardsTaken = 0
let fireworksUntil = 0
let shake = 0
let lastThud = 0
const ACC = 26
const TURN = 2.3
const GRAVITY = 32
let last = performance.now()
let elapsed = 0
let frameNo = 0
const _wp = new THREE.Vector3()
let faceReverse = 0

function updatePlayer(dt) {
  let fwd = 0
  let steer = 0
  let faceBoost = false
  let faceBrake = 0
  const playing = !panelOpen && !helpOpen && state === 'play'
  if (playing) {
    fwd = (down('KeyW', 'ArrowUp') ? 1 : 0) - (down('KeyS', 'ArrowDown') ? 1 : 0)
    steer = (down('KeyA', 'ArrowLeft') ? 1 : 0) - (down('KeyD', 'ArrowRight') ? 1 : 0)
    if (joy.active) {
      fwd = -joy.y
      steer = -joy.x
      if (Math.abs(fwd) < 0.15) fwd = 0
    }
    if (face.driving || face.state === 'lost') {
      if (!steer) steer = face.steer
      if (!fwd) {
        if (face.brake > 0.15) {
          // open mouth: brake hard; keep holding once stopped to reverse
          if (player.speed > 0.6) faceBrake = face.brake
          else {
            faceReverse += dt
            if (faceReverse > 0.6 && face.driving) fwd = -0.6 * face.brake
          }
        } else {
          faceReverse = 0
          fwd = face.throttle
        }
      }
      faceBoost = face.boost
      if (face.consumeJump()) jump()
    }
    if (down('Space')) jump()
  }
  const boost = (down('ShiftLeft', 'ShiftRight') || faceBoost || (joy.active && Math.hypot(joy.x, joy.y) > 0.95)) && fwd > 0
  const max = boost ? 34 : 20

  if (fwd !== 0 && player.grounded) player.speed += fwd * ACC * (boost ? 1.5 : 1) * dt
  else if (player.grounded) player.speed *= Math.exp(-2.2 * dt)
  else player.speed *= Math.exp(-0.15 * dt)
  player.speed = THREE.MathUtils.clamp(player.speed, -10, Math.max(max, player.grounded ? max : Math.abs(player.speed)))
  if (faceBrake && player.grounded) player.speed = Math.max(0, player.speed - 45 * faceBrake * dt)

  const grip = THREE.MathUtils.clamp(player.speed / 7, -1, 1) * (player.grounded ? 1 : 0.35)
  player.heading += steer * TURN * grip * dt
  player.steerVis = THREE.MathUtils.lerp(player.steerVis, steer, 1 - Math.exp(-10 * dt))

  const fx = Math.sin(player.heading)
  const fz = Math.cos(player.heading)
  player.vy -= GRAVITY * dt
  const desired = { x: fx * player.speed * dt, y: player.vy * dt, z: fz * player.speed * dt }

  if (physics) {
    const res = physics.moveCar(player.pos, player.heading, desired)
    const wasGrounded = player.grounded
    if (res.grounded && !(player.jumped && player.vy > 0)) {
      if (!wasGrounded && player.air > 0.2) {
        const impact = Math.min(1, -player.vy / 25)
        player.springV -= impact * 4
        sound.play('land', 0.4 + impact)
        burst(player.pos.clone().setY(player.pos.y + 0.1), '#a5f3fc', 10 + impact * 20, 6, 0.16, 10, 0.5)
        shake = Math.max(shake, impact * 0.5)
      }
      player.grounded = true
      player.jumped = false
      player.air = 0
      player.lastGroundVy = res.mv.y / Math.max(dt, 1e-4)
      player.vy = 0
    } else {
      if (wasGrounded && !player.jumped) player.vy = Math.max(player.vy, player.lastGroundVy * 0.95)
      player.grounded = false
      player.air += dt
    }

    // wall hits
    const want = Math.hypot(desired.x, desired.z)
    const got = Math.hypot(res.mv.x, res.mv.z)
    if (res.hitStatic && want > 1e-4 && got / want < 0.6 && Math.abs(player.speed) > 3) {
      const ratio = got / want
      if (Math.abs(player.speed) > 10) {
        shake = Math.min(1, Math.abs(player.speed) / 30)
        sound.play('hit', Math.min(1, Math.abs(player.speed) / 30))
        burst(new THREE.Vector3(player.pos.x + fx * 1.6, player.pos.y + 1, player.pos.z + fz * 1.6), '#fde68a', 14, 6, 0.15, 10, 0.5)
      }
      player.speed *= ratio < 0.15 ? -0.25 : Math.max(0.3, ratio)
    }
    if (res.hitDynamic && Math.abs(player.speed) > 4 && elapsed - lastThud > 0.15) {
      lastThud = elapsed
      sound.play('thud', Math.min(1, Math.abs(player.speed) / 25))
      player.speed *= 0.96
    }
  } else {
    // physics unavailable: flat-ground fallback
    player.pos.x += desired.x
    player.pos.z += desired.z
    player.pos.y += desired.y
    if (player.pos.y <= 0 && Math.hypot(player.pos.x, player.pos.z) < ISLAND_R) {
      player.pos.y = 0
      player.vy = 0
      player.grounded = true
      player.jumped = false
    } else player.grounded = false
  }

  const r = Math.hypot(player.pos.x, player.pos.z)
  if (!player.falling && r > ISLAND_R && player.pos.y < -2) {
    player.falling = true
    sound.play('fall')
  }
  if (player.pos.y < -45) respawn('You drove off the island. Back at the start.')

  updateCarVisual(dt, fwd, boost)
  sound.updateEngine(player.speed, Math.abs(fwd), boost, !player.grounded)

  // dust / boost trail
  if (player.grounded && Math.abs(player.speed) > 6 && Math.random() < (boost ? 1 : 0.5)) {
    const side = Math.random() > 0.5 ? 1 : -1
    const back = new THREE.Vector3(player.pos.x - fx * 1.5 + fz * side * 0.9, player.pos.y + 0.25, player.pos.z - fz * 1.5 - fx * side * 0.9)
    const col = boost ? _c.set('#f472b6').multiplyScalar(3) : _c.set('#67e8f9').multiplyScalar(0.9)
    emit(back, new THREE.Vector3((Math.random() - 0.5) * 2, 1 + Math.random() * 1.5, (Math.random() - 0.5) * 2), col.clone(), 0.7, boost ? 0.3 : 0.2, 2)
  }
  return boost
}

function updateCarVisual(dt, fwd, boost) {
  const { root, body, wheels, tip, glowDisc, flames } = rover
  // per-wheel suspension via ground raycasts
  const h = []
  for (const w of wheels) {
    let off = -0.3
    if (physics && player.grounded) {
      physics.worldPoint({ x: w.x, z: w.z }, player.heading, _wp.set(player.pos.x, 0, player.pos.z))
      const gy = physics.groundAt(_wp.x, player.pos.y + 1.4, _wp.z, 2.6)
      off = gy === null ? -0.3 : THREE.MathUtils.clamp(gy - player.pos.y, -0.4, 0.8)
    }
    h.push(off)
  }
  const [fl, fr, rl, rr] = h // order: (-x,+z), (+x,+z), (-x,-z), (+x,-z)
  const pitch = player.grounded ? Math.atan2((fl + fr) / 2 - (rl + rr) / 2, 2.13) : root.rotation.x * -1 * 0.98 - 0.002
  const roll = player.grounded ? Math.atan2((fr + rr) / 2 - (fl + rl) / 2, 1.96) : root.rotation.z * 0.98
  const k = 1 - Math.exp(-12 * dt)
  root.position.copy(player.pos)
  root.position.y += player.grounded ? Math.max(0, Math.min(...h)) : 0
  root.rotation.y = player.heading
  root.rotation.x = THREE.MathUtils.lerp(root.rotation.x, -pitch, k)
  root.rotation.z = THREE.MathUtils.lerp(root.rotation.z, roll, k)

  // body spring
  player.springV += (-90 * player.spring - 9 * player.springV) * dt
  player.spring += player.springV * dt
  body.position.y = player.spring * 0.25 + Math.sin(elapsed * 30) * 0.012 * Math.min(1, Math.abs(player.speed) / 10)
  body.rotation.x = THREE.MathUtils.lerp(body.rotation.x, -fwd * 0.04 * Math.sign(player.speed || 1), 1 - Math.exp(-6 * dt))
  body.rotation.z = THREE.MathUtils.lerp(body.rotation.z, -player.steerVis * Math.abs(player.speed) * 0.005, 1 - Math.exp(-6 * dt))

  const mean = h.reduce((a, b) => a + b, 0) / 4
  wheels.forEach((w, i) => {
    w.w.rotation.x += (player.speed * dt) / 0.46
    if (w.front) w.pivot.rotation.y = player.steerVis * 0.45
    const target = player.grounded ? w.baseY + THREE.MathUtils.clamp(h[i] - mean, -0.2, 0.2) : w.baseY - 0.16
    w.pivot.position.y = THREE.MathUtils.lerp(w.pivot.position.y, target, 1 - Math.exp(-18 * dt))
  })
  tip.material.color.copy(glow('#f472b6', Math.sin(elapsed * 6) > 0 ? 3 : 0.6))
  glowDisc.visible = player.grounded
  const fl2 = boost ? 1 + Math.random() * 0.5 : Math.max(0.001, Math.abs(fwd) * 0.25 * Math.min(1, Math.abs(player.speed) / 10))
  flames.forEach((f) => {
    const s = THREE.MathUtils.lerp(f.scale.z, fl2, 0.4)
    f.scale.set(Math.max(0.001, s * 0.9 + 0.1), Math.max(0.001, s * 0.9 + 0.1), s)
  })
}

function updateZones() {
  let found = null
  for (const z of ctx.zones) {
    if (Math.hypot(player.pos.x - z.pad.x, player.pos.z - z.pad.z) < 6.2 && player.pos.y < 3) found = z
  }
  if (found !== nearZone) {
    nearZone = found
    dockRow.querySelectorAll(".near").forEach((b) => b.classList.remove("near"))
    if (found && state === 'play') {
      prompt.innerHTML = isTouch ? `Tap to open <b>${found.label}</b>` : `Press <kbd>E</kbd> to open <b>${found.label}</b>`
      prompt.style.setProperty('--zc', found.color)
      prompt.classList.add('show')
      dockRow.querySelector(`[data-zone="${found.id}"]`)?.classList.add('near')
      sound.play('zone')
    } else prompt.classList.remove('show')
  }
}

function updateShards(t, dt) {
  for (const s of shards) {
    if (s.taken) continue
    s.mesh.rotation.y += dt * 2
    s.mesh.position.y = 1.3 + Math.sin(t * 2.5 + s.phase) * 0.25
    s.halo.scale.setScalar(1 + Math.sin(t * 3 + s.phase) * 0.12)
    if (player.pos.y < 3.5 && Math.hypot(player.pos.x - s.x, player.pos.z - s.z) < 2.3) {
      s.taken = true
      s.mesh.visible = s.halo.visible = false
      shardsTaken++
      burst(s.mesh.position, '#f0abfc', 36, 9)
      shardCount.textContent = `${shardsTaken}/${shards.length}`
      const el = $('#shards')
      el.classList.remove('pop')
      void el.offsetWidth
      el.classList.add('pop')
      if (shardsTaken === shards.length) {
        fireworksUntil = t + 6
        sound.play('complete')
        toast(`<b>All ${shards.length} shards found.</b> You're thorough. So am I. <a href="#" data-contact>Let's talk →</a>`, 7000)
      } else {
        sound.play('shard')
        toast(`Shard collected <b>${shardsTaken}/${shards.length}</b>`, 1400)
      }
    }
  }
  if (t < fireworksUntil && Math.random() < dt * 4) {
    const cols = ZONES.map((z) => z.color)
    const p = new THREE.Vector3(player.pos.x + (Math.random() - 0.5) * 40, 18 + Math.random() * 12, player.pos.z + (Math.random() - 0.5) * 40)
    burst(p, cols[Math.floor(Math.random() * cols.length)], 60, 16, 0.35, 4, 1.8)
    sound.play('firework')
  }
}
toastEl.addEventListener('click', (e) => {
  if (e.target.closest('[data-contact]')) {
    e.preventDefault()
    travelTo('contact')
  }
})

const _desired = new THREE.Vector3()
const _origin = new THREE.Vector3(0, 2, 0)
function updateCamera(dt, boost) {
  if (state === 'cine') return updateCinematic()
  if (state !== 'play') {
    const a = elapsed * 0.05
    _desired.set(Math.sin(a) * 92, 38 + Math.sin(elapsed * 0.2) * 6, Math.cos(a) * 92)
    camera.position.lerp(_desired, 1 - Math.exp(-1.5 * dt))
    lookTarget.lerp(_origin, 1 - Math.exp(-2 * dt))
    camera.lookAt(lookTarget)
    return
  }
  if (Math.abs(player.speed) > 3 && !cam.dragging) cam.yaw *= Math.exp(-1.8 * dt)
  desiredCamera(_desired)
  camera.position.lerp(_desired, 1 - Math.exp(-(player.falling ? 1.5 : 4.5) * dt))
  if (camera.position.y < player.pos.y + 1.2 && !player.falling) camera.position.y = player.pos.y + 1.2
  playerLook(camTarget)
  lookTarget.lerp(camTarget, 1 - Math.exp(-8 * dt))
  if (shake > 0) {
    camera.position.x += (Math.random() - 0.5) * shake
    camera.position.y += (Math.random() - 0.5) * shake
    shake = Math.max(0, shake - dt * 3)
  }
  camera.lookAt(lookTarget)
  camera.fov = THREE.MathUtils.lerp(camera.fov, boost ? 66 : 55, 1 - Math.exp(-4 * dt))
  camera.updateProjectionMatrix()
}

function frame() {
  const now = performance.now()
  const dt = Math.min((now - last) / 1000, 0.05)
  last = now
  elapsed += dt
  frameNo++

  face.update(now)
  for (const u of ctx.updaters) u(elapsed, dt)
  const boost = updatePlayer(dt)
  physics?.step(dt)
  updateZones()
  updateShards(elapsed, dt)
  updateParticles(dt)
  updateCamera(dt, boost)

  ctx.sky.position.copy(camera.position)
  moonLight.position.copy(player.pos).add(MOON_OFFSET)
  moonLight.target.position.copy(player.pos)
  if (frameNo % 2 === 0) {
    drawMinimap(shards)
    updateFaceHud()
  }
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
}
window.addEventListener('resize', onResize)

function start() {
  if (state !== 'intro') return
  sound.unlock()
  $('#intro').classList.add('gone')
  if (reducedMotion) {
    state = 'cine'
    endCinematic()
    return
  }
  state = 'cine'
  sound.play('whoosh')
  startCinematic()
}
$('#intro-start').addEventListener('click', start)
$('#intro-classic').addEventListener('click', () => localStorage.setItem('sd_pref', 'classic'))
$('#hud-classic').addEventListener('click', () => localStorage.setItem('sd_pref', 'classic'))

// intro title letter reveal
const title = $('#intro-name')
title.innerHTML = title.textContent
  .split(' ')
  .map((word, wi) => `<span class="w${wi}">${[...word].map((c, i) => `<b style="--i:${i + wi * 10}">${c}</b>`).join('')}</span>`)
  .join(' ')

if (lowPower) $('#intro-hint').hidden = false

async function boot() {
  const fontsReady = document.fonts
    ? Promise.race([
        Promise.all([document.fonts.load('800 64px "Bricolage Grotesque"'), document.fonts.load('600 32px "JetBrains Mono"')]),
        new Promise((r) => setTimeout(r, 2500)),
      ])
    : Promise.resolve()
  const physicsModule = import('./physics.js')
  await fontsReady

  let assetsDone = false
  let physicsDone = false
  const bar = $('#intro-bar')
  const status = $('#intro-status')
  const tryReady = () => {
    if (!assetsDone || !physicsDone || state !== 'loading') return
    state = 'intro'
    bar.style.width = '100%'
    status.textContent = 'World ready.'
    document.body.classList.add('ready')
    const btn = $('#intro-start')
    btn.disabled = false
    btn.focus({ preventScroll: true })
  }
  manager.onProgress = (_u, loaded, total) => {
    bar.style.width = `${Math.round((loaded / total) * 85)}%`
    status.textContent = `Loading assets ${loaded}/${total}`
  }
  manager.onLoad = () => {
    assetsDone = true
    tryReady()
  }
  setTimeout(() => {
    assetsDone = true
    tryReady()
  }, 8000)

  buildWorld(ctx)
  buildVegetation(ctx)
  shards = buildShards(ctx, 12)
  shardCount.textContent = `0/${shards.length}`
  renderer.setAnimationLoop(frame)

  try {
    status.textContent = 'Starting physics…'
    const { createPhysics } = await physicsModule
    physics = await createPhysics(ctx)
    physics.teleportCar(SPAWN.x, 0, SPAWN.z)
  } catch (err) {
    console.error('Physics failed to start', err)
  }
  physicsDone = true
  tryReady()

  // dev-only test hook (stripped from production builds)
  if (import.meta.env.DEV) window.__world = { player, physics, face, sound, ctx, placeCar, toggleFace, get state() { return state } }
}

boot()
