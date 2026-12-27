import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { glow, freeSpot, ISLAND_R } from './builders.js'
import { rng } from '../shared/rng.js'

/* ================================================================ car */

export function buildCar({ lowPower = false } = {}) {
  const root = new THREE.Group()
  root.rotation.order = 'YXZ'
  const body = new THREE.Group()
  root.add(body)

  const W = 1.78
  const paint = new THREE.MeshPhysicalMaterial({
    color: '#111a3a',
    metalness: 0.6,
    roughness: 0.32,
    clearcoat: 1,
    clearcoatRoughness: 0.12,
  })

  // side profile (u = length along Z, v = height)
  const profile = [
    [-1.55, 0.36],
    [1.5, 0.36],
    [1.64, 0.52],
    [1.6, 0.72],
    [1.38, 0.86],
    [0.55, 0.96],
    [-0.05, 1.42],
    [-0.95, 1.44],
    [-1.42, 1.02],
    [-1.62, 0.9],
    [-1.62, 0.5],
  ]
  const shape = new THREE.Shape(profile.map(([u, v]) => new THREE.Vector2(u, v)))
  const shellGeo = new THREE.ExtrudeGeometry(shape, { depth: W, bevelEnabled: true, bevelSize: 0.07, bevelThickness: 0.09, bevelSegments: 4, curveSegments: 4 })
  shellGeo.translate(0, 0, -W / 2)
  shellGeo.rotateY(-Math.PI / 2)
  const shell = new THREE.Mesh(shellGeo, paint)
  shell.castShadow = true
  body.add(shell)

  // glass greenhouse
  const glassShape = new THREE.Shape(
    [
      [0.62, 0.93],
      [0.02, 1.38],
      [-0.9, 1.4],
      [-1.36, 1.0],
      [-1.3, 0.93],
    ].map(([u, v]) => new THREE.Vector2(u, v)),
  )
  const gW = W + 0.2
  const glassGeo = new THREE.ExtrudeGeometry(glassShape, { depth: gW, bevelEnabled: false })
  glassGeo.translate(0, 0, -gW / 2)
  glassGeo.rotateY(-Math.PI / 2)
  const glass = new THREE.Mesh(
    glassGeo,
    new THREE.MeshPhysicalMaterial({ color: '#0c4a6e', metalness: 0.1, roughness: 0.05, emissive: '#22d3ee', emissiveIntensity: 0.25, transmission: 0, transparent: true, opacity: 0.92 }),
  )
  glass.scale.set(1, 1.0, 1)
  body.add(glass)
  const roof = new THREE.Mesh(new THREE.BoxGeometry(W + 0.24, 0.06, 0.85), paint)
  roof.position.set(0, 1.43, -0.47)
  body.add(roof)

  // neon side stripes
  const stripeMat = new THREE.MeshBasicMaterial({ color: glow('#22d3ee', 3) })
  ;[-1, 1].forEach((s) => {
    const st = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.05, 2.9), stripeMat)
    st.position.set(s * (W / 2 + 0.095), 0.66, 0)
    body.add(st)
  })

  // lights
  const head = new THREE.Mesh(new THREE.BoxGeometry(W - 0.1, 0.07, 0.05), new THREE.MeshBasicMaterial({ color: glow('#f0f9ff', 4) }))
  head.position.set(0, 0.76, 1.66)
  const tail = new THREE.Mesh(new THREE.BoxGeometry(W, 0.08, 0.05), new THREE.MeshBasicMaterial({ color: glow('#ef4444', 2.5) }))
  tail.position.set(0, 0.86, -1.7)
  body.add(head, tail)

  // spoiler
  const wing = new THREE.Mesh(new THREE.BoxGeometry(W + 0.2, 0.05, 0.42), paint)
  wing.position.set(0, 1.32, -1.5)
  wing.rotation.x = -0.12
  body.add(wing)
  ;[-0.6, 0.6].forEach((x) => {
    const strut = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.32, 0.12), paint)
    strut.position.set(x, 1.13, -1.45)
    body.add(strut)
  })
  const wingEdge = new THREE.Mesh(new THREE.BoxGeometry(W + 0.22, 0.02, 0.02), new THREE.MeshBasicMaterial({ color: glow('#f472b6', 3) }))
  wingEdge.position.set(0, 1.35, -1.71)
  body.add(wingEdge)

  // antenna
  const antenna = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.02, 0.9, 4), new THREE.MeshStandardMaterial({ color: '#94a3b8' }))
  antenna.position.set(0.55, 1.85, -0.8)
  const tip = new THREE.Mesh(new THREE.SphereGeometry(0.07, 10, 6), new THREE.MeshBasicMaterial({ color: glow('#f472b6', 3) }))
  tip.position.set(0.55, 2.32, -0.8)
  body.add(antenna, tip)

  // exhaust flames
  const flameMat = new THREE.MeshBasicMaterial({ color: glow('#f472b6', 3.5), transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false })
  const coreMat = new THREE.MeshBasicMaterial({ color: glow('#e0f2fe', 4), transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false })
  const flames = [-0.5, 0.5].map((x) => {
    const g = new THREE.Group()
    const outer = new THREE.Mesh(new THREE.ConeGeometry(0.16, 1, 10, 1, true), flameMat)
    const inner = new THREE.Mesh(new THREE.ConeGeometry(0.07, 0.6, 8, 1, true), coreMat)
    outer.rotation.x = inner.rotation.x = -Math.PI / 2
    outer.position.z = inner.position.z = -0.5
    g.add(outer, inner)
    g.position.set(x, 0.5, -1.68)
    g.scale.setScalar(0.001)
    body.add(g)
    return g
  })

  // wheels
  const tire = new THREE.MeshStandardMaterial({ color: '#0a0a12', roughness: 0.85 })
  const rimMat = new THREE.MeshStandardMaterial({ color: '#cbd5e1', metalness: 1, roughness: 0.25 })
  const hubMat = new THREE.MeshBasicMaterial({ color: glow('#22d3ee', 2.5) })
  const tireGeo = new THREE.CylinderGeometry(0.46, 0.46, 0.36, 24)
  tireGeo.rotateZ(Math.PI / 2)
  const spokeGeo = new THREE.BoxGeometry(0.04, 0.56, 0.08)
  const wheels = []
  for (const [x, z] of [[-0.98, 1.08], [0.98, 1.08], [-0.98, -1.05], [0.98, -1.05]]) {
    const pivot = new THREE.Group()
    pivot.position.set(x, 0.46, z)
    const w = new THREE.Group()
    const t = new THREE.Mesh(tireGeo, tire)
    t.castShadow = true
    w.add(t)
    const side = x > 0 ? 1 : -1
    for (let k = 0; k < 5; k++) {
      const sp = new THREE.Mesh(spokeGeo, rimMat)
      sp.rotation.x = (k / 5) * Math.PI
      sp.position.x = side * 0.17
      w.add(sp)
    }
    const hub = new THREE.Mesh(new THREE.TorusGeometry(0.3, 0.035, 6, 24), hubMat)
    hub.rotation.y = Math.PI / 2
    hub.position.x = side * 0.19
    w.add(hub)
    pivot.add(w)
    root.add(pivot)
    wheels.push({ pivot, w, front: z > 0, left: x > 0, baseY: 0.46, x, z })
  }

  // headlight beam + underglow
  const spot = new THREE.SpotLight('#e0f2fe', lowPower ? 40 : 70, 45, 0.5, 0.6, 1.4)
  spot.position.set(0, 1, 1.4)
  const spotTarget = new THREE.Object3D()
  spotTarget.position.set(0, 0, 12)
  root.add(spot, spotTarget)
  spot.target = spotTarget

  const under = new THREE.PointLight('#22d3ee', 8, 7, 1.5)
  under.position.y = 0.2
  root.add(under)
  const gc = document.createElement('canvas')
  gc.width = gc.height = 128
  const g = gc.getContext('2d')
  const grad = g.createRadialGradient(64, 64, 0, 64, 64, 64)
  grad.addColorStop(0, 'rgba(34,211,238,0.9)')
  grad.addColorStop(1, 'rgba(34,211,238,0)')
  g.fillStyle = grad
  g.fillRect(0, 0, 128, 128)
  const glowDisc = new THREE.Mesh(
    new THREE.PlaneGeometry(4.2, 5.2),
    new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(gc), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }),
  )
  glowDisc.rotation.x = -Math.PI / 2
  glowDisc.position.y = 0.07
  root.add(glowDisc)

  return { root, body, wheels, tip, glowDisc, flames }
}

/* ================================================================ vegetation */

const windUniforms = { uTime: { value: 0 } }

/** Adds wind sway to a material; `amp` scales with local height above `base`. */
function addWind(mat, amp = 0.15, base = 1, freq = 1.4) {
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = windUniforms.uTime
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nuniform float uTime;')
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        #ifdef USE_INSTANCING
          vec2 ip = vec2(instanceMatrix[3].x, instanceMatrix[3].z);
        #else
          vec2 ip = vec2(0.0);
        #endif
        float h = max(0.0, position.y - ${base.toFixed(2)});
        float w = sin(uTime * ${freq.toFixed(2)} + ip.x * 0.15 + ip.y * 0.11) + 0.4 * sin(uTime * ${(freq * 2.3).toFixed(2)} + ip.y * 0.3);
        transformed.x += w * h * ${amp.toFixed(3)};
        transformed.z += w * h * ${(amp * 0.6).toFixed(3)};`,
      )
  }
  return mat
}

function blobGeometry(seed, detail = 1) {
  const r = rng(seed)
  const parts = []
  const blobs = [
    [0, 3.4, 0, 1.6],
    [0.9, 2.9, 0.3, 1.1],
    [-0.7, 3.0, -0.5, 1.15],
    [0.1, 4.4, 0.1, 1.05],
  ]
  for (const [x, y, z, s] of blobs) {
    const g = new THREE.IcosahedronGeometry(s, detail)
    const p = g.attributes.position
    for (let i = 0; i < p.count; i++) {
      const v = new THREE.Vector3().fromBufferAttribute(p, i)
      const k = 1 + (Math.sin(v.x * 3.1 + seed) * Math.cos(v.y * 2.7) * Math.sin(v.z * 3.3)) * 0.18 + (r() - 0.5) * 0.05
      v.multiplyScalar(k)
      p.setXYZ(i, v.x, v.y, v.z)
    }
    g.translate(x, y, z)
    parts.push(g.index ? g.toNonIndexed() : g)
  }
  const merged = mergeGeometries(parts.map((g) => (g.deleteAttribute('uv'), g)))
  merged.computeVertexNormals()
  return merged
}

function pineGeometry() {
  const parts = []
  ;[
    [2.0, 1.7, 2.2],
    [3.3, 1.35, 1.9],
    [4.5, 0.95, 1.6],
  ].forEach(([y, r, h], i) => {
    const c = new THREE.ConeGeometry(r, h, 7)
    c.rotateY(i * 0.4)
    c.translate(0, y, 0)
    parts.push(c.index ? c.toNonIndexed() : c)
  })
  return mergeGeometries(parts.map((g) => (g.deleteAttribute('uv'), g)))
}

export function buildVegetation(ctx) {
  const { scene } = ctx
  const rand = rng(42)
  const m = new THREE.Matrix4()
  const q = new THREE.Quaternion()
  const e = new THREE.Euler()
  const v = new THREE.Vector3()
  const sc = new THREE.Vector3()

  // ---------------- trees
  const spots = []
  for (let i = 0; i < 52; i++) {
    const s = freeSpot(ctx, rand, { minR: 14, clearance: 3 })
    if (!s) continue
    const scale = 0.7 + rand() * 0.75
    spots.push({ ...s, s: scale, pine: rand() < 0.35 })
    ctx.colliders.push({ x: s.x, z: s.z, r: 0.55 * scale })
  }
  const round = spots.filter((s) => !s.pine)
  const pines = spots.filter((s) => s.pine)
  const trunkGeo = new THREE.CylinderGeometry(0.16, 0.3, 2.6, 6)
  trunkGeo.translate(0, 1.3, 0)
  const trunkMat = new THREE.MeshStandardMaterial({ color: '#2b2f3a', roughness: 0.9, flatShading: true })
  const trunks = new THREE.InstancedMesh(trunkGeo, trunkMat, spots.length)
  const canopyMat = addWind(new THREE.MeshStandardMaterial({ roughness: 0.75, flatShading: true }), 0.06, 2)
  const canopy = new THREE.InstancedMesh(blobGeometry(3), canopyMat, round.length)
  const pineMat = addWind(new THREE.MeshStandardMaterial({ roughness: 0.8, flatShading: true }), 0.05, 1.5)
  const pine = new THREE.InstancedMesh(pineGeometry(), pineMat, pines.length)
  const palette = ['#134e4a', '#115e59', '#164e63', '#1e3a5f', '#1f3b4d', '#14532d'].map((c) => new THREE.Color(c))
  let ri = 0
  let pi = 0
  spots.forEach((p, i) => {
    e.set((rand() - 0.5) * 0.08, rand() * Math.PI * 2, (rand() - 0.5) * 0.08)
    q.setFromEuler(e)
    sc.setScalar(p.s)
    m.compose(v.set(p.x, 0, p.z), q, sc)
    trunks.setMatrixAt(i, m)
    const c = palette[Math.floor(rand() * palette.length)].clone().offsetHSL(0, 0, (rand() - 0.5) * 0.06)
    if (p.pine) {
      pine.setMatrixAt(pi, m)
      pine.setColorAt(pi++, c)
    } else {
      canopy.setMatrixAt(ri, m)
      canopy.setColorAt(ri++, c)
    }
  })
  const heights = { round: canopy.geometry, pine: pine.geometry }
  for (const g of Object.values(heights)) g.computeBoundingBox()
  spots.forEach((p, i) => {
    const b = (p.pine ? heights.pine : heights.round).boundingBox
    const w = Math.max(b.max.x, -b.min.x, b.max.z, -b.min.z) * p.s
    const box = new THREE.Box3(new THREE.Vector3(p.x - w, 0, p.z - w), new THREE.Vector3(p.x + w, b.max.y * p.s, p.z + w))
    ctx.percepts.push({ key: `tree-${i}`, name: p.pine ? 'Pine tree' : 'Tree', type: 'obstacle', box })
  })
  for (const im of [trunks, canopy, pine]) {
    im.castShadow = true
    im.receiveShadow = true
    scene.add(im)
  }

  // ---------------- rocks
  const rockSpots = []
  for (let i = 0; i < 34; i++) {
    const s = freeSpot(ctx, rand, { minR: 10, clearance: 1.5 })
    if (s) rockSpots.push({ ...s, s: 0.4 + rand() * 0.9 })
  }
  const rocks = new THREE.InstancedMesh(new THREE.DodecahedronGeometry(1, 0), new THREE.MeshStandardMaterial({ color: '#3b3566', flatShading: true, roughness: 0.95 }), rockSpots.length)
  rockSpots.forEach((p, i) => {
    q.setFromEuler(e.set(rand() * 3, rand() * 3, rand() * 3))
    m.compose(v.set(p.x, p.s * 0.3, p.z), q, sc.set(p.s, p.s * 0.65, p.s))
    rocks.setMatrixAt(i, m)
    ctx.percepts.push({
      key: `rock-${i}`, name: 'Rock', type: 'obstacle',
      box: new THREE.Box3(new THREE.Vector3(p.x - p.s, 0, p.z - p.s), new THREE.Vector3(p.x + p.s, p.s * 0.95, p.z + p.s)),
    })
    ctx.colliders.push({ x: p.x, z: p.z, r: p.s * 0.8 })
  })
  rocks.castShadow = rocks.receiveShadow = true
  scene.add(rocks)

  // ---------------- grass tufts
  const blade = new THREE.BufferGeometry()
  const bp = []
  const bc = []
  const base = new THREE.Color('#0b2a3a')
  const tipC = new THREE.Color('#1f9e8f')
  for (let k = 0; k < 6; k++) {
    const a = (k / 6) * Math.PI * 2 + rand()
    const r0 = rand() * 0.25
    const cx = Math.cos(a) * r0
    const cz = Math.sin(a) * r0
    const w = 0.06
    const h = 0.45 + rand() * 0.5
    const lean = (rand() - 0.5) * 0.3
    const px = Math.cos(a + Math.PI / 2) * w
    const pz = Math.sin(a + Math.PI / 2) * w
    bp.push(cx - px, 0, cz - pz, cx + px, 0, cz + pz, cx + lean, h, cz + lean)
    bc.push(base.r, base.g, base.b, base.r, base.g, base.b, tipC.r, tipC.g, tipC.b)
  }
  blade.setAttribute('position', new THREE.Float32BufferAttribute(bp, 3))
  blade.setAttribute('color', new THREE.Float32BufferAttribute(bc, 3))
  blade.computeVertexNormals()
  const grassMat = addWind(new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: 0.9, emissive: '#0d9488', emissiveIntensity: 0.05 }), 0.35, 0, 2.2)
  const N = ctx.lowPower ? 700 : 1500
  const grass = new THREE.InstancedMesh(blade, grassMat, N)
  let gi = 0
  for (let tries = 0; tries < N * 3 && gi < N; tries++) {
    const a = rand() * Math.PI * 2
    const r = 8 + Math.sqrt(rand()) * (ISLAND_R - 10)
    const x = Math.cos(a) * r
    const z = Math.sin(a) * r
    if (ctx.zones.some((zn) => Math.hypot(x - zn.pad.x, z - zn.pad.z) < 6.5 || Math.hypot(x - zn.landmark.x, z - zn.landmark.z) < 9)) continue
    if (isOnPath(ctx, x, z, 1.6)) continue
    if (ctx.reserved?.some((s) => Math.hypot(x - s.x, z - s.z) < s.r)) continue
    q.setFromEuler(e.set(0, rand() * 6, 0))
    m.compose(v.set(x, 0, z), q, sc.setScalar(0.7 + rand() * 0.9))
    grass.setMatrixAt(gi++, m)
  }
  grass.count = gi
  grass.receiveShadow = true
  scene.add(grass)
  ctx.grass = { mesh: grass, full: gi }

  ctx.updaters.push((t) => {
    windUniforms.uTime.value = t
  })
}

function isOnPath(ctx, x, z, margin) {
  for (const zn of ctx.zones) {
    const t = x * zn.dir.x + z * zn.dir.z
    if (t > 3 && t < 34) {
      if (Math.hypot(x - zn.dir.x * t, z - zn.dir.z * t) < margin) return true
    }
  }
  return Math.hypot(x, z) < 8.5
}
