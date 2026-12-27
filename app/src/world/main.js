import * as THREE from 'three'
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
import { HACKATHONS, PROJECTS, ZONES } from './data.js'
import { HOLOGRAMS } from './holo/catalog.js'
import { icon } from './icons.js'
import { DRIVE, stepDrive } from './drive.js'
import { Dynamics, WHEEL_RADIUS } from './dynamics.js'
import { VehicleEffects } from './effects.js'
import { SpeedGauge } from './gauge.js'
import { Particles } from './particles.js'
import { damp, springTo, wobble } from '../shared/motion.js'
import { batchStatic, findAnimated } from '../shared/batch.js'
import { Quality, isSoftwareRenderer } from '../shared/quality.js'
import { Pipeline, setShadowSize } from '../shared/pipeline.js'
import { LoadProgress, compileScene, gpuIdle, timeSlicer, trackAssets, uploadTextures, warmUp } from '../shared/loading.js'
import { createRenderer, guardContext, showFallback } from '../shared/fallback.js'
import { Sequence, skips } from '../shared/sequence.js'
import { Progress } from '../shared/progress.js'
import { arrivedFrom, onReturn, passTo } from '../shared/portal.js'
import { mountSaved } from '../shared/saved.js'
import { isForControl, mountGraphicsMenu, releaseFocusAfterClick, pauseSoundWhenHidden } from '../shared/hud.js'
import './world.css'

const $ = (sel) => document.querySelector(sel)
const isTouch = window.matchMedia('(pointer: coarse)').matches
const lowPower = isTouch || (navigator.hardwareConcurrency ?? 8) <= 4
const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches
if (isTouch) document.body.classList.add('is-touch')

/* ================================================================ renderer */

const canvas = $('#scene')
const renderer = createRenderer(THREE, canvas)
const quality = new Quality({
  lowPower,
  software: isSoftwareRenderer(renderer.getContext()),
  levels: {
    high: { samples: 4, shadow: 2048, bloom: 1, grass: 1 },
    medium: { samples: 2, shadow: 1024, bloom: 0.75, grass: 0.7 },
    low: { samples: 0, shadow: 1024, bloom: 0.5, grass: 0.35 },
  },
  onChange: () => applyQuality(),
})
renderer.setPixelRatio(quality.pixelRatio)
renderer.setSize(window.innerWidth, window.innerHeight)
renderer.shadowMap.enabled = true
renderer.shadowMap.type = THREE.PCFShadowMap
renderer.toneMapping = THREE.ACESFilmicToneMapping
renderer.toneMappingExposure = 1.05

const scene = new THREE.Scene()
scene.fog = new THREE.FogExp2('#150d33', 0.0058)
const camera = new THREE.PerspectiveCamera(55, window.innerWidth / window.innerHeight, 0.1, 2000)
camera.position.set(6, 44, 96) // close to the intro orbit

function buildEnvironment() {
  const pmrem = new THREE.PMREMGenerator(renderer)
  const room = new RoomEnvironment()
  scene.environment = pmrem.fromScene(room, 0.04).texture
  room.dispose()
  pmrem.dispose()
}
buildEnvironment()
scene.environmentIntensity = 0.35

const composer = new Pipeline(renderer, quality.settings.samples)
const renderPass = new RenderPass(scene, camera)
composer.addPass(renderPass)
const bloom = new UnrealBloomPass(new THREE.Vector2(window.innerWidth, window.innerHeight), 0.6, 0.5, 0.86)
composer.addPass(bloom)
composer.addPass(new OutputPass())

/* ================================================================ lights */

scene.add(new THREE.HemisphereLight('#7c6cff', '#0d3b4a', 1.1))
const moonLight = new THREE.DirectionalLight('#dbe4ff', 2.2)
const MOON_OFFSET = new THREE.Vector3(-55, 40, -12)
moonLight.castShadow = true
moonLight.shadow.mapSize.setScalar(quality.settings.shadow)
Object.assign(moonLight.shadow.camera, { left: -40, right: 40, top: 40, bottom: -40, near: 1, far: 160 })
moonLight.shadow.bias = -0.0005
moonLight.shadow.normalBias = 0.04
scene.add(moonLight, moonLight.target)

function applyQuality() {
  const s = quality.settings
  composer.setSamples(s.samples)
  setShadowSize(moonLight, s.shadow)
  if (ctx.grass) ctx.grass.mesh.count = Math.round(ctx.grass.full * s.grass)
  effects.setLevel(quality.level)
  onResize()
  refreshGraphicsMenu()
}

/* ================================================================ state */

const manager = new THREE.LoadingManager()
const ctx = { scene, manager, lowPower }
const sound = new Sound()
const progress = new Progress('world')
let physics = null

const rover = buildCar({ lowPower })
rover.root.userData.dynamic = true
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

const particles = new Particles(scene)
const effects = new VehicleEffects(scene, particles, { reducedMotion })
const dynamics = new Dynamics({ calm: reducedMotion })
const burst = (...a) => particles.burst(...a)
const _p = new THREE.Vector3()

/* ================================================================ input */

const keys = new Set()
const joy = { x: 0, y: 0, active: false }
const cam = { dist: 14, height: 6, yaw: 0, dragging: false }
let state = 'loading' // loading | intro | cine | play | reward
let panelOpen = false
let nearZone = null

const GAME_KEYS = ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space']
window.addEventListener('keydown', (e) => {
  if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement || isForControl(e)) return
  if (e.metaKey || e.ctrlKey) return // browser shortcuts: Cmd+F must not switch the camera on
  if (GAME_KEYS.includes(e.code) && !panelOpen) e.preventDefault()
  if (state === 'intro' && (e.code === 'Enter' || e.code === 'Space')) return start()
  if (state === 'cine') return skips(e, cine) ? cine.skip() : undefined
  if (state === 'reward') return e.code === 'Escape' ? closeReward() : undefined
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
  if (e.code === 'Space' && !e.repeat) jumpAsked = performance.now()
  if (e.code === 'KeyF') toggleFace()
  if (e.code === 'KeyV' && !e.repeat) toggleVision()
  if (e.code === 'KeyC' && !e.repeat) toggleCompanion()
})
window.addEventListener('keyup', (e) => keys.delete(e.code))
window.addEventListener('blur', () => keys.clear())
pauseSoundWhenHidden(sound)
const down = (...codes) => codes.some((c) => keys.has(c))

let pointerStart = null
canvas.addEventListener('pointerdown', (e) => {
  if (state === 'cine') return cine.skip()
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
  if (d?.companion) return companion.tap()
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
  panelBody.innerHTML = renderPanel(id, focus, { holograms: true })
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
  showVisited(id)
  progress.add('visited', id)
  companion?.event('visited')
}
function showVisited(id) {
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
  localStorage.setItem('sd_help_seen', '1')
}
const refreshSaved = mountSaved($('#help-saved'), {
  summary: () => (progress.empty ? '' : `Kept in this browser: ${shardsTaken} of ${shards.length} shards, ${visited.size} of ${ZONES.length} sections explored.`),
  finished: () => complete,
  replay() {
    closeHelp()
    rewardDue = true
  },
  reset() {
    progress.reset()
    window.location.reload()
  },
})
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
  dynamics.reset(0)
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
    burst(_p.copy(player.pos).setY(0.5), z.color, 40, 9)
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
  burst(_p.copy(player.pos).setY(0.6), '#22d3ee', 40, 8)
  sound.play('teleport')
  if (msg) toast(msg)
}

function jump() {
  if (state !== 'play' || panelOpen || !player.grounded) return
  jumpAsked = -Infinity
  player.vy = DRIVE.jump
  player.grounded = false
  player.jumped = true
  companion?.event('jump')
  sound.play('jump')
  burst(_p.copy(player.pos).setY(player.pos.y + 0.2), '#a5f3fc', 14, 5, 0.18, 8, 0.6)
}

const refreshGraphicsMenu = mountGraphicsMenu($('#btn-gfx'), quality)
releaseFocusAfterClick(hud)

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
function closeFace() {
  face.stop()
  facePanel.classList.remove('open')
  $('#btn-face').classList.remove('on')
  faceReverse = 0
}
async function toggleFace() {
  if (face.state !== 'off') return closeFace()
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
// always closes: after a refusal, "Turn off" must not ask for the camera again
$('#face-off').addEventListener('click', closeFace)
window.addEventListener('pagehide', closeFace)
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

/* ================================================================ vision mode */

// Loaded on first use: visitors who never open it never download it.
let vision = null
let visionLoading = null
let visionOn = false
const btnVision = $('#btn-vision')
async function toggleVision() {
  if (state !== 'play') return
  visionOn = !visionOn
  btnVision.setAttribute('aria-pressed', String(visionOn))
  sound.play(visionOn ? 'open' : 'close')
  if (!vision && visionOn) {
    visionLoading ??= import('./vision/index.js').then(async ({ VisionMode }) => {
      const v = new VisionMode({
        scene, camera, renderer, composer, ctx, shards, player, quality, hud, isTouch, reducedMotion,
        getPhysics: () => physics,
        getInput: () => driveInput,
        getNearZone: () => nearZone,
      })
      await v.prepare()
      vision = v
    })
    try {
      await visionLoading
    } catch (err) {
      console.error('Vision Mode failed to load', err)
      visionLoading = null
      visionOn = false
      btnVision.setAttribute('aria-pressed', 'false')
      toast('Vision Mode could not be loaded. Check your connection and try again.')
      return
    }
  }
  vision?.set(visionOn, elapsed)
  if (visionOn) companion?.event('vision')
}
btnVision.addEventListener('click', toggleVision)

/* ================================================================ project holograms */

// The viewer and each demo are separate downloads, fetched when a visitor opens one.
let holo = null
let faceWasOn = false
async function openHologram(button) {
  const id = button.dataset.holo
  const project = [...PROJECTS, ...HACKATHONS].find((p) => p.holo === id)
  if (!project || button.getAttribute('aria-busy') === 'true') return
  button.setAttribute('aria-busy', 'true')
  try {
    if (!holo) {
      const { HoloViewer } = await import('./holo/viewer.js')
      holo ??= new HoloViewer({ renderer, composer, renderPass, quality, sound, reducedMotion, onClose: afterHologram })
    }
    await holo.open(id, { name: HOLOGRAMS[id].title, links: project.links ?? [project.link] })
    if (!holo.active) return
    holo.opener = button
    // nothing can be driven in here, so the camera should not keep watching
    faceWasOn = face.state !== 'off'
    if (faceWasOn) closeFace()
    sound.updateEngine({ speed: 0, throttle: 0, boost: 0, airborne: false, revs: 0, skid: 0 })
  } catch (err) {
    console.error('Hologram failed to load', err)
    toast('The hologram could not be loaded. Check your connection and try again.')
  } finally {
    button.removeAttribute('aria-busy')
  }
}
function afterHologram() {
  last = performance.now()
  keys.clear()
  holo.opener?.focus({ preventScroll: true })
  if (faceWasOn) toast('Face Drive was switched off while the hologram was open.', 4000)
  if (holo.opener) companion?.event('hologram', holo.opener.dataset.holo)
}
panelBody.addEventListener('click', (e) => {
  const b = e.target.closest('[data-holo]')
  if (b) openHologram(b)
})

/* ================================================================ companion drone */

// A download of its own, fetched behind the intro unless the visitor has switched the drone off before.
let companion = null
let companionLoading = null
let companionOn = localStorage.getItem('sd_companion') !== 'off'
const btnCompanion = $('#btn-companion')
function syncCompanionBtn() {
  btnCompanion.setAttribute('aria-pressed', String(companionOn))
  btnCompanion.title = companionOn ? 'Hide the companion drone (C)' : 'Bring the companion drone back (C)'
}
syncCompanionBtn()
function loadCompanion() {
  companionLoading ??= import('./companion/index.js').then(async ({ Companion }) => {
    const c = new Companion({
      scene, camera, renderer, composer, ctx, shards, player, visited, particles, sound, hud, isTouch, reducedMotion,
      rover: rover.root,
      getPhysics: () => physics,
      getNear: () => nearZone?.id ?? null,
      isReading: () => panelOpen || helpOpen || state !== 'play',
      act: companionAction,
    })
    await c.prepare()
    companion = c
  })
  companionLoading.catch(() => (companionLoading = null)) // the next try starts afresh
  return companionLoading
}
/** The drone joins once the visitor is driving; called again whenever that may have become true. */
function callCompanion(first) {
  if (state === 'play') companion?.set(companionOn, { first })
}
async function toggleCompanion() {
  if (state !== 'play') return
  companionOn = !companionOn
  localStorage.setItem('sd_companion', companionOn ? 'on' : 'off')
  syncCompanionBtn()
  sound.play(companionOn ? 'open' : 'close')
  if (!companion && companionOn) {
    try {
      await loadCompanion()
    } catch (err) {
      console.error('The companion failed to load', err)
      companionOn = false
      localStorage.setItem('sd_companion', 'off')
      syncCompanionBtn()
      toast('The companion could not be loaded. Check your connection and try again.')
      return
    }
  }
  callCompanion(false)
}
btnCompanion.addEventListener('click', toggleCompanion)
function companionAction({ type, id }) {
  if (state !== 'play') return
  if (type === 'go') return travelTo(id)
  // a hologram opens from its button, so that closing it leads back to the project
  const zone = PROJECTS.some((p) => p.holo === id) ? 'projects' : 'hackathons'
  openPanel(zone)
  const button = panelBody.querySelector(`[data-holo="${id}"]`)
  button.scrollIntoView({ block: 'center' })
  openHologram(button)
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

let cine = null // the sequence that is playing
const caps = $('#cine-caps')
function setCamera(eye, target) {
  camera.position.copy(eye)
  lookTarget.copy(target)
  camera.lookAt(target)
}
function playCine(sequence, captions = '') {
  cine = sequence
  state = 'cine'
  keys.clear()
  prompt.classList.remove('show')
  document.body.classList.add('cine')
  caps.innerHTML = `${captions}<button class="cap-skip">Skip ⏭</button>`
  caps.querySelector('.cap-skip').addEventListener('click', () => sequence.skip())
}
function endCine() {
  cine = null
  document.body.classList.remove('cine')
  caps.innerHTML = ''
}
function startCinematic() {
  const V = (x, y, z) => new THREE.Vector3(x, y, z)
  const about = ctx.zones.find((z) => z.id === 'about').landmark
  const contact = ctx.zones.find((z) => z.id === 'contact').landmark
  const end = desiredCamera(new THREE.Vector3())
  const pathPts = [camera.position.clone(), V(30, 120, 70), V(-46, 34, -4), V(-30, 16, -52), V(4, 11, -58), V(20, 9, -18), V(6, 7.5, 18), end]
  const lookPts = [lookTarget.clone(), V(0, 0, 0), contact.clone().setY(10), about.clone().setY(8), about.clone().setY(6), V(0, 9, -4), V(0, 3, 6), playerLook(new THREE.Vector3())]
  const path = new THREE.CatmullRomCurve3(pathPts, false, 'centripetal')
  const look = new THREE.CatmullRomCurve3(lookPts, false, 'centripetal')
  const duration = 8.2
  playCine(new Sequence({
    duration,
    update(t) {
      const k = t / duration
      const e = k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2
      setCamera(path.getPointAt(e), look.getPointAt(e))
    },
    done: endIntro,
  }), `
    <p class="cap cap-1" style="--d:0.6s"><span>${'SATYABRATA DAS'.split('').map((c, i) => `<b style="--i:${i}">${c === ' ' ? '&nbsp;' : c}</b>`).join('')}</span></p>
    <p class="cap cap-2" style="--d:3.1s">Computer Vision · Machine Learning · Real-time Systems</p>
    <p class="cap cap-3" style="--d:5.6s">Six sections to explore. <em>Your move.</em></p>`)
}
function endIntro() {
  endCine()
  state = 'play'
  quality.retry()
  snapCamera()
  hud.classList.add('show')
  callCompanion(true)
  setTimeout(() => {
    if (!localStorage.getItem('sd_help_seen')) openHelp()
    const id = location.hash.slice(1)
    if (ZONES.some((z) => z.id === id)) travelTo(id)
    else if (EXTRA_PANELS.some((z) => z.id === id)) openPanel(id)
  }, 400)
}

/* ================================================================ the ending */

// Twelve shards, one sequence. It is a download of its own, fetched when the last few are near.
let completion = null
let completionLoading = null
let complete = false // every shard has been found, now or on an earlier visit
let rewardDue = false
let visionPaused = false
/** Resolves either way; `completion` tells how it went. */
function loadCompletion() {
  completionLoading ??= import('./finale/index.js').then(async ({ Completion }) => {
    const made = new Completion({
      scene, camera, shards, sound, particles, icon, calm: reducedMotion,
      actions: { other: enterOtherWorld, stay: closeReward, again: () => { closeReward(); rewardDue = true } },
    })
    await compileScene(renderer, made.group, camera, composer.sceneTarget, { world: scene })
    made.hide()
    scene.add(made.group)
    completion = made
    if (complete && !rewardDue) made.restore()
  }).catch((err) => {
    console.warn('The ending could not be loaded', err)
    completionLoading = null
  })
  return completionLoading
}

/** Play the ending, for the first time or again. */
async function celebrate() {
  rewardDue = false
  await loadCompletion()
  if (!completion) {
    fireworks(player.pos.clone().setY(18), 6)
    sound.play('complete')
    toast(`<b>All ${shards.length} shards found.</b> You're thorough. So am I. <a href="#" data-contact>Let's talk →</a>`, 7000)
    return
  }
  if (state !== 'play' || panelOpen || helpOpen) return (rewardDue = true) // something was opened meanwhile
  visionPaused = visionOn
  if (visionOn) toggleVision()
  toastEl.classList.remove('show')
  const show = () => {
    endCine()
    state = 'reward'
    document.body.classList.add('rewarded')
    hud.inert = true
    completion.reward.open(`${shards.length} of ${shards.length} shards · ${visited.size} of ${ZONES.length} sections explored`)
  }
  const from = { eye: camera.position.clone(), target: lookTarget.clone() }
  const sequence = completion.sequence({
    from, cam: setCamera,
    formed: () => fireworks(new THREE.Vector3(0, 26, 0), 5),
    done: show,
  })
  playCine(sequence)
  if (reducedMotion) sequence.skip()
}
function closeReward() {
  if (state !== 'reward') return
  completion.reward.close()
  document.body.classList.remove('rewarded')
  hud.inert = false
  state = 'play'
  if (reducedMotion) snapCamera()
  canvas.focus({ preventScroll: true })
  if (visionPaused) toggleVision()
}

/** Leave for the ancient valley. This page and its island are gone before the next one loads. */
function enterOtherWorld() {
  sound.play('teleport')
  $('#passing').classList.add('on')
  setTimeout(() => passTo(`${import.meta.env.BASE_URL}quest/`, 'world'), reducedMotion ? 60 : 520)
}
onReturn(() => $('#passing').classList.remove('on'))

/** Put back what this visitor found before. */
function restoreProgress() {
  shards.forEach((s, i) => {
    s.taken = progress.has('shards', i)
    s.mesh.visible = s.halo.visible = !s.taken
  })
  shardsTaken = shards.filter((s) => s.taken).length
  shardCount.textContent = `${shardsTaken}/${shards.length}`
  complete = shardsTaken === shards.length
  for (const z of ZONES) if (progress.has('visited', z.id)) showVisited(z.id)
}

/* ================================================================ loop */

let shards = []
let shardsTaken = 0
let fireworksUntil = 0
const fireworksAt = new THREE.Vector3()
function fireworks(at, seconds) {
  fireworksAt.copy(at)
  fireworksUntil = elapsed + seconds
}
let shake = 0
let lastThud = 0
const driveInput = { fwd: 0, steer: 0, boost: false, brake: 0 }
let last = performance.now()
let elapsed = 0
let frameNo = 0
let faceReverse = 0
let jumpAsked = -Infinity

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
    // a tap can start and end between two frames: remember it briefly so it is never lost
    if (down('Space') || performance.now() - jumpAsked < 140) jump()
  }
  const boost = (down('ShiftLeft', 'ShiftRight') || faceBoost || (joy.active && Math.hypot(joy.x, joy.y) > 0.95)) && fwd > 0
  Object.assign(driveInput, { fwd, steer, boost, brake: faceBrake })
  stepDrive(player, driveInput, dt)
  player.steerVis = THREE.MathUtils.lerp(player.steerVis, steer, 1 - Math.exp(-10 * dt))

  const fx = Math.sin(player.heading)
  const fz = Math.cos(player.heading)
  player.vy -= DRIVE.gravity * dt
  const desired = { x: fx * player.speed * dt, y: player.vy * dt, z: fz * player.speed * dt }

  if (physics) {
    const res = physics.moveCar(player.pos, player.heading, desired)
    const wasGrounded = player.grounded
    if (res.grounded && !(player.jumped && player.vy > 0)) {
      if (!wasGrounded && player.air > 0.2) {
        const impact = Math.min(1, -player.vy / 25)
        player.springV -= impact * 4
        sound.play('land', 0.4 + impact)
        effects.land(player.pos, impact)
        shake = Math.max(shake, impact * 0.5)
        companion?.event('land', { impact, air: player.air })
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
    const { hit } = res
    if (hit && Math.hypot(hit.x - player.pos.x, hit.z - player.pos.z) > 4) Object.assign(hit, { x: player.pos.x + fx * 1.6, y: player.pos.y + 0.8, z: player.pos.z + fz * 1.6 })
    if (hit && want > 1e-4 && got / want < 0.6 && Math.abs(player.speed) > 3) {
      const ratio = got / want
      if (Math.abs(player.speed) > 10) {
        shake = Math.min(1, Math.abs(player.speed) / 30)
        sound.play('hit', Math.min(1, Math.abs(player.speed) / 30))
        effects.sparks(hit.x, hit.y, hit.z, hit.nx, hit.nz, Math.min(1, Math.abs(player.speed) / 30), fx * player.speed, fz * player.speed)
      }
      player.speed *= ratio < 0.15 ? -0.25 : Math.max(0.3, ratio)
    } else if (hit && Math.abs(player.speed) > 5) effects.scrape(dt, hit.x, hit.y, hit.z, hit.nx, hit.nz, fx * player.speed, fz * player.speed)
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
  if (player.pos.y < -45) {
    respawn('You drove off the island. Back at the start.')
    companion?.event('fell')
  }

  dynamics.update(dt, { speed: player.speed, steer, fwd, boost, brake: faceBrake, grounded: player.grounded })
  updateCarVisual(dt, fwd, boost)
  gauge.update(player.speed, boost)
  sound.updateEngine({ speed: player.speed, throttle: Math.abs(fwd), boost: dynamics.boost, airborne: !player.grounded, revs: dynamics.revs, skid: dynamics.skid })
  effects.update(dt, elapsed, camera.position, contacts, { speed: player.speed, heading: player.heading, yaw: rover.root.rotation.y, boost, grounded: player.grounded }, dynamics)
}

const gauge = new SpeedGauge($('.map-dial'), $('#speed-now'))
const contacts = rover.wheels.map(() => ({ x: 0, y: 0, z: 0, touching: false }))
const rise = [0, 0, 0, 0] // ground height under each wheel, relative to the car
const spring = [0]
const springV = [0]
const TIP_ON = glow('#f472b6', 3)
const TIP_OFF = glow('#f472b6', 0.6)

function updateCarVisual(dt, fwd, boost) {
  const { root, body, wheels, tip, glowDisc, flames } = rover
  const d = dynamics
  const yaw = player.heading + d.slide[0] // the tail steps out in a slide; the path does not change
  // per-wheel suspension via ground raycasts
  wheels.forEach((w, i) => {
    const c = contacts[i]
    let off = -0.3
    c.touching = false
    if (player.grounded) {
      _p.set(player.pos.x + w.x * Math.cos(yaw) + w.z * Math.sin(yaw), 0, player.pos.z - w.x * Math.sin(yaw) + w.z * Math.cos(yaw))
      const gy = physics ? physics.groundAt(_p.x, player.pos.y + 1.4, _p.z, 2.6) : 0
      if (gy !== null) {
        off = THREE.MathUtils.clamp(gy - player.pos.y, -0.4, 0.8)
        Object.assign(c, { x: _p.x, y: gy, z: _p.z, touching: true })
      }
    }
    rise[i] = off
  })
  const [fl, fr, rl, rr] = rise // order: (-x,+z), (+x,+z), (-x,-z), (+x,-z)
  root.position.copy(player.pos)
  root.rotation.y = yaw
  if (player.grounded) {
    root.position.y += Math.max(0, Math.min(fl, fr, rl, rr))
    root.rotation.x = damp(root.rotation.x, -Math.atan2((fl + fr) / 2 - (rl + rr) / 2, 2.13), 12, dt)
    root.rotation.z = damp(root.rotation.z, Math.atan2((fr + rr) / 2 - (fl + rl) / 2, 1.96), 12, dt)
  } else {
    // in the air: hold the take-off attitude and let the nose drop slowly
    root.rotation.x = damp(root.rotation.x, 0.1, 0.22, dt)
    root.rotation.z = damp(root.rotation.z, 0, 0.22, dt)
  }

  // body: bounces on landing, squats under power, dives under braking, leans in corners
  const v = Math.abs(player.speed)
  spring[0] = player.spring
  springV[0] = player.springV
  springTo(spring, springV, [0], dt, 90, 9)
  player.spring = spring[0]
  player.springV = springV[0]
  body.position.y = player.spring * 0.25 + Math.sin(elapsed * 30) * 0.012 * Math.min(1, v / 10)
  body.rotation.x = damp(body.rotation.x, -THREE.MathUtils.clamp(d.accel / 26, -1.4, 1.4) * 0.045, 7, dt)
  body.rotation.z = damp(body.rotation.z, -player.steerVis * (v * 0.005 + d.slip * 0.045), 6, dt)

  const mean = (fl + fr + rl + rr) / 4
  wheels.forEach((w, i) => {
    w.w.rotation.x = (w.w.rotation.x + (player.speed * dt) / WHEEL_RADIUS) % (Math.PI * 2)
    if (w.front) w.pivot.rotation.y = player.steerVis * 0.45 - d.slide[0] * 1.6 // counter-steer in a slide
    const target = player.grounded ? w.baseY + THREE.MathUtils.clamp(rise[i] - mean, -0.2, 0.2) : w.baseY - 0.16
    w.pivot.position.y = damp(w.pivot.position.y, target, 18, dt)
  })
  tip.material.color.copy(Math.sin(elapsed * 6) > 0 ? TIP_ON : TIP_OFF)
  glowDisc.visible = player.grounded
  glowDisc.material.opacity = 0.62 + 0.38 * Math.max(d.revs, d.boost)
  const flame = boost ? 1.25 + wobble(elapsed * 2.2, 1) * 0.25 : Math.abs(fwd) * (0.12 + d.revs * 0.22) * Math.min(1, v / 10)
  flames.forEach((f) => {
    const s = Math.max(0.001, damp(f.scale.z, flame, 30, dt))
    f.scale.set(s * 0.9 + 0.1, s * 0.9 + 0.1, s)
    f.visible = s > 0.02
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
  for (const [i, s] of shards.entries()) {
    if (s.taken) continue
    s.mesh.rotation.y += dt * 2
    s.mesh.position.y = 1.3 + Math.sin(t * 2.5 + s.phase) * 0.25
    s.halo.scale.setScalar(1 + Math.sin(t * 3 + s.phase) * 0.12)
    if (player.pos.y < 3.5 && Math.hypot(player.pos.x - s.x, player.pos.z - s.z) < 2.3) {
      s.taken = true
      s.mesh.visible = s.halo.visible = false
      shardsTaken++
      progress.add('shards', i)
      burst(s.mesh.position, '#f0abfc', 36, 9)
      shardCount.textContent = `${shardsTaken}/${shards.length}`
      const el = $('#shards')
      el.classList.remove('pop')
      void el.offsetWidth
      el.classList.add('pop')
      if (shardsTaken === shards.length) {
        complete = rewardDue = true
        progress.finish()
        sound.play('complete')
        toast(`<b>All ${shards.length} shards found.</b>`, 2400)
      } else {
        sound.play('shard')
        toast(`Shard collected <b>${shardsTaken}/${shards.length}</b>`, 1400)
      }
      companion?.event('shard')
    }
  }
  if (t < fireworksUntil && Math.random() < dt * 4) {
    const cols = ZONES.map((z) => z.color)
    const p = new THREE.Vector3(fireworksAt.x + (Math.random() - 0.5) * 40, fireworksAt.y + Math.random() * 12, fireworksAt.z + (Math.random() - 0.5) * 40)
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
const _shake = new THREE.Vector3()
function updateCamera(dt) {
  camera.position.sub(_shake) // last frame's shake never feeds into the follow motion
  _shake.set(0, 0, 0)
  if (state === 'cine') return cine.step(dt)
  if (state === 'reward') return completion.hold(setCamera)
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
  camera.lookAt(lookTarget)
  if (shake > 0) {
    if (!reducedMotion) camera.position.add(_shake.set(wobble(elapsed, 1), wobble(elapsed, 2), 0).multiplyScalar(shake * shake * 0.32))
    shake = Math.max(0, shake - dt * 2.6)
  }
  if (Math.abs(camera.fov - dynamics.fov[0]) > 0.01) {
    camera.fov = dynamics.fov[0]
    camera.updateProjectionMatrix()
  }
}

function frame() {
  const now = performance.now()
  if (holo?.active) {
    // the island waits: only the hologram is simulated and drawn
    const dt = Math.min((now - last) / 1000, 0.05)
    last = now
    elapsed += dt
    holo.update(dt, elapsed)
    composer.render()
    return
  }
  // nothing needs 60+ FPS while a panel or the help card is being read
  const reading = panelOpen || helpOpen
  if (reading && now - last < 31) return
  if (!reading) quality.frame(now - last)
  const dt = Math.min((now - last) / 1000, 0.05)
  last = now
  elapsed += dt
  frameNo++

  face.update(now)
  for (const u of ctx.updaters) u(elapsed, dt)
  updatePlayer(dt)
  physics?.step(dt)
  updateZones()
  updateShards(elapsed, dt)
  particles.update(dt)
  updateCamera(dt)
  companion?.update(dt, elapsed)
  completion?.update(dt, state === 'play')
  if (state === 'play') {
    if (shardsTaken >= shards.length - 4 && !completionLoading) loadCompletion()
    if (rewardDue && !panelOpen && !helpOpen) celebrate()
  }
  vision?.update(dt, elapsed)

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
  renderer.setPixelRatio(quality.pixelRatio)
  renderer.setSize(w, h)
  composer.setPixelRatio(quality.pixelRatio)
  composer.setSize(w, h)
  // bloom is measured in its own pixels: size it from the display, not from the current
  // render resolution, so the glow keeps its width when Auto changes resolution
  const k = Math.min(window.devicePixelRatio, 2) * quality.settings.bloom
  bloom.setSize(w * k, h * k)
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

function start() {
  if (state !== 'intro') return
  sound.unlock()
  $('#intro').classList.add('gone')
  if (reducedMotion) {
    endIntro()
    return
  }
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
  const from = arrivedFrom()
  const loading = new LoadProgress({
    bar: $('#intro-bar'),
    status: $('#intro-status'),
    stages: { fonts: 1, world: 3, physics: 4, assets: 2, shaders: 4 },
  })
  const assets = trackAssets(manager, (f) => loading.set('assets', f))
  loading.set('fonts', 0, 'Building the island…')
  const fontsReady = document.fonts
    ? Promise.race([
        Promise.all([document.fonts.load('800 64px "Bricolage Grotesque"'), document.fonts.load('600 32px "JetBrains Mono"')]),
        new Promise((r) => setTimeout(r, 2500)),
      ])
    : Promise.resolve()
  const physicsModule = import('./physics.js')
  physicsModule.catch(() => {}) // handled below; this only avoids an early "unhandled" warning
  await fontsReady
  loading.set('fonts', 1)

  const pause = timeSlicer()
  let built = 0
  await buildWorld(ctx, () => {
    loading.set('world', ++built / 10)
    return pause()
  })
  buildVegetation(ctx)
  shards = buildShards(ctx, 12)
  restoreProgress()
  loading.set('world', 1, 'Starting physics…')

  try {
    const { createPhysics } = await physicsModule
    physics = await createPhysics(ctx)
    physics.teleportCar(SPAWN.x, 0, SPAWN.z)
  } catch (err) {
    console.error('Physics failed to start', err)
  }
  loading.set('physics', 1, 'Preparing materials…')

  ctx.sky.userData.dynamic = true
  for (const s of shards) s.mesh.userData.dynamic = true
  for (const p of physics?.props ?? []) p.mesh.userData.dynamic = true
  ctx.animated = findAnimated(scene, ctx.updaters)
  batchStatic(scene, { skip: ctx.animated, cell: 40, keep: (o) => !!o.userData.zone })

  renderer.debug.checkShaderErrors = import.meta.env.DEV
  await compileScene(renderer, scene, camera, composer.sceneTarget, { onProgress: (f) => loading.set('shaders', f) })
  loading.set('assets', 0, 'Loading images…')
  await assets.settled(8000)
  await gpuIdle(renderer)
  await uploadTextures(renderer, scene)
  applyQuality()
  loading.set('assets', 0.95, 'Drawing the first frame…')
  await warmUp(renderer, composer, scene, camera)
  last = performance.now()
  renderer.setAnimationLoop(frame)

  loading.set('assets', 1)
  state = 'intro'
  const ready = shardsTaken ? `Welcome back. ${shardsTaken} of ${shards.length} shards found.` : from ? 'You stepped out of the valley. The island is ready.' : 'World ready.'
  $('#intro-status').textContent = assets.failed.length ? `${ready} Some images could not be loaded.` : ready
  document.body.classList.add('ready')
  const btn = $('#intro-start')
  btn.disabled = false
  btn.focus({ preventScroll: true })
  if (companionOn) {
    // nobody asked for it yet, so a failed download stays quiet; the button tries again
    loadCompanion().then(() => callCompanion(true), (err) => {
      console.warn('The companion is not available', err)
      companionOn = false
      syncCompanionBtn()
    })
  }

  // dev-only test hook (stripped from production builds)
  if (import.meta.env.DEV) window.__world = { player, physics, face, sound, ctx, placeCar, toggleFace, toggleVision, dynamics, effects, particles, rover, contacts, keys, get vision() { return vision }, get holo() { return holo }, get companion() { return companion }, visited, progress, lookTarget, celebrate: () => (rewardDue = true), get cine() { return cine }, get completion() { return completion }, get shards() { return shards }, quality, renderer, composer, scene, camera, get state() { return state } }
}

boot().catch((err) => {
  console.error(err)
  showFallback({ title: 'The world didn’t finish loading', text: 'Something went wrong while building it. Reloading may help.', retry: true })
})
