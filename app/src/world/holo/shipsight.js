import * as THREE from 'three'
import { rng } from '../../shared/rng.js'
import { TONE } from './kit.js'
import { SCANNER, PATCH, PIPELINE, SCENE, SHIPS, STRIDE, TEST, boxOf, covers, windows } from './shipsight.data.js'

const V = (x, y, z) => new THREE.Vector3(x, y, z)
const REPO = 'https://github.com/Satyabratadas/Ship_Detection_Using_Satellite_Images'
const U = 1 / 80 // one patch is one unit wide
const wx = (px) => (px - SCENE.w / 2) * U
const wz = (py) => (py - SCENE.h / 2) * U

export default function shipsight(kit) {
  return {
    accent: '#38bdf8',
    links: [['Recorded scene output', `${REPO}/blob/main/plot_images/ship_detection_scene.png`]],
    fit: { r: 6.1, depth: 3.6, h: 5.2, square: true, yaw: 0.3, pitch: 0.5 },
    base: 7.4,
    steps: [scan(kit), inside(kit), results(kit)],
  }
}

function hull() {
  // seen from above: pointed bow, flat stern; one unit long, bow towards +x
  const s = new THREE.Shape()
  s.moveTo(-0.5, -0.12)
  s.lineTo(0.2, -0.13)
  s.quadraticCurveTo(0.42, -0.1, 0.5, 0)
  s.quadraticCurveTo(0.42, 0.1, 0.2, 0.13)
  s.lineTo(-0.5, 0.12)
  return new THREE.ExtrudeGeometry(s, { depth: 0.1, bevelEnabled: false }).rotateX(-Math.PI / 2)
}

/* ------------------------------------------------------------ sliding window over a drawn sea */

function scan(kit) {
  const group = kit.stage()
  const water = new THREE.ShaderMaterial({
    uniforms: { uTime: kit.time },
    vertexShader: 'varying vec2 vP; void main() { vP = position.xz; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: /* glsl */ `
      varying vec2 vP;
      uniform float uTime;
      float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float noise(vec2 p) {
        vec2 i = floor(p), f = fract(p);
        f = f * f * (3.0 - 2.0 * f);
        return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
      }
      void main() {
        float n = noise(vP * vec2(1.6, 3.2) + uTime * 0.12) * 0.6 + noise(vP * vec2(4.0, 9.0) - uTime * 0.2) * 0.4;
        vec3 c = mix(vec3(0.008, 0.05, 0.09), vec3(0.02, 0.15, 0.2), n);
        c += smoothstep(0.76, 0.92, n) * 0.09;
        gl_FragColor = vec4(c, 1.0);
      }`,
  })
  kit.mesh(new THREE.PlaneGeometry(SCENE.w * U, SCENE.h * U).rotateX(-Math.PI / 2), water, group)
  const edge = [V(-1, 0, -1), V(1, 0, -1), V(1, 0, 1), V(-1, 0, 1)].map((p) => V((p.x * SCENE.w * U) / 2, 0.01, (p.z * SCENE.h * U) / 2))
  kit.lines(edge.flatMap((p, i) => [p, edge[(i + 1) % 4]]), '#38bdf8', { opacity: 0.9, k: 1.4 }, group)

  const shape = hull()
  const body = kit.holo('#e2e8f0', { scan: 0.04 })
  const cabin = kit.holo('#f59e0b', { scan: 0.04 })
  const bridge = new THREE.BoxGeometry(0.16, 0.14, 0.13).translate(-0.28, 0.15, 0)
  const wake = new THREE.PlaneGeometry(0.75, 0.16).rotateX(-Math.PI / 2).translate(-0.88, 0.012, 0)
  const foam = kit.flat('#a5f3fc', { opacity: 0.2 })
  const boxes = SHIPS.map((s) => {
    const ship = new THREE.Group()
    ship.position.set(wx(s.x), 0.01, wz(s.y))
    ship.rotation.y = -s.rot
    ship.scale.setScalar(s.len * U)
    kit.mesh(shape, body, ship)
    kit.mesh(bridge, cabin, ship)
    kit.mesh(wake, foam, ship)
    group.add(ship)
    const b = boxOf(s)
    const c = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([x, z]) => V((x * b.w * U) / 2, 0, (z * b.h * U) / 2))
    const frame = new THREE.Group()
    frame.position.set(wx(b.x), 0.34, wz(b.y))
    kit.tube([...c, c[0]], 0.026, kit.flat('#4ade80', { k: 1.7 }), frame, 1)
    kit.label('ship', { size: 0.27, color: '#bbf7d0' }, frame).position.set(0, 0.24, (-b.h * U) / 2)
    group.add(frame)
    return frame
  })

  // satellite and its beam
  const sat = new THREE.Group()
  sat.position.set(0, 5, -0.4)
  kit.mesh(new THREE.BoxGeometry(0.6, 0.5, 0.5), kit.holo('#cbd5e1'), sat)
  for (const x of [-1, 1]) kit.mesh(new THREE.BoxGeometry(1.25, 0.03, 0.55).translate(x * 1.05, 0, 0), kit.holo('#3b82f6', { k: 1.2 }), sat)
  kit.mesh(new THREE.ConeGeometry(0.2, 0.26, 20, 1, true).translate(0, -0.36, 0), kit.holo('#e2e8f0', { side: THREE.DoubleSide }), sat)
  group.add(sat)
  const beam = kit.mesh(new THREE.BufferGeometry(), kit.flat('#38bdf8', { opacity: 0.13, side: THREE.DoubleSide }), group)
  beam.geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array(4 * 3 * 3), 3))
  beam.frustumCulled = false
  const half = (PATCH * U) / 2
  const ring = [V(-half, 0, -half), V(half, 0, -half), V(half, 0, half), V(-half, 0, half)]
  const patch = new THREE.Group()
  kit.tube([...ring, ring[0]], 0.022, kit.flat('#e0f2fe', { k: 1.8 }), patch, 1)
  group.add(patch)

  const path = windows()
  const firstSeen = SHIPS.map((s) => path.findIndex((w) => covers(w, s)))
  let at = 0
  let playing = true
  let rest = 0
  const show = (v) => {
    at = v
    const [x, y] = path[Math.floor(at)]
    patch.position.set(wx(x) + half, 0.42, wz(y) + half)
    const top = V(sat.position.x, sat.position.y - 0.45, sat.position.z)
    const p = beam.geometry.attributes.position
    ring.forEach((c, i) => {
      const n = ring[(i + 1) % 4]
      p.setXYZ(i * 3, top.x, top.y, top.z)
      p.setXYZ(i * 3 + 1, patch.position.x + c.x, 0.42, patch.position.z + c.z)
      p.setXYZ(i * 3 + 2, patch.position.x + n.x, 0.42, patch.position.z + n.z)
    })
    p.needsUpdate = true
    boxes.forEach((b, i) => (b.visible = at >= firstSeen[i]))
  }
  show(0)
  const found = () => boxes.filter((b) => b.visible).length
  return {
    name: 'Scan a scene',
    group,
    basis: 'Illustration.',
    source: ['The sea, ships and boxes are drawn by hand; this is not model output. Window size and step are from', ["the project's notebook", `${REPO}/blob/main/test.ipynb`], '.'],
    enter() {
      playing = !kit.reduced
      show(kit.reduced ? path.length - 1 : 0)
    },
    leave: () => (playing = false),
    caption: () =>
      `The project cuts a satellite scene into ${PATCH} × ${PATCH} pixel patches, moving ${STRIDE} pixels at a time, and asks a classifier about each one. Patch ${Math.floor(at) + 1} of ${path.length}: ${found()} of ${SHIPS.length} ships boxed.`,
    controls: [
      { type: 'range', label: 'Patch', min: 0, max: path.length - 1, get: () => Math.floor(at), set: (v) => ((playing = false), show(v)), text: (v) => `${v + 1} of ${path.length}` },
      {
        type: 'button',
        label: () => (playing ? 'Pause' : 'Play'),
        press() {
          playing = !playing
          if (playing && at >= path.length - 1) show(0)
        },
      },
    ],
    picks: [],
    update(dt, t) {
      if (!kit.reduced) sat.rotation.set(Math.sin(t * 0.5) * 0.05, Math.sin(t * 0.3) * 0.12, 0)
      if (!playing) return
      if (at >= path.length - 1) {
        rest += dt
        if (rest < 4) return
        rest = 0
        return show(0)
      }
      const before = Math.floor(at)
      show(Math.min(path.length - 1, at + dt * 16))
      if (Math.floor(at) !== before) kit.refresh()
    },
  }
}

/* ------------------------------------------------------------ one patch through the pipeline */

function inside(kit) {
  const group = kit.stage()
  const N = 20 // each block is 4 × 4 pixels
  const S = 0.17
  const rand = rng(5)
  const m = new THREE.Matrix4()
  const c = new THREE.Color()
  const pixels = kit.instances(new THREE.BoxGeometry(S * 0.92, S * 0.92, 0.1), kit.holo('#ffffff', { rim: 0.3, scan: 0.03 }), N * N, group)
  const bars = kit.instances(new THREE.BoxGeometry(0.2, 1, 0.2).translate(0, 0.5, 0), kit.holo('#a78bfa', { k: 1.2 }), PIPELINE.components, group)
  const tree = new THREE.ConeGeometry(0.13, 0.34, 6).translate(0, 0.17, 0)
  const trees = kit.instances(tree, kit.holo('#ffffff', { rim: 0.4, scan: 0.03 }), PIPELINE.trees, group)
  const Y = 2.7
  const signs = [
    [`${PATCH} × ${PATCH} pixels\n${PIPELINE.values.toLocaleString('en-US')} numbers`, -4.4],
    [`Isomap\n${PIPELINE.components} numbers`, -0.6],
    [`Random forest\n${PIPELINE.trees} trees vote`, 3.7],
  ]
  for (const [text, x] of signs) kit.label(text, { size: 0.38 }, group).position.set(x, 5.1, 0)
  for (const x of [-2.25, 1.05]) {
    const arrow = kit.mesh(new THREE.ConeGeometry(0.13, 0.34, 14).rotateZ(-Math.PI / 2), kit.flat('#e2e8f0', { k: 1.3 }), group)
    arrow.position.set(x, Y, 0)
  }
  const verdict = kit.label('', { size: 0.44, plate: true }, group)
  verdict.position.set(3.7, 0.55, 0.6)

  let ship = true
  let clock = 0
  const build = () => {
    const wobble = () => rand() * 0.25
    for (let i = 0; i < N * N; i++) {
      const u = ((i % N) + 0.5) / N - 0.5
      const v = 0.5 - (Math.floor(i / N) + 0.5) / N
      const a = u * 0.88 + v * 0.47
      const b = -u * 0.47 + v * 0.88
      const deck = ship && Math.abs(a) < 0.4 && Math.abs(b) < 0.115 * (a > 0.2 ? (0.4 - a) / 0.2 : 1)
      c.set(deck ? (a < -0.18 ? '#f59e0b' : '#e2e8f0') : '#0b5563').multiplyScalar(deck ? 1 : 0.6 + wobble() * 2)
      pixels.setColorAt(i, c)
      pixels.setMatrixAt(i, m.makeTranslation(-4.4 + ((i % N) - (N - 1) / 2) * S, Y + ((N - 1) / 2 - Math.floor(i / N)) * S, 0))
    }
    pixels.instanceColor.needsUpdate = pixels.instanceMatrix.needsUpdate = true
  }
  const heights = Array.from({ length: PIPELINE.components }, () => [0.5 + rand() * 2.2, 0.5 + rand() * 2.2])
  const votes = Array.from({ length: PIPELINE.trees }, () => rand())
  const yes = (i) => votes[i] < (ship ? 0.9 : 0.08)
  const votesFor = () => votes.filter((_, i) => yes(i)).length
  const draw = () => {
    const grow = Math.min(1, Math.max(0, (clock - 0.4) / 0.7))
    heights.forEach((h, i) => bars.setMatrixAt(i, m.compose(V(-0.6 + (i - 4.5) * 0.27, 1.3, 0), new THREE.Quaternion(), V(1, 0.02 + h[ship ? 0 : 1] * grow, 1))))
    bars.instanceMatrix.needsUpdate = true
    const cast = Math.floor((Math.min(1, Math.max(0, (clock - 1.2) / 1.4))) * PIPELINE.trees)
    for (let i = 0; i < PIPELINE.trees; i++) {
      trees.setMatrixAt(i, m.makeTranslation(3.7 + ((i % 10) - 4.5) * 0.36, 1.05 + Math.floor(i / 10) * 0.36, 0))
      trees.setColorAt(i, c.set(i >= cast ? '#475569' : yes(i) ? TONE.a : TONE.b).multiplyScalar(i >= cast ? 0.7 : 1.6))
    }
    trees.instanceMatrix.needsUpdate = trees.instanceColor.needsUpdate = true
    verdict.visible = cast === PIPELINE.trees
  }
  const restart = () => {
    clock = kit.reduced ? 9 : 0
    build()
    verdict.set(ship ? 'Ship' : 'No ship', ship ? '#4ade80' : '#94a3b8')
    draw()
  }
  restart()
  return {
    name: 'Inside one patch',
    group,
    basis: 'Illustration.',
    source: ['The patch, bars and votes are made up to show the steps. The sizes are the trained model’s settings, from', ['its results file', `${REPO}/blob/main/results_reports/training_results_isomap.csv`], '.'],
    fit: { r: 6.4, depth: 0.7, y0: 0.1, h: 5.7, yaw: 0, pitch: 0.08, maxYaw: 0.8 },
    base: 6.6,
    enter: restart,
    caption: () =>
      `A patch is ${PIPELINE.values.toLocaleString('en-US')} numbers. Isomap squeezes them into ${PIPELINE.components}, keeping similar patches close together. Then ${PIPELINE.trees} decision trees vote: blue for ship, pink for no ship. The majority wins${clock > 2.6 ? `, here ${votesFor()} to ${PIPELINE.trees - votesFor()}` : ''}.`,
    controls: [{ type: 'button', label: () => (ship ? 'Try a patch of open water' : 'Try a patch with a ship'), press: () => ((ship = !ship), restart()) }],
    picks: [],
    update(dt) {
      if (clock > 2.7) return
      clock += dt
      draw()
      if (clock > 2.7) kit.refresh()
    },
  }
}

/* ------------------------------------------------------------ recorded test result */

function results(kit) {
  const group = kit.stage()
  const COLS = 40
  const S = 0.27
  const wrong = new Set()
  const rand = rng(3)
  while (wrong.size < TEST.patches - TEST.right) wrong.add(Math.floor(rand() * TEST.patches))
  const tiles = kit.instances(new THREE.BoxGeometry(S * 0.8, S * 0.8, S * 0.5), kit.holo('#ffffff', { rim: 0.4, scan: 0.03 }), TEST.patches, group)
  const m = new THREE.Matrix4()
  const c = new THREE.Color()
  for (let i = 0; i < TEST.patches; i++) {
    const bad = wrong.has(i)
    tiles.setMatrixAt(i, m.makeTranslation(((i % COLS) - (COLS - 1) / 2) * S, 1.1 + Math.floor(i / COLS) * S, bad ? 0.24 : 0)) // mistakes also stand out in depth
    tiles.setColorAt(i, c.set(bad ? TONE.b : TONE.a).multiplyScalar(bad ? 1.9 : 1))
  }
  const accuracy = `${(TEST.accuracy * 100).toFixed(2)}%`
  kit.label(`${accuracy} right`, { size: 0.8 }, group).position.set(0, 1.1 + (TEST.patches / COLS) * S + 0.5, 0)
  return {
    name: 'Test result',
    group,
    basis: 'Recorded data.',
    source: ['From', ['the project’s test results', `${REPO}/blob/main/results_reports/test_results_pca.csv`], ', row RF_pca. Which tiles are pink has no meaning; only their number does.'],
    fit: { r: 5.6, depth: 0.4, y0: 0.5, h: 7.5, yaw: 0, pitch: 0.06, maxYaw: 0.8 },
    base: 5.8,
    caption: () =>
      `Each tile is one of ${TEST.patches} test patches the model had not seen. Random forest with PCA, the most accurate combination, got ${TEST.right} right (blue) and ${TEST.patches - TEST.right} wrong (pink). With Isomap, used for whole scenes, it got ${SCANNER.right} right.`,
    picks: [],
  }
}
