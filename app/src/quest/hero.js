import * as THREE from 'three'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'

/*
 * The wanderer: an original adventurer assembled from CC0 assets by Quaternius
 * (Universal Base Characters, Modular Character Outfits - Fantasy and the Universal
 * Animation Library). Sculpted, textured and driven by recorded animation clips.
 * See public/quest/CREDITS.txt.
 */

const LOCO = [
  // clip, the ground speed (m/s) at which it plays at natural rate
  ['Idle_Loop', 0],
  ['Walk_Loop', 1.55],
  ['Jog_Fwd_Loop', 3.9],
  ['Sprint_Loop', 7.2],
]

export function buildHero({ url = '/quest/hero.glb', manager } = {}) {
  const root = new THREE.Group()
  root.name = 'hero'

  // soft contact shadow under the feet (the sun casts the real one)
  const blob = new THREE.Mesh(
    new THREE.CircleGeometry(0.42, 32).rotateX(-Math.PI / 2),
    new THREE.MeshBasicMaterial({ color: '#1c120a', transparent: true, opacity: 0.28, depthWrite: false }),
  )
  blob.renderOrder = 1

  const h = { root, blob, land: 0, mixer: null, actions: {}, cur: null, air: 'none', once: null, lastLocoT: 0, ready: false }

  new GLTFLoader(manager).load(url, (gltf) => {
    const model = gltf.scene
    model.traverse((o) => {
      if (!o.isMesh) return
      o.castShadow = true
      o.receiveShadow = true
      // skinned meshes move far from their bind-pose bounds
      o.frustumCulled = false
      for (const m of [].concat(o.material)) {
        if (/Hair/.test(m.name)) {
          // hair cards: alpha-tested, both sides
          m.alphaTest = 0.45
          m.transparent = false
          m.side = THREE.DoubleSide
          m.roughness = 0.55
        }
        m.envMapIntensity = 0.8
      }
    })
    root.add(model)
    h.mixer = new THREE.AnimationMixer(model)
    for (const clip of gltf.animations) {
      const a = h.mixer.clipAction(clip)
      if (!/Loop/.test(clip.name)) {
        a.setLoop(THREE.LoopOnce, 1)
        a.clampWhenFinished = true
      }
      h.actions[clip.name] = a
    }
    fadeTo(h, 'Idle_Loop', 0)
    h.ready = true
  })
  return h
}

function fadeTo(h, name, dur = 0.22, { restart = false, timeScale = 1 } = {}) {
  const next = h.actions[name]
  if (!next) return
  next.timeScale = timeScale
  if (h.cur === next && !restart) return
  next.enabled = true
  next.setEffectiveWeight(1)
  next.reset()
  next.play()
  if (h.cur && h.cur !== next) h.cur.crossFadeTo(next, dur, false)
  h.cur = next
}

/** Play a one-shot clip (e.g. Interact, Roll); locomotion resumes when it ends. */
export function playOnce(h, name, dur = 0.18) {
  if (!h.ready || !h.actions[name]) return
  h.once = name
  fadeTo(h, name, dur, { restart: true })
}

/**
 * s: { speed, grounded, vy, dt }
 * returns true on the frame a foot strikes the ground (footstep sounds)
 */
export function animateHero(h, s) {
  if (!h.ready) return false
  const { speed, grounded, vy, dt } = s
  h.land *= Math.exp(-8 * dt)
  let step = false

  if (h.once) {
    const a = h.actions[h.once]
    if (a.time >= a.getClip().duration - 0.05 || speed > 1 || !grounded) h.once = null
    else {
      h.mixer.update(dt)
      return false
    }
  }

  if (!grounded) {
    if (h.air === 'none') {
      h.air = vy > 2 ? 'start' : 'fall'
      fadeTo(h, h.air === 'start' ? 'Jump_Start' : 'Jump_Loop', 0.12, { restart: true, timeScale: 1.6 })
    } else if (h.air === 'start' && (vy < 1 || h.cur.time > h.cur.getClip().duration * 0.55)) {
      h.air = 'fall'
      fadeTo(h, 'Jump_Loop', 0.25)
    }
  } else {
    if (h.air !== 'none') {
      h.air = 'none'
      step = true
      if (h.land > 0.35 && speed < 2) {
        // hard landing: blend into the land clip from its contact frame
        fadeTo(h, 'Jump_Land', 0.08, { restart: true, timeScale: 1.4 })
        h.cur.time = 0.25
        h.once = 'Jump_Land'
        h.mixer.update(dt)
        return step
      }
    }
    // pick the locomotion clip for this speed and match its cadence to the ground speed
    let i = 0
    if (speed > 0.3) i = speed < 2.7 ? 1 : speed < 5.8 ? 2 : 3
    const [name, natural] = LOCO[i]
    const ts = i === 0 ? 1 : THREE.MathUtils.clamp(speed / natural, 0.65, 1.45)
    fadeTo(h, name, i === 0 ? 0.3 : 0.2, { timeScale: ts })
    // foot strikes fall at the start and middle of every locomotion cycle
    if (i > 0) {
      const d = h.cur.getClip().duration
      const u = (h.cur.time % d) / d
      const prev = h.lastLocoT
      if ((prev < 0.5 && u >= 0.5) || u < prev) step = true
      h.lastLocoT = u
    }
  }
  h.mixer.update(dt)
  return step
}
