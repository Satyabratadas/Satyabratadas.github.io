import * as THREE from 'three'
import { TONE } from './kit.js'
import { JOINTS, RepCounter, SET_SECONDS, angleAt, reading, scriptedAngle } from './bend.data.js'

const V = (x, y, z = 0) => new THREE.Vector3(x, y, z)
const REPO = 'https://github.com/AIForge10/RehabBuddy'
const NAMES = Object.keys(JOINTS)
const BONES = [['Head', 'Neck'], ['Neck', 'Shoulder'], ['Neck', 'Shoulder2'], ['Shoulder', 'Hip'], ['Shoulder2', 'Hip2'], ['Hip', 'Hip2'], ['Shoulder', 'Elbow'], ['Elbow', 'Wrist'], ['Shoulder2', 'Elbow2'], ['Elbow2', 'Wrist2'], ['Hip', 'Knee'], ['Knee', 'Ankle'], ['Ankle', 'Toe'], ['Hip2', 'Knee2'], ['Knee2', 'Ankle2'], ['Ankle2', 'Toe2']]

/** A standing figure facing +x, with one joint bent by `deg`. The near side is +z. */
function pose(joint, deg) {
  const a = (deg * Math.PI) / 180
  const p = {
    Head: V(0.06, 5.95), Neck: V(0, 5.25), Shoulder: V(0, 5.05, 0.62), Shoulder2: V(0, 5.05, -0.62), Hip: V(0, 3.05, 0.36), Hip2: V(0, 3.05, -0.36),
    Elbow2: V(-0.06, 4.05, -0.72), Wrist2: V(0.12, 3.1, -0.74), Knee: V(0, 1.7, 0.36), Knee2: V(0, 1.7, -0.36), Ankle: V(0, 0.32, 0.36), Ankle2: V(0, 0.32, -0.36), Elbow: V(0, 4.0, 0.66), Wrist: V(0, 3.05, 0.66),
  }
  if (joint === 'knee') p.Ankle = p.Knee.clone().add(V(-Math.sin(a), -Math.cos(a)).multiplyScalar(1.38)) // heel towards the back
  if (joint === 'elbow') p.Wrist = p.Elbow.clone().add(V(Math.sin(a), -Math.cos(a)).multiplyScalar(0.95))
  if (joint === 'shoulder') {
    // forwards and up, measured from the line down to the hip
    const down = p.Hip.clone().sub(p.Shoulder).normalize()
    const front = V(1, 0)
    const dir = down.multiplyScalar(Math.cos(a)).addScaledVector(front, Math.sin(a))
    p.Elbow = p.Shoulder.clone().addScaledVector(dir, 1.05)
    p.Wrist = p.Elbow.clone().addScaledVector(dir, 0.95)
  }
  const toe = (ankle, knee) => {
    const shin = ankle.clone().sub(knee).normalize()
    return ankle.clone().add(V(-shin.y, shin.x).multiplyScalar(0.42)).add(shin.multiplyScalar(0.1))
  }
  p.Toe = toe(p.Ankle, p.Knee)
  p.Toe2 = toe(p.Ankle2, p.Knee2)
  return p
}

export default function bend(kit) {
  const figure = new THREE.Group()
  kit.root.add(figure)
  const body = kit.instances(new THREE.CylinderGeometry(0.055, 0.055, 1, 8), kit.holo('#ffffff', { k: 1.1 }), BONES.length, figure)
  const names = Object.keys(pose('knee', 0))
  const dots = kit.instances(new THREE.SphereGeometry(0.13, 16, 12), kit.holo('#ffffff', { k: 1.2 }), names.length, figure)
  const sector = new THREE.RingGeometry(0.42, 0.74, 60, 1, 0, Math.PI)
  const arc = kit.mesh(sector, kit.flat('#fbbf24', { k: 1.3, opacity: 0.75, side: THREE.DoubleSide }), figure)
  const tag = kit.label('', { size: 0.62, color: '#fde68a' }, figure)
  const m = new THREE.Matrix4()
  const q = new THREE.Quaternion()
  const c = new THREE.Color()
  let name = 'knee'
  let angle = 0

  const setAngle = (deg) => {
    angle = deg
    const joint = JOINTS[name]
    const p = pose(name, deg)
    const [a, j, b] = joint.points.map((k) => p[k])
    BONES.forEach(([from, to], i) => {
      const d = p[to].clone().sub(p[from])
      body.setMatrixAt(i, m.compose(p[from].clone().addScaledVector(d, 0.5), q.setFromUnitVectors(V(0, 1), d.clone().normalize()), V(1, d.length(), 1)))
      const hot = joint.points.includes(from) && joint.points.includes(to)
      body.setColorAt(i, c.set(hot ? '#22d3ee' : from.endsWith('2') || to.endsWith('2') ? '#475569' : '#94a3b8').multiplyScalar(hot ? 1.5 : 1))
    })
    names.forEach((n, i) => {
      const hot = joint.points.includes(n)
      const s = n === 'Head' ? 2.3 : hot ? 1.35 : 0.85
      dots.setMatrixAt(i, m.compose(p[n], q.identity(), V(s, s, s)))
      dots.setColorAt(i, c.set(hot ? '#fbbf24' : n.endsWith('2') ? '#475569' : '#94a3b8').multiplyScalar(hot ? 1.5 : 1))
    })
    for (const i of [body, dots]) i.instanceMatrix.needsUpdate = i.instanceColor.needsUpdate = true

    // the arc shows the reading itself: from the straight position to the limb
    const measured = reading(joint, angleAt(a, j, b))
    const from = (joint.mode === 'flexion' ? j.clone().sub(a) : a.clone().sub(j)).normalize()
    const to = b.clone().sub(j).normalize()
    const side = to.clone().addScaledVector(from, -to.dot(from))
    if (side.lengthSq() < 1e-8) side.set(joint === JOINTS.knee ? -1 : 1, 0, 0)
    side.normalize()
    arc.matrixAutoUpdate = false
    arc.matrix.makeBasis(from, side, from.clone().cross(side)).setPosition(j)
    arc.matrixWorldNeedsUpdate = true
    sector.setDrawRange(0, Math.round((measured / 180) * 60) * 6)
    tag.set(`${Math.round(measured)}°`)
    tag.position.copy(j).addScaledVector(from.clone().add(side).normalize(), 1.3).setZ(j.z + 0.35)
    return measured
  }

  const pick = { type: 'select', label: 'Joint', options: NAMES.map((n) => JOINTS[n].label), get: () => NAMES.indexOf(name) }
  const measure = kit.stage()
  const three = [0, 1, 2].map(() => kit.label('', { size: 0.36 }, measure))
  const nameJoints = () => {
    const p = pose(name, angle)
    const clear = name === 'knee' ? 0.9 : -0.95 // the side the limb does not swing to
    JOINTS[name].points.forEach((k, i) => three[i].set(k).position.copy(p[k]).add(V(i === 2 ? -clear : clear, i === 2 ? 0.2 : 0, 0.2)))
  }
  const move = (deg) => {
    setAngle(deg)
    nameJoints()
  }

  return {
    accent: '#34d399',
    links: [['Demo video', 'https://youtu.be/U5zFyfAhQO4'], ['Live app', 'https://bendwith.us']],
    fit: { r: 2.2, depth: 1.6, h: 6.4, yaw: 0.35, pitch: 0.1 },
    base: 2.7,
    steps: [
      {
        name: 'Measure a joint',
        group: measure,
        basis: 'Drawn figure, real formula.',
        source: ['The angle is measured from three points of this figure with the formula in', ["the project's angle code", `${REPO}/blob/main/frontend/src/pose/angle.ts`], '. No camera is used here.'],
        enter() {
          figure.position.x = 0
          move(JOINTS[name].target * 0.75)
        },
        caption: () => {
          const j = JOINTS[name]
          return `The app finds three points, ${j.points.join(', ').toLowerCase().replace(/, (\w+)$/, ' and $1')}, and reads the angle between them: ${Math.round(angle)}°. ${j.mode === 'flexion' ? 'A straight limb reads 0°.' : 'An arm at the side reads 0°.'} The usual target for this joint is ${j.target}°.`
        },
        controls: [
          { ...pick, set: (i) => ((name = NAMES[i]), move(Math.min(angle, JOINTS[name].max))) },
          { type: 'range', label: 'Bend it', min: 0, max: 90, get: () => Math.round((angle / JOINTS[name].max) * 90), set: (v) => move((v / 90) * JOINTS[name].max), text: () => `${Math.round(angle)}°` },
        ],
        picks: [],
      },
      reps(kit, { figure, pick, getJoint: () => JOINTS[name], setName: (i) => (name = NAMES[i]), setAngle, getAngle: () => angle }),
    ],
  }
}

/* ------------------------------------------------------------ rep counting */

function reps(kit, { figure, pick, getJoint, setName, setAngle, getAngle }) {
  const group = kit.stage()
  const SPAN = 9 // seconds shown
  const N = SPAN * 60
  const W = 5.4
  const H = 3.6
  const X0 = -1.9
  const Y0 = 1.2
  const y = (deg) => Y0 + (deg / 150) * H
  const data = new Float32Array(N).fill(0)
  // the trace is a ribbon, because lines in WebGL are only ever one pixel wide
  const ribbon = new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(new Float32Array(N * 6), 3))
  ribbon.setIndex(Array.from({ length: N - 1 }, (_, i) => [2 * i, 2 * i + 1, 2 * i + 2, 2 * i + 1, 2 * i + 3, 2 * i + 2]).flat())
  const trace = kit.mesh(ribbon, kit.flat('#67e8f9', { k: 0.95, side: THREE.DoubleSide }), group)
  trace.frustumCulled = false
  const head = kit.mesh(new THREE.SphereGeometry(0.1, 14, 10), kit.flat('#67e8f9', { k: 1.8 }), group)
  kit.lines([V(X0, Y0), V(X0 + W, Y0), V(X0, Y0), V(X0, Y0 + H)], '#64748b', { opacity: 0.6 }, group)
  const marks = [['target', '#4ade80'], ['bent', '#fbbf24'], ['straight', '#94a3b8']].map(([key, hex]) => ({
    key,
    line: kit.lines([V(X0, 0), V(X0 + W, 0)], hex, { opacity: 0.75 }, group),
    label: kit.label('', { size: 0.3, color: hex, align: 'left', weight: 600 }, group),
  }))
  const score = kit.label('0 reps', { size: 0.72, align: 'left' }, group)
  score.position.set(X0, Y0 + H + 0.75, 0)
  const flags = Array.from({ length: 5 }, () => ({ label: kit.label('', { size: 0.29, plate: true }, group), at: -99, peak: 0 }))

  let counter = null
  let clock = 0
  let owed = 0
  let playing = true
  let note = ''
  const reset = () => {
    counter = new RepCounter(getJoint())
    clock = 0
    owed = 0
    note = ''
    data.fill(0)
    for (const f of flags) f.at = -99
    for (const k of marks) {
      const deg = getJoint()[k.key]
      k.line.position.y = y(deg)
      k.label.set({ target: `target ${deg}°`, bent: `rep starts ${deg}°`, straight: `rep ends ${deg}°` }[k.key])
      k.label.position.set(X0 + W + 0.12, y(deg), 0)
    }
    score.set('0 reps')
  }
  let next = 0
  const sample = (angle) => {
    clock += 1 / 60
    data.copyWithin(0, 1)
    data[N - 1] = angle
    const e = counter.update(angle, clock * 1000)
    if (!e) return false
    const f = flags[next++ % flags.length]
    f.at = clock
    f.peak = e.peak
    const good = e.counted && !e.notes.length
    f.label.set(good ? `✓ rep ${e.count}` : e.counted ? `rep ${e.count}: ${e.notes[0]}` : `✕ ${e.notes[0]}`, good ? '#4ade80' : e.counted ? '#fbbf24' : '#f87171')
    note = e.counted
      ? `Rep ${e.count} reached ${Math.round(e.peak)}°${good ? ' and counts in full.' : `: counted, but flagged as ${e.notes.join(' and ')}.`}`
      : 'That was too quick to be a person: treated as a camera glitch and not counted.'
    score.set(`${counter.count} rep${counter.count === 1 ? '' : 's'}`)
    return true
  }
  const draw = () => {
    const p = ribbon.attributes.position
    const DX = W / (N - 1)
    for (let i = 0; i < N; i++) {
      const slope = (y(data[Math.min(N - 1, i + 2)]) - y(data[Math.max(0, i - 2)])) / (4 * DX)
      const k = 0.03 / Math.hypot(1, slope)
      p.setXYZ(2 * i, X0 + i * DX + slope * k, y(data[i]) - k, 0.01)
      p.setXYZ(2 * i + 1, X0 + i * DX - slope * k, y(data[i]) + k, 0.01)
    }
    p.needsUpdate = true
    head.position.set(X0 + W, y(data[N - 1]), 0)
    for (const f of flags) {
      const age = clock - f.at
      f.label.visible = age < SPAN - 0.6
      f.label.position.set(Math.min(X0 + W - (age / SPAN) * W - 0.4, X0 + W - 2), y(Math.min(f.peak, 128)) + 0.36, 0.05)
    }
  }
  return {
    name: 'Count reps',
    group,
    basis: 'Simulated movement, real rules.',
    source: ['A scripted set runs through the thresholds and timing in', ["the project's rep counter", `${REPO}/blob/main/frontend/src/pose/repCounter.ts`], '. No camera is used here.'],
    fit: { r: 6, depth: 1.2, h: 6.5, yaw: 0, pitch: 0.06, maxYaw: 0.7 },
    base: 5.4,
    enter() {
      figure.position.x = -4.1
      playing = !kit.reduced
      reset()
      setAngle(0)
      draw()
    },
    caption: () =>
      note || (playing ? 'A rep starts above one line and ends below another, so a trembling limb is not counted twice. This set includes a shallow rep, a rushed one and a camera glitch.' : 'Move the limb with the slider: bend past the upper line, then straighten below the lower one.'),
    controls: [
      { ...pick, set: (i) => (setName(i), reset(), setAngle(0), draw()) },
      { type: 'range', label: 'Bend it', min: 0, max: 90, get: () => Math.round((getAngle() / getJoint().max) * 90), set: (v) => ((playing = false), setAngle((v / 90) * getJoint().max)), text: () => `${Math.round(getAngle())}°` },
      { type: 'button', label: () => (playing ? 'Move it yourself' : 'Play the set'), press: () => ((playing = !playing), reset(), setAngle(0)) },
    ],
    picks: [],
    update(dt) {
      owed = Math.min(owed + dt, 0.25)
      let changed = false
      while (owed >= 1 / 60) {
        owed -= 1 / 60
        changed = sample(playing ? scriptedAngle(getJoint(), clock) : getAngle()) || changed
      }
      if (playing) {
        setAngle(scriptedAngle(getJoint(), clock))
        kit.refresh()
        if (clock > SET_SECONDS * 6) reset() // the tally of a demo left running stays small
      } else if (changed) kit.refresh()
      draw()
    },
  }
}
