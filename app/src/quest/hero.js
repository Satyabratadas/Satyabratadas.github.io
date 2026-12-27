import * as THREE from 'three'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { clamp, damp, smoothstep, springTo } from '../shared/motion.js'
import { GAITS, gaitFor, strike } from './gait.js'

/*
 * The wanderer: an original adventurer assembled from CC0 assets by Quaternius
 * (Universal Base Characters, Modular Character Outfits - Fantasy and the Universal
 * Animation Library). Sculpted, textured and driven by recorded animation clips.
 * See public/quest/CREDITS.txt.
 *
 * Every frame the recorded clips are blended by weight, then a few touches are added on top:
 * leaning into turns, knees that take up a landing, feet that find the step they stand on, and a
 * head that looks around.
 */

/** How fast one-shot clips play. */
const RATE = { Jump_Start: 1.6, Jump_Land: 1.4, Roll: 1.75 }
const ROLL_ENDS = 0.93 // seconds into the clip; after that it only stands still

export function buildHero({ url = '/quest/hero.glb', manager, dress } = {}) {
  const root = new THREE.Group()
  root.name = 'hero'
  const body = new THREE.Group() // leans; the root itself stays upright
  root.add(body)

  // soft contact shadow under the feet (the sun casts the real one)
  const blob = new THREE.Mesh(
    new THREE.CircleGeometry(0.42, 32).rotateX(-Math.PI / 2),
    new THREE.MeshBasicMaterial({ color: '#1c120a', transparent: true, opacity: 0.28, depthWrite: false }),
  )
  blob.renderOrder = 1

  const h = {
    root, body, blob, land: 0, mixer: null, clips: {}, air: 'none', once: null, ready: false,
    phase: 0, dip: [0], dipSpeed: [0], lean: 0, bank: 0, plant: 0, brace: 0, look: { yaw: 0, pitch: 0 }, glance: { yaw: 0, wait: 3 }, touched: [],
  }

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
        dress?.(m)
      }
    })
    body.add(model)
    const bones = (names, side) => names.map((n) => model.getObjectByName(side ? `${n}_${side}` : n))
    h.arms = ['l', 'r'].map((s) => bones(['upperarm', 'lowerarm', 'hand'], s))
    h.legs = ['l', 'r'].map((s) => bones(['thigh', 'calf', 'foot'], s))
    ;[h.pelvis, h.neck, h.head] = bones(['pelvis', 'neck_01', 'Head'])
    h.mixer = new THREE.AnimationMixer(model)
    for (const clip of gltf.animations) {
      const action = h.mixer.clipAction(clip)
      action.play()
      // times and weights are set by hand below; the mixer only blends
      action.enabled = false
      h.clips[clip.name] = { action, duration: clip.duration, time: 0, weight: 0 }
    }
    h.clips.Idle_Loop.weight = 1
    h.ready = true
  })
  return h
}

/** Blend toward `targets` (clip name to weight); `rate` is how quickly, per second. */
function blend(h, targets, dt, rate) {
  let total = 0
  for (const [name, c] of Object.entries(h.clips)) {
    const want = targets[name] ?? 0
    c.weight = damp(c.weight, want, rate, dt)
    if (Math.abs(c.weight - want) < 0.004) c.weight = want
    total += c.weight
  }
  for (const c of Object.values(h.clips)) {
    c.action.enabled = c.weight > 0
    if (!c.weight) continue
    c.action.setEffectiveWeight(c.weight / total)
    c.action.time = c.time
  }
  h.mixer.update(0)
}

/** Move a clip on; loops wrap, one-shots hold their last frame. Returns true when a loop wraps. */
function advance(h, name, dt) {
  const c = h.clips[name]
  c.time += dt
  if (c.time < c.duration) return false
  c.time = /Loop/.test(name) ? c.time % c.duration : c.duration - 1e-3
  return true
}

/** Play a one-shot clip (e.g. Interact, Roll); locomotion resumes when it ends. */
export function playOnce(h, name) {
  if (!h.ready || !h.clips[name]) return
  h.once = name
  h.clips[name].time = 0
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
const feet = [new THREE.Vector3(), new THREE.Vector3()]
const soles = [new THREE.Quaternion(), new THREE.Quaternion()]
const UP = new THREE.Vector3(0, 1, 0)

// The mixer only writes bones whose clip value changed, so whatever is added on top has to be taken
// off again before the next blend.
function touch(h, bone) {
  if (bone) h.touched.push([bone, bone.quaternion.clone(), bone.position.clone()])
}
function restore(h) {
  while (h.touched.length) { // newest first, in case a bone was touched twice
    const [bone, q, p] = h.touched.pop()
    bone.quaternion.copy(q)
    bone.position.copy(p)
  }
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
  const distance = clamp(direction.length(), Math.abs(a - b) + 0.001, a + b - 0.001)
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
  restore(h)
  h.once = null
  h.air = 'none'
  h.dip[0] = h.dipSpeed[0] = h.plant = h.brace = 0
  h.body.rotation.set(0, 0, 0)
  if (progress < 0.61) {
    advance(h, 'Jump_Loop', dt)
    blend(h, { Jump_Loop: 1 }, dt, 18)
  } else {
    h.clips.Jump_Land.time = THREE.MathUtils.lerp(0.2, 1.13, smoothstep(0.66, 1, progress))
    blend(h, { Jump_Land: 1 }, dt, 14)
  }
  for (const limb of [...h.arms, h.legs[0]]) for (const bone of limb.slice(0, 2)) touch(h, bone)
  h.root.updateWorldMatrix(true, true)
  const { edge, nx, nz } = ledge
  const grip = smoothstep(0.03, 0.21, progress) * (1 - smoothstep(0.49, 0.72, progress))
  for (let i = 0; i < h.arms.length; i++) {
    const side = i === 0 ? 1 : -1
    limbTarget.set(edge.x - nx * 0.095 - nz * side * 0.24, edge.y + 0.034, edge.z - nz * 0.095 + nx * side * 0.24)
    limbPole.set(nx * 0.38 - nz * side * 0.6, -0.85, nz * 0.38 + nx * side * 0.6)
    placeLimb(h.arms[i], limbTarget, limbPole, grip)
  }
  const foothold = smoothstep(0.49, 0.72, progress) * (1 - smoothstep(0.81, 1, progress))
  limbTarget.set(edge.x - nx * 0.25 - nz * 0.13, edge.y + 0.083, edge.z - nz * 0.25 + nx * 0.13)
  limbPole.set(-nx, 0.6, -nz)
  placeLimb(h.legs[0], limbTarget, limbPole, foothold)
}

/**
 * `s`: speed (m/s), grounded, swimming, vy, dt, plus `push` (forward acceleration, m/s²), `turn`
 * (rad/s, left is positive), `ground(x, z)` for the feet and `calm` for reduced motion.
 * Returns the foot that strikes the ground (1 left, -1 right), 1 for a finished swim stroke, or 0.
 */
export function animateHero(h, s) {
  if (!h.ready) return 0
  restore(h)
  const { speed, grounded, swimming, vy, dt } = s
  h.land *= Math.exp(-8 * dt)
  let step = 0
  let targets
  let rate = 11

  if (swimming) {
    h.once = null
    h.air = 'none'
    const moving = speed > 0.4
    const name = moving ? 'Swim_Fwd_Loop' : 'Swim_Idle_Loop'
    const stroke = advance(h, name, dt * (moving ? clamp(speed / 2.25, 0.7, 1.2) : 1))
    blend(h, { [name]: 1 }, dt, 9)
    h.body.rotation.set(0, 0, 0)
    h.dip[0] = h.dipSpeed[0] = h.plant = 0
    return moving && stroke ? 1 : 0
  }

  if (h.once) {
    const c = h.clips[h.once]
    const rolling = h.once === 'Roll'
    if (c.time >= (rolling ? ROLL_ENDS : c.duration - 0.05) || (!rolling && speed > 1) || !grounded) h.once = null
  }

  if (!grounded) {
    if (h.air === 'none') {
      h.air = vy > 2 ? 'start' : 'fall'
      h.clips[h.air === 'start' ? 'Jump_Start' : 'Jump_Loop'].time = 0
    } else if (h.air === 'start' && (vy < 1 || h.clips.Jump_Start.time > h.clips.Jump_Start.duration * 0.55)) h.air = 'fall'
    const name = h.air === 'start' ? 'Jump_Start' : 'Jump_Loop'
    advance(h, name, dt * (RATE[name] ?? 1))
    targets = { [name]: 1 }
    rate = h.air === 'start' ? 20 : 9
  } else {
    if (h.air !== 'none') {
      h.air = 'none'
      step = 1
      h.phase = 0 // the leading foot takes the landing
      if (h.land > 0.72 && speed > 4) {
        playOnce(h, 'Roll')
        h.clips.Roll.time = 0.12
      } else if (h.land > 0.35 && speed < 2) {
        // hard landing on the spot: blend into the land clip from its contact frame
        playOnce(h, 'Jump_Land')
        h.clips.Jump_Land.time = 0.25
      } else {
        h.dipSpeed[0] += 1.1 + h.land * 3.2 // the knees take it up without breaking stride
        h.brace = clamp(h.land * 1.1, 0, 0.6)
      }
    }
    if (h.once) {
      advance(h, h.once, dt * (RATE[h.once] ?? 1))
      targets = { [h.once]: 1 }
      rate = h.once === 'Interact' ? 13 : 24
    } else {
      const { weights, cadence, move } = gaitFor(speed)
      const before = h.phase
      if (move > 0) h.phase = (h.phase + cadence * dt) % 1
      else h.phase = 0
      GAITS.forEach((g) => (h.clips[g.clip].time = h.phase * h.clips[g.clip].duration))
      advance(h, 'Idle_Loop', dt)
      targets = { Idle_Loop: 1 - move }
      GAITS.forEach((g, i) => (targets[g.clip] = weights[i] * move))
      if (move > 0.3) step ||= strike(before, h.phase)
    }
  }
  // a landing taken at a run: bent legs and lowered arms, blended out over a few frames
  h.brace *= Math.exp(-7 * dt)
  if (h.brace > 0.02 && grounded && !h.once) {
    h.clips.Jump_Land.time = 0.3
    for (const k in targets) targets[k] *= 1 - h.brace
    targets.Jump_Land = h.brace
  }
  blend(h, targets, dt, rate)
  settle(h, s)
  return step
}

/** Everything that is added on top of the recorded clips. */
function settle(h, s) {
  const { speed, grounded, dt, calm } = s
  const standing = grounded && !h.once
  // lean into acceleration and turns; the feet stay where they are
  const k = calm ? 0.35 : 1
  h.lean = damp(h.lean, standing ? clamp((s.push ?? 0) * 0.009, -0.11, 0.13) * k : 0, 7, dt)
  h.bank = damp(h.bank, standing ? clamp(-(s.turn ?? 0) * speed * 0.011, -0.2, 0.2) * k : 0, 7, dt)
  h.body.rotation.set(h.lean, 0, h.bank)

  // where to look: ahead of the turn while moving, around the valley while waiting
  const g = h.glance
  if (standing && speed < 0.2) {
    g.wait -= dt
    if (g.wait <= 0) {
      g.yaw = Math.abs(g.yaw) > 0.1 ? 0 : (Math.random() < 0.5 ? -1 : 1) * (0.35 + Math.random() * 0.5)
      g.wait = 1.6 + Math.random() * 3.4
    }
  } else Object.assign(g, { yaw: 0, wait: 2.5 })
  const yaw = speed > 0.2 ? clamp((s.turn ?? 0) * 0.16, -0.5, 0.5) : g.yaw * k
  h.look.yaw = damp(h.look.yaw, standing ? yaw : 0, 3.2, dt)

  springTo(h.dip, h.dipSpeed, [0], dt, 260, 24)
  h.plant = damp(h.plant, standing && speed < 0.35 && s.ground ? 1 : 0, 8, dt)
  const turnHead = Math.abs(h.look.yaw) > 0.004
  const bendKnees = Math.abs(h.dip[0]) > 0.002 || h.plant > 0.01
  if (!turnHead && !bendKnees) return
  h.root.updateWorldMatrix(true, true)
  if (turnHead) {
    for (const [bone, share] of [[h.neck, 0.45], [h.head, 0.55]]) {
      if (!bone) continue
      touch(h, bone)
      // a turn about the world's up axis, expressed in the parent's space
      bone.parent.getWorldQuaternion(parentRotation)
      direction.copy(UP).applyQuaternion(parentRotation.invert())
      bone.quaternion.premultiply(rotation.setFromAxisAngle(direction, h.look.yaw * share))
      bone.updateWorldMatrix(false, true)
    }
  }
  if (!bendKnees || !h.pelvis) return
  const floor = h.root.position.y
  let drop = clamp(h.dip[0], -0.05, 0.24)
  h.legs.forEach((leg, i) => {
    leg[2].getWorldPosition(feet[i])
    leg[2].getWorldQuaternion(soles[i])
    const y = h.plant > 0.01 ? clamp(s.ground(feet[i].x, feet[i].z) - floor, -0.34, 0.34) * h.plant : 0
    feet[i].y += y
    drop = Math.max(drop, clamp(h.dip[0], -0.05, 0.24) - y)
  })
  touch(h, h.pelvis)
  h.pelvis.getWorldPosition(joint)
  joint.y -= drop
  h.pelvis.parent.worldToLocal(joint)
  h.pelvis.position.copy(joint)
  h.pelvis.updateWorldMatrix(false, true)
  const facing = h.root.rotation.y
  h.legs.forEach((leg, i) => {
    leg.forEach((bone) => touch(h, bone))
    limbPole.set(Math.sin(facing), 0.15, Math.cos(facing))
    placeLimb(leg, feet[i], limbPole, 1)
    // the sole keeps the angle the clip gave it
    leg[2].parent.getWorldQuaternion(parentRotation).invert()
    leg[2].quaternion.copy(parentRotation.multiply(soles[i]))
  })
}

/** World position of the foot that just landed. */
export function footOf(h, side, out) {
  const foot = h.ready && h.legs[side > 0 ? 0 : 1][2]
  if (!foot) return out.copy(h.root.position)
  return foot.getWorldPosition(out)
}
