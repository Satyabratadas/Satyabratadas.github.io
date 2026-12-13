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
  ['Walk_Loop', 1.08],
  ['Jog_Fwd_Loop', 5.1],
  ['Sprint_Loop', 6.0],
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

  const h = { root, blob, land: 0, mixer: null, actions: {}, cur: null, air: 'none', once: null, gait: 0, ready: false }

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
    h.arms = ['l', 'r'].map((side) => ['upperarm', 'lowerarm', 'hand'].map((name) => model.getObjectByName(`${name}_${side}`)))
    h.leadingLeg = ['thigh_l', 'calf_l', 'foot_l'].map((name) => model.getObjectByName(name))
    h.ikPose = [...h.arms, h.leadingLeg].flatMap((limb) => limb.slice(0, 2))
      .filter(Boolean).map((bone) => ({ bone, base: new THREE.Quaternion() }))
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

function fadeTo(h, name, dur = 0.22, { restart = false, timeScale = 1, phase = 0 } = {}) {
  const next = h.actions[name]
  if (!next) return
  if (h.cur === next && !restart) {
    next.setEffectiveTimeScale(timeScale)
    return
  }
  next.reset().setEffectiveWeight(1).setEffectiveTimeScale(timeScale).play()
  next.time = phase * next.getClip().duration
  if (h.cur && h.cur !== next) h.cur.crossFadeTo(next, dur, false)
  h.cur = next
}

/** Play a one-shot clip (e.g. Interact, Roll); locomotion resumes when it ends. */
export function playOnce(h, name, dur = 0.18) {
  if (!h.ready || !h.actions[name]) return
  h.once = name
  h.gait = 0
  fadeTo(h, name, dur, { restart: true })
}

const joint = new THREE.Vector3()
const middle = new THREE.Vector3()
const end = new THREE.Vector3()
const direction = new THREE.Vector3()
const bend = new THREE.Vector3()
const desiredMiddle = new THREE.Vector3()
const desiredEnd = new THREE.Vector3()
const limbTarget = new THREE.Vector3()
const limbPole = new THREE.Vector3()
const rotation = new THREE.Quaternion()
const parentRotation = new THREE.Quaternion()

function restoreLimbPose(h) {
  if (!h.ikApplied) return
  for (const { bone, base } of h.ikPose) bone.quaternion.copy(base)
  h.ikApplied = false
}

function turnBone(bone, from, to) {
  bone.parent.getWorldQuaternion(parentRotation).invert()
  from.normalize().applyQuaternion(parentRotation)
  to.normalize().applyQuaternion(parentRotation)
  bone.quaternion.premultiply(rotation.setFromUnitVectors(from, to))
  bone.updateWorldMatrix(false, true)
}

function placeLimb([upper, lower, tip], target, pole, amount) {
  if (!upper || !lower || !tip || amount <= 0) return
  upper.getWorldPosition(joint)
  lower.getWorldPosition(middle)
  tip.getWorldPosition(end)
  const a = joint.distanceTo(middle)
  const b = middle.distanceTo(end)
  desiredEnd.copy(end).lerp(target, amount)
  direction.copy(desiredEnd).sub(joint)
  const distance = THREE.MathUtils.clamp(direction.length(), Math.abs(a - b) + 0.001, a + b - 0.001)
  direction.normalize()
  bend.copy(pole).addScaledVector(direction, -pole.dot(direction)).normalize()
  // Project the elbow or knee onto the circle where both bone lengths meet.
  const projection = (a * a - b * b + distance * distance) / (2 * distance)
  desiredMiddle.copy(joint).addScaledVector(direction, projection)
    .addScaledVector(bend, Math.sqrt(Math.max(0, a * a - projection * projection)))
  desiredEnd.copy(joint).addScaledVector(direction, distance)
  turnBone(upper, middle.sub(joint), desiredMiddle.sub(joint))
  lower.getWorldPosition(middle)
  tip.getWorldPosition(end)
  turnBone(lower, end.sub(middle), desiredEnd.sub(middle))
}

export function animateMantle(h, ledge, progress, dt) {
  if (!h.ready) return
  restoreLimbPose(h)
  h.once = null
  h.gait = 0
  h.air = 'none'
  if (progress < 0.61) fadeTo(h, 'Jump_Loop', 0.12)
  else {
    fadeTo(h, 'Jump_Land', 0.16)
    h.cur.time = THREE.MathUtils.lerp(0.20, 1.13, THREE.MathUtils.smoothstep(progress, 0.66, 1))
  }
  h.mixer.update(dt)
  for (const { bone, base } of h.ikPose) base.copy(bone.quaternion)
  h.ikApplied = true
  h.root.updateWorldMatrix(true, true)
  const { edge, nx, nz } = ledge
  const grip = THREE.MathUtils.smoothstep(progress, 0.03, 0.21) *
    (1 - THREE.MathUtils.smoothstep(progress, 0.49, 0.72))
  for (let i = 0; i < h.arms.length; i++) {
    const side = i === 0 ? 1 : -1
    limbTarget.set(edge.x - nx * 0.095 - nz * side * 0.24, edge.y + 0.034, edge.z - nz * 0.095 + nx * side * 0.24)
    limbPole.set(nx * 0.38 - nz * side * 0.6, -0.85, nz * 0.38 + nx * side * 0.6)
    placeLimb(h.arms[i], limbTarget, limbPole, grip)
  }
  const foothold = THREE.MathUtils.smoothstep(progress, 0.49, 0.72) *
    (1 - THREE.MathUtils.smoothstep(progress, 0.81, 1))
  limbTarget.set(edge.x - nx * 0.25 - nz * 0.13, edge.y + 0.083, edge.z - nz * 0.25 + nx * 0.13)
  limbPole.set(-nx, 0.6, -nz)
  placeLimb(h.leadingLeg, limbTarget, limbPole, foothold)
}

/** Returns true when a foot strikes the ground or a swim stroke completes. */
export function animateHero(h, s) {
  if (!h.ready) return false
  restoreLimbPose(h)
  const { speed, grounded, swimming, vy, dt } = s
  h.land *= Math.exp(-8 * dt)
  let step = false

  if (swimming) {
    h.once = null
    h.air = 'none'
    h.gait = 0
    const moving = speed > 0.4
    const rate = THREE.MathUtils.clamp(speed / 2.25, 0.7, 1.2)
    fadeTo(h, moving ? 'Swim_Fwd_Loop' : 'Swim_Idle_Loop', 0.24, { timeScale: moving ? rate : 1 })
    const before = h.cur.time
    h.mixer.update(dt)
    return moving && h.cur.time < before
  }

  if (h.once) {
    const a = h.actions[h.once]
    if (a.time >= a.getClip().duration - 0.05 || speed > 1 || !grounded) h.once = null
    else {
      h.mixer.update(dt)
      return false
    }
  }

  if (!grounded) {
    h.gait = 0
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
    if (speed > 0.16) i = speed < 2.15 ? 1 : speed < 6.1 ? 2 : 3
    const [name, natural] = LOCO[i]
    const phase = i && h.gait ? h.cur.time / h.cur.getClip().duration : 0
    const ts = i === 0 ? 1 : THREE.MathUtils.clamp(speed / natural, 0.25, 1.6)
    fadeTo(h, name, i === 0 ? 0.2 : 0.18, { timeScale: ts, phase })
    h.gait = i
    if (i > 0) {
      const d = h.cur.getClip().duration
      const before = h.cur.time
      h.mixer.update(dt)
      return step || h.cur.time < before || (before < d * 0.5 && h.cur.time >= d * 0.5)
    }
  }
  h.mixer.update(dt)
  return step
}
