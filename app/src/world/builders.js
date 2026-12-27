import * as THREE from 'three'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'
import { ZONES, EXPERIENCE, PROJECTS, HACKATHONS, SKILLS, PROFILE } from './data.js'
import { rng } from '../shared/rng.js'

export const ISLAND_R = 64
export const ZONE_R = 34
const LANDMARK_OFFSET = 11
const FONT = '"Bricolage Grotesque", Inter, system-ui, sans-serif'
const MONO = '"JetBrains Mono", ui-monospace, monospace'

/* ------------------------------------------------------------------ utils */

/** A colour pushed above 1.0 so the bloom pass picks it up. */
export const glow = (hex, k = 3) => new THREE.Color(hex).multiplyScalar(k)

const glowMat = (hex, k = 3, extra = {}) =>
  new THREE.MeshBasicMaterial({ color: glow(hex, k), ...extra })

function wrapLines(ctx, text, maxW) {
  const words = text.split(' ')
  const lines = []
  let line = ''
  for (const w of words) {
    const test = line ? `${line} ${w}` : w
    if (ctx.measureText(test).width > maxW && line) {
      lines.push(line)
      line = w
    } else line = test
  }
  if (line) lines.push(line)
  return lines
}

/** Renders a title (+ optional subtitle) into a transparent canvas texture. */
export function canvasLabel({ title, sub, color = '#e2e8f0', subColor = '#94a3b8', size = 64, weight = 800, plate = false }) {
  const S = 2
  const c = document.createElement('canvas')
  const ctx = c.getContext('2d')
  const titleFont = `${weight} ${size * S}px ${FONT}`
  const subFont = `600 ${size * 0.42 * S}px ${MONO}`
  ctx.font = titleFont
  const tw = ctx.measureText(title).width
  ctx.font = subFont
  const sw = sub ? ctx.measureText(sub).width : 0
  const pad = size * 0.45 * S
  c.width = Math.ceil(Math.max(tw, sw) + pad * 2)
  c.height = Math.ceil(size * 1.25 * S + (sub ? size * 0.7 * S : 0) + pad * 1.2)

  if (plate) {
    ctx.fillStyle = 'rgba(8, 10, 28, 0.72)'
    ctx.strokeStyle = color
    ctx.lineWidth = 3 * S
    const r = 18 * S
    ctx.beginPath()
    ctx.roundRect(4, 4, c.width - 8, c.height - 8, r)
    ctx.fill()
    ctx.globalAlpha = 0.6
    ctx.stroke()
    ctx.globalAlpha = 1
  }

  ctx.textAlign = 'center'
  ctx.textBaseline = 'top'
  ctx.font = titleFont
  ctx.shadowColor = color
  ctx.shadowBlur = 18 * S
  ctx.fillStyle = color
  ctx.fillText(title, c.width / 2, pad * 0.6)
  if (sub) {
    ctx.shadowBlur = 0
    ctx.font = subFont
    ctx.fillStyle = subColor
    ctx.fillText(sub, c.width / 2, pad * 0.6 + size * 1.22 * S)
  }
  const tex = new THREE.CanvasTexture(c)
  tex.colorSpace = THREE.SRGBColorSpace
  tex.anisotropy = 4
  return { tex, aspect: c.width / c.height }
}

export function makeSprite(opts, height = 2) {
  const { tex, aspect } = canvasLabel(opts)
  const mat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false })
  mat.color.setScalar(0.8)
  const s = new THREE.Sprite(mat)
  s.scale.set(height * aspect, height, 1)
  return s
}

/* ------------------------------------------------------------------ sky */

function buildSky(ctx) {
  const { scene } = ctx
  const skyMat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    uniforms: {
      top: { value: new THREE.Color('#02030b') },
      mid: { value: new THREE.Color('#0a1238') },
      horizon: { value: new THREE.Color('#3a1a6b') },
      bottom: { value: new THREE.Color('#04050d') },
    },
    vertexShader: /* glsl */ `
      varying vec3 vP;
      void main() {
        vP = normalize(position);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }`,
    fragmentShader: /* glsl */ `
      uniform vec3 top, mid, horizon, bottom;
      varying vec3 vP;
      void main() {
        float h = vP.y;
        vec3 c = mix(horizon, bottom, smoothstep(0.0, -0.25, h));
        if (h > 0.0) c = mix(horizon, mid, smoothstep(0.0, 0.22, h));
        if (h > 0.22) c = mix(mid, top, smoothstep(0.22, 0.85, h));
        gl_FragColor = vec4(c, 1.0);
      }`,
  })
  const sky = new THREE.Mesh(new THREE.SphereGeometry(900, 32, 16), skyMat)
  sky.renderOrder = -10
  scene.add(sky)

  // stars
  const rand = rng(7)
  const N = 2200
  const pos = new Float32Array(N * 3)
  const col = new Float32Array(N * 3)
  const tint = [new THREE.Color('#ffffff'), new THREE.Color('#bae6fd'), new THREE.Color('#fbcfe8'), new THREE.Color('#fde68a')]
  for (let i = 0; i < N; i++) {
    const u = rand() * Math.PI * 2
    const v = Math.acos(rand() * 0.95)
    const r = 800
    pos.set([Math.sin(v) * Math.cos(u) * r, Math.cos(v) * r, Math.sin(v) * Math.sin(u) * r], i * 3)
    const t = tint[Math.floor(rand() * tint.length)]
    const b = 0.4 + rand() * 0.9
    col.set([t.r * b, t.g * b, t.b * b], i * 3)
  }
  const sg = new THREE.BufferGeometry()
  sg.setAttribute('position', new THREE.BufferAttribute(pos, 3))
  sg.setAttribute('color', new THREE.BufferAttribute(col, 3))
  const stars = new THREE.Points(
    sg,
    new THREE.PointsMaterial({ size: 1.8, sizeAttenuation: false, vertexColors: true, fog: false, transparent: true, depthWrite: false }),
  )
  sky.add(stars)

  // moon
  const moon = new THREE.Mesh(new THREE.SphereGeometry(26, 32, 16), new THREE.MeshBasicMaterial({ color: glow('#fef3c7', 2.4), fog: false }))
  moon.position.set(-560, 300, -160)
  sky.add(moon)

  // aurora ribbon
  const auroraMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    fog: false,
    uniforms: { uTime: { value: 0 } },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: /* glsl */ `
      varying vec2 vUv;
      uniform float uTime;
      void main() {
        float x = vUv.x * 18.0;
        float wave = sin(x + uTime * 0.35) * 0.5 + sin(x * 2.3 - uTime * 0.5) * 0.25 + sin(x * 0.7 + uTime * 0.2) * 0.25;
        float band = smoothstep(0.0, 0.35, vUv.y) * smoothstep(1.0, 0.45 + wave * 0.12, vUv.y);
        float streak = 0.55 + 0.45 * sin(vUv.x * 220.0 + wave * 6.0);
        vec3 green = vec3(0.10, 1.0, 0.65);
        vec3 violet = vec3(0.65, 0.25, 1.0);
        vec3 c = mix(green, violet, smoothstep(0.25, 0.9, vUv.y));
        float edge = smoothstep(0.0, 0.08, vUv.x) * smoothstep(1.0, 0.92, vUv.x);
        gl_FragColor = vec4(c * band * streak * edge * 0.55, 1.0);
      }`,
  })
  const aurora = new THREE.Mesh(new THREE.CylinderGeometry(620, 620, 240, 96, 1, true, -Math.PI * 0.85, Math.PI * 0.7), auroraMat)
  aurora.position.y = 210
  sky.add(aurora)

  ctx.updaters.push((t) => {
    auroraMat.uniforms.uTime.value = t
  })
  return sky
}

/* ------------------------------------------------------------------ ocean */

function buildOcean(ctx) {
  const geo = new THREE.PlaneGeometry(1400, 1400, 150, 150)
  const mat = new THREE.MeshStandardMaterial({ color: '#0b1236', roughness: 0.35, metalness: 0.3, flatShading: true })
  const uniforms = { uTime: { value: 0 } }
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = uniforms.uTime
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nuniform float uTime;')
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
         transformed.z += sin(position.x * 0.035 + uTime * 0.9) * 2.2
                        + cos(position.y * 0.05 + uTime * 0.7) * 1.6
                        + sin((position.x + position.y) * 0.08 + uTime * 1.3) * 0.7;`,
      )
  }
  const ocean = new THREE.Mesh(geo, mat)
  ocean.rotation.x = -Math.PI / 2
  ocean.position.y = -48
  ctx.scene.add(ocean)
  ctx.updaters.push((t) => {
    uniforms.uTime.value = t
  })
}

/* ------------------------------------------------------------------ island */

function gridTextures() {
  const make = (bg, line, alpha) => {
    const c = document.createElement('canvas')
    c.width = c.height = 256
    const g = c.getContext('2d')
    g.fillStyle = bg
    g.fillRect(0, 0, 256, 256)
    g.strokeStyle = line
    g.globalAlpha = alpha
    g.lineWidth = 3
    g.strokeRect(0, 0, 256, 256)
    g.globalAlpha = alpha * 0.45
    g.lineWidth = 1.5
    g.beginPath()
    g.moveTo(128, 0)
    g.lineTo(128, 256)
    g.moveTo(0, 128)
    g.lineTo(256, 128)
    g.stroke()
    const t = new THREE.CanvasTexture(c)
    t.wrapS = t.wrapT = THREE.RepeatWrapping
    t.repeat.set(ISLAND_R / 4, ISLAND_R / 4)
    t.anisotropy = 8
    return t
  }
  const map = make('#14334a', '#3fb5d8', 0.35)
  map.colorSpace = THREE.SRGBColorSpace
  const emissive = make('#000000', '#22d3ee', 1)
  return { map, emissive }
}

function buildIsland(ctx) {
  const { scene } = ctx
  const { map, emissive } = gridTextures()
  const ground = new THREE.Mesh(
    new THREE.CircleGeometry(ISLAND_R, 160),
    new THREE.MeshStandardMaterial({
      map,
      emissiveMap: emissive,
      emissive: new THREE.Color('#22d3ee'),
      emissiveIntensity: 0.18,
      roughness: 0.85,
      metalness: 0.05,
    }),
  )
  ground.rotation.x = -Math.PI / 2
  ground.receiveShadow = true
  scene.add(ground)

  // rocky underside
  const H = 52
  const cone = new THREE.ConeGeometry(ISLAND_R, H, 44, 9, true)
  const p = cone.attributes.position
  const hash = (x, y, z) => {
    const s = Math.sin(Math.round(x * 10) * 12.9898 + Math.round(y * 10) * 78.233 + Math.round(z * 10) * 37.719) * 43758.5453
    return s - Math.floor(s)
  }
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i)
    const y = p.getY(i)
    const z = p.getZ(i)
    if (y > -H / 2 + 0.01 && y < H / 2 - 0.01) {
      const k = 1 + (hash(x, y, z) - 0.5) * 0.22
      p.setXYZ(i, x * k, y + (hash(z, x, y) - 0.5) * 3, z * k)
    }
  }
  cone.computeVertexNormals()
  const cliff = new THREE.Mesh(
    cone,
    new THREE.MeshStandardMaterial({ color: '#2a2350', roughness: 0.95, flatShading: true, side: THREE.DoubleSide }),
  )
  cliff.rotation.x = Math.PI
  cliff.position.y = -H / 2 - 0.01
  scene.add(cliff)

  // neon rim
  const rim = new THREE.Mesh(new THREE.RingGeometry(ISLAND_R - 0.7, ISLAND_R + 0.05, 160), glowMat('#22d3ee', 2.6, { side: THREE.DoubleSide }))
  rim.rotation.x = -Math.PI / 2
  rim.position.y = 0.03
  scene.add(rim)
  const rim2 = new THREE.Mesh(new THREE.TorusGeometry(ISLAND_R + 0.2, 0.18, 6, 160), glowMat('#a78bfa', 2.2))
  rim2.rotation.x = Math.PI / 2
  rim2.position.y = -2.5
  scene.add(rim2)

  // hanging crystals under the island
  const rand = rng(99)
  const crystalGeo = new THREE.OctahedronGeometry(1, 0)
  const cols = ['#22d3ee', '#a78bfa', '#f472b6']
  for (let i = 0; i < 26; i++) {
    const a = rand() * Math.PI * 2
    const r = ISLAND_R * (0.35 + rand() * 0.55)
    const depth = (1 - r / ISLAND_R) * H * 0.95
    const m = new THREE.Mesh(crystalGeo, glowMat(cols[i % 3], 1.6 + rand()))
    m.scale.set(0.8 + rand(), 2.5 + rand() * 4, 0.8 + rand())
    m.position.set(Math.cos(a) * r, -depth - 2, Math.sin(a) * r)
    scene.add(m)
  }

  // floating debris orbiting the island
  const debris = new THREE.Group()
  const rockMat = new THREE.MeshStandardMaterial({ color: '#2f2a5c', roughness: 1, flatShading: true })
  for (let i = 0; i < 34; i++) {
    const g = new THREE.Mesh(new THREE.DodecahedronGeometry(1 + rand() * 3.5, 0), rockMat)
    const a = rand() * Math.PI * 2
    const r = ISLAND_R + 16 + rand() * 70
    g.position.set(Math.cos(a) * r, -18 + rand() * 40, Math.sin(a) * r)
    g.rotation.set(rand() * 3, rand() * 3, rand() * 3)
    g.userData.spin = (rand() - 0.5) * 0.4
    g.userData.phase = rand() * 6
    debris.add(g)
    if (rand() > 0.6) {
      const tip = new THREE.Mesh(crystalGeo, glowMat(cols[i % 3], 2))
      tip.scale.set(0.4, 1.2, 0.4)
      tip.position.y = 1.5
      g.add(tip)
    }
  }
  scene.add(debris)
  ctx.updaters.push((t, dt) => {
    debris.rotation.y += dt * 0.012
    for (const g of debris.children) {
      g.rotation.y += g.userData.spin * dt
      g.position.y += Math.sin(t * 0.6 + g.userData.phase) * dt * 0.6
    }
  })
}

/* ------------------------------------------------------------------ plaza */

function buildPlaza(ctx) {
  const { scene } = ctx
  const base = new THREE.Mesh(
    new THREE.CylinderGeometry(7, 7.6, 0.35, 6),
    new THREE.MeshStandardMaterial({ color: '#1e1b4b', roughness: 0.4, metalness: 0.6 }),
  )
  base.position.y = 0.17
  base.receiveShadow = true
  scene.add(base)
  const ring = new THREE.Mesh(new THREE.TorusGeometry(7.1, 0.09, 6, 6), glowMat('#22d3ee', 3))
  ring.rotation.x = Math.PI / 2
  ring.rotation.z = Math.PI / 6
  ring.position.y = 0.36
  scene.add(ring)

  const title = makeSprite({ title: PROFILE.name.toUpperCase(), sub: 'COMPUTER VISION · ML · REAL-TIME SYSTEMS', color: '#a5b4fc', subColor: '#67e8f9', size: 80 }, 3.6)
  title.position.set(0, 10, -4)
  scene.add(title)
  ctx.updaters.push((t) => {
    title.position.y = 10 + Math.sin(t * 1.2) * 0.25
  })
}

/* ------------------------------------------------------------------ zones */

function beamMaterial(color) {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.FrontSide,
    blending: THREE.AdditiveBlending,
    uniforms: { uColor: { value: new THREE.Color(color) }, uTime: { value: 0 } },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: /* glsl */ `
      varying vec2 vUv;
      uniform vec3 uColor;
      uniform float uTime;
      void main() {
        float a = pow(1.0 - vUv.y, 1.6) * 0.85;
        a *= 0.7 + 0.3 * sin(uTime * 3.0 - vUv.y * 40.0);
        gl_FragColor = vec4(uColor * a, a);
      }`,
  })
}

function addCollider(ctx, group, local, r) {
  const v = group.localToWorld(local.clone())
  ctx.colliders.push({ x: v.x, z: v.z, r })
}

/** Bounds of a landmark's solid parts in its own frame: no labels, beams, glows or particles. */
function solidBounds(group) {
  const out = new THREE.Box3()
  const part = new THREE.Box3()
  group.updateMatrixWorld(true)
  const toLocal = group.matrixWorld.clone().invert()
  const m = new THREE.Matrix4()
  group.traverse((o) => {
    if (!o.isMesh || o.isInstancedMesh || o.material.transparent) return
    if (!o.geometry.boundingBox) o.geometry.computeBoundingBox()
    out.union(part.copy(o.geometry.boundingBox).applyMatrix4(m.multiplyMatrices(toLocal, o.matrixWorld)))
  })
  return out
}

function clickable(mesh, zone, focus) {
  mesh.userData.zone = zone
  mesh.userData.focus = focus
  return mesh
}

function buildZone(ctx, Z) {
  const { scene } = ctx
  const a = THREE.MathUtils.degToRad(Z.angle)
  const dir = new THREE.Vector3(Math.sin(a), 0, -Math.cos(a))
  const pad = dir.clone().multiplyScalar(ZONE_R)
  const lmPos = dir.clone().multiplyScalar(ZONE_R + LANDMARK_OFFSET)
  const facing = Math.atan2(-dir.x, -dir.z)

  // --- pad
  const padGroup = new THREE.Group()
  padGroup.position.copy(pad)
  scene.add(padGroup)
  const disc = new THREE.Mesh(
    new THREE.CircleGeometry(5.6, 64),
    new THREE.MeshStandardMaterial({ color: '#0b1020', emissive: Z.color, emissiveIntensity: 0.1, roughness: 0.6 }),
  )
  disc.rotation.x = -Math.PI / 2
  disc.position.y = 0.04
  disc.receiveShadow = true
  padGroup.add(disc)
  const ring = new THREE.Mesh(new THREE.RingGeometry(5.3, 5.8, 64), glowMat(Z.color, 2, { side: THREE.DoubleSide }))
  ring.rotation.x = -Math.PI / 2
  ring.position.y = 0.06
  padGroup.add(ring)
  const pulseMat = new THREE.MeshBasicMaterial({ color: glow(Z.color, 1.3), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide })
  const pulse = new THREE.Mesh(new THREE.RingGeometry(0.92, 1, 64), pulseMat)
  pulse.rotation.x = -Math.PI / 2
  pulse.position.y = 0.08
  padGroup.add(pulse)
  const beamMat = beamMaterial(Z.color)
  const beam = new THREE.Mesh(new THREE.CylinderGeometry(1.4, 1.4, 90, 24, 1, true), beamMat)
  beam.position.y = 45
  padGroup.add(beam)
  const icon = makeSprite({ title: Z.icon, color: Z.color, size: 90 }, 2.2)
  icon.position.y = 2.2
  padGroup.add(icon)

  if (!ctx.lowPower) {
    const light = new THREE.PointLight(Z.color, 22, 30, 1.6)
    light.position.set(0, 6, 0)
    padGroup.add(light)
  }

  ctx.updaters.push((t) => {
    const k = (t * 0.6) % 1
    pulse.scale.setScalar(1 + k * 5)
    pulseMat.opacity = 1 - k
    beamMat.uniforms.uTime.value = t
    icon.position.y = 2.2 + Math.sin(t * 2 + Z.angle) * 0.3
  })

  // --- landmark
  const lm = new THREE.Group()
  lm.position.copy(lmPos)
  lm.rotation.y = facing
  scene.add(lm)
  lm.updateMatrixWorld()

  const label = makeSprite({ title: Z.title, sub: Z.label.toUpperCase(), color: Z.color, size: 72, plate: true }, 3.2)
  label.position.set(0, 15.5, 0)
  lm.add(label)
  ctx.updaters.push((t) => {
    label.position.y = 15.5 + Math.sin(t * 1.4 + Z.angle) * 0.3
  })

  const builders = { about, experience, projects, hackathons, skills, contact }
  builders[Z.id](ctx, lm, Z)

  ctx.zones.push({ ...Z, pad, dir, landmark: lmPos, facing, bounds: solidBounds(lm), frame: { matrixWorld: lm.matrixWorld.clone() } })
}

/* ---- About: Origin Core */
function about(ctx, g, Z) {
  const stone = new THREE.MeshStandardMaterial({ color: '#1e1b4b', roughness: 0.5, metalness: 0.5 })
  ;[
    [4.2, 0.5],
    [3.2, 1.0],
    [2.2, 1.5],
  ].forEach(([r, y]) => {
    const s = new THREE.Mesh(new THREE.CylinderGeometry(r, r + 0.2, 0.5, 8), stone)
    s.position.y = y - 0.25
    s.castShadow = s.receiveShadow = true
    g.add(s)
  })
  addCollider(ctx, g, new THREE.Vector3(0, 0, 0), 4.3)

  const core = new THREE.Group()
  core.position.y = 5.2
  g.add(core)
  const ico = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.IcosahedronGeometry(2.4, 0)), new THREE.LineBasicMaterial({ color: glow(Z.color, 2.6) }))
  core.add(ico)
  const inner = new THREE.Mesh(new THREE.IcosahedronGeometry(1, 1), glowMat('#a5f3fc', 1.8))
  core.add(clickable(inner, 'about'))
  const ringA = new THREE.Mesh(new THREE.TorusGeometry(3.3, 0.05, 6, 80), glowMat(Z.color, 2))
  const ringB = new THREE.Mesh(new THREE.TorusGeometry(3.8, 0.04, 6, 80), glowMat('#a78bfa', 2))
  core.add(ringA, ringB)
  const hit = new THREE.Mesh(new THREE.SphereGeometry(2.6, 12, 8), new THREE.MeshBasicMaterial({ visible: false }))
  core.add(clickable(hit, 'about'))

  // photo hologram
  const c = document.createElement('canvas')
  c.width = c.height = 512
  const tex = new THREE.CanvasTexture(c)
  tex.colorSpace = THREE.SRGBColorSpace
  new THREE.ImageLoader(ctx.manager).load(PROFILE.photo, (img) => {
    const g2 = c.getContext('2d')
    g2.save()
    g2.beginPath()
    g2.arc(256, 256, 236, 0, Math.PI * 2)
    g2.clip()
    const s = Math.max(472 / img.width, 472 / img.height)
    g2.drawImage(img, 256 - (img.width * s) / 2, 256 - (img.height * s) / 2, img.width * s, img.height * s)
    g2.restore()
    g2.lineWidth = 14
    g2.strokeStyle = Z.color
    g2.shadowColor = Z.color
    g2.shadowBlur = 30
    g2.beginPath()
    g2.arc(256, 256, 240, 0, Math.PI * 2)
    g2.stroke()
    tex.needsUpdate = true
  })
  const photo = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true }))
  photo.scale.set(3.4, 3.4, 1)
  photo.position.y = 10.6
  g.add(photo)

  ctx.updaters.push((t) => {
    ico.rotation.set(t * 0.3, t * 0.45, 0)
    inner.rotation.y = -t
    inner.scale.setScalar(1 + Math.sin(t * 3) * 0.08)
    ringA.rotation.set(t * 0.8, t * 0.2, 0)
    ringB.rotation.set(-t * 0.4, 0, t * 0.6)
    core.position.y = 5.2 + Math.sin(t * 1.3) * 0.25
    photo.position.y = 10.6 + Math.sin(t * 1.3 + 1) * 0.2
  })
}

/* ---- Experience: Career Monoliths */
function monolithFace(x, color) {
  const c = document.createElement('canvas')
  c.width = 512
  c.height = 640
  const g = c.getContext('2d')
  g.fillStyle = '#070b1a'
  g.fillRect(0, 0, 512, 640)
  g.strokeStyle = color
  g.globalAlpha = 0.5
  g.lineWidth = 6
  g.strokeRect(14, 14, 484, 612)
  g.globalAlpha = 1
  g.fillStyle = color
  g.shadowColor = color
  g.shadowBlur = 24
  g.font = `800 120px ${FONT}`
  g.fillText(x.year, 40, 160)
  g.shadowBlur = 0
  g.fillStyle = '#f1f5f9'
  g.font = `800 52px ${FONT}`
  let y = 250
  for (const line of wrapLines(g, x.company, 430)) {
    g.fillText(line, 40, y)
    y += 58
  }
  g.fillStyle = '#94a3b8'
  g.font = `600 32px ${MONO}`
  y += 10
  for (const line of wrapLines(g, x.role, 430)) {
    g.fillText(line, 40, y)
    y += 40
  }
  g.fillStyle = color
  g.font = `600 26px ${MONO}`
  g.fillText(x.period, 40, 590)
  const tex = new THREE.CanvasTexture(c)
  tex.colorSpace = THREE.SRGBColorSpace
  tex.anisotropy = 8
  return tex
}

function arcSlots(n, spread = 55, R = 9, centerZ = 4) {
  return Array.from({ length: n }, (_, i) => {
    const phi = THREE.MathUtils.degToRad(-spread + (2 * spread * i) / Math.max(1, n - 1))
    const x = Math.sin(phi) * R
    const z = centerZ - Math.cos(phi) * R
    return { x, z, rot: Math.atan2(-x, centerZ - z) }
  })
}

function experience(ctx, g, Z) {
  const dark = new THREE.MeshStandardMaterial({ color: '#0d1530', roughness: 0.35, metalness: 0.7 })
  const slots = arcSlots(EXPERIENCE.length, 58, 10, 4)
  EXPERIENCE.forEach((x, i) => {
    const s = slots[i]
    const h = 3.6 + i * 1.15
    const color = x.current ? '#4ade80' : Z.color
    const m = new THREE.Group()
    m.position.set(s.x, 0, s.z)
    m.rotation.y = s.rot
    g.add(m)
    const body = new THREE.Mesh(new RoundedBoxGeometry(2.6, h, 0.9, 2, 0.1), dark)
    body.position.y = h / 2
    body.castShadow = body.receiveShadow = true
    m.add(clickable(body, 'experience', i))
    ;[-1.32, 1.32].forEach((ex) => {
      const strip = new THREE.Mesh(new THREE.BoxGeometry(0.07, h, 0.07), glowMat(color, 2.6))
      strip.position.set(ex, h / 2, 0.45)
      m.add(strip)
    })
    const face = new THREE.Mesh(new THREE.PlaneGeometry(2.3, 2.875), new THREE.MeshBasicMaterial({ map: monolithFace(x, color) }))
    face.position.set(0, h - 1.75, 0.46)
    m.add(clickable(face, 'experience', i))
    if (x.current) {
      const gem = new THREE.Mesh(new THREE.OctahedronGeometry(0.6, 0), glowMat('#4ade80', 3))
      gem.position.y = h + 1.2
      m.add(gem)
      ctx.updaters.push((t) => {
        gem.rotation.y = t * 1.5
        gem.position.y = h + 1.2 + Math.sin(t * 2) * 0.2
      })
    }
    addCollider(ctx, g, new THREE.Vector3(s.x, 0, s.z), 1.6)
  })
}

/* ---- Projects: Gallery of floating screens */
function projects(ctx, g, Z) {
  const loader = new THREE.TextureLoader(ctx.manager)
  const poleMat = new THREE.MeshStandardMaterial({ color: '#1e1b4b', metalness: 0.8, roughness: 0.3 })
  const slots = arcSlots(PROJECTS.length, 84, 11, 4) // about 4 units apart: the screens are 4.2 wide and alternate in height
  // fill from the centre outwards, so the first (featured) project gets the middle screen
  const fromCentre = slots.map((_, k) => k).sort((a, b) => Math.abs(a - (slots.length - 1) / 2) - Math.abs(b - (slots.length - 1) / 2))
  PROJECTS.forEach((p, i) => {
    const si = fromCentre[i]
    const s = slots[si]
    const holder = new THREE.Group()
    holder.position.set(s.x, 0, s.z)
    holder.rotation.y = s.rot
    g.add(holder)
    const baseY = 3.6 + (si % 2) * 1.4
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.14, baseY, 8), poleMat)
    pole.position.y = baseY / 2
    holder.add(pole)
    const screen = new THREE.Group()
    screen.position.y = baseY + 1.2
    holder.add(screen)

    const back = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), glowMat(Z.color, 2.2, { side: THREE.DoubleSide }))
    back.position.z = -0.02
    const img = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ color: '#111827' }))
    const fit = (w, h) => {
      img.scale.set(w, h, 1)
      back.scale.set(w + 0.24, h + 0.24, 1)
    }
    fit(4, 2.5)
    loader.load(p.image, (tex) => {
      tex.colorSpace = THREE.SRGBColorSpace
      tex.anisotropy = 8
      img.material.map = tex
      img.material.color.set('#ffffff')
      img.material.needsUpdate = true
      const ar = tex.image.width / tex.image.height
      const maxW = 4.2
      const maxH = 2.7
      fit(Math.min(maxW, maxH * ar), Math.min(maxH, maxW / ar))
    })
    screen.add(clickable(img, 'projects', i), clickable(back, 'projects', i))
    ctx.percepts.push({ key: `project-${p.name}`, name: p.name, type: 'project', object: back, box: new THREE.Box3(new THREE.Vector3(-0.5, -0.5, -0.05), new THREE.Vector3(0.5, 0.5, 0.05)) })

    const name = makeSprite({ title: p.name, sub: p.tag.toUpperCase(), color: '#ede9fe', subColor: '#a78bfa', size: 52 }, 1.1)
    name.position.y = -2.1
    screen.add(name)
    ctx.updaters.push((t) => {
      screen.position.y = baseY + 1.2 + Math.sin(t * 1.1 + i) * 0.18
    })
    addCollider(ctx, g, new THREE.Vector3(s.x, 0, s.z), 0.8)
  })
}

/* ---- Hackathons: Trophy Hall */
function trophy() {
  const gold = new THREE.MeshStandardMaterial({ color: '#fbbf24', metalness: 1, roughness: 0.22, emissive: '#b45309', emissiveIntensity: 0.35 })
  const pts = [
    [0, 0],
    [0.6, 0],
    [0.6, 0.14],
    [0.22, 0.22],
    [0.14, 0.62],
    [0.22, 0.78],
    [0.55, 0.92],
    [0.72, 1.4],
    [0.74, 1.62],
    [0.66, 1.62],
    [0.6, 1.42],
    [0.46, 1.0],
    [0, 0.96],
  ].map(([x, y]) => new THREE.Vector2(x, y))
  const t = new THREE.Group()
  const cup = new THREE.Mesh(new THREE.LatheGeometry(pts, 32), gold)
  cup.castShadow = true
  t.add(cup)
  ;[-1, 1].forEach((sx) => {
    const h = new THREE.Mesh(new THREE.TorusGeometry(0.28, 0.06, 8, 20, Math.PI), gold)
    h.position.set(sx * 0.72, 1.22, 0)
    h.rotation.z = sx > 0 ? -Math.PI / 2 : Math.PI / 2
    t.add(h)
  })
  const star = new THREE.Mesh(new THREE.OctahedronGeometry(0.18, 0), glowMat('#fde68a', 3))
  star.position.y = 2
  t.add(star)
  t.scale.setScalar(1.35)
  return t
}

function medal() {
  const silver = new THREE.MeshStandardMaterial({ color: '#cbd5e1', metalness: 1, roughness: 0.25 })
  const m = new THREE.Group()
  const disc = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.62, 0.12, 32), silver)
  disc.rotation.x = Math.PI / 2
  disc.position.y = 1
  m.add(disc)
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.45, 0.04, 6, 32), glowMat('#e2e8f0', 1.6))
  ring.position.set(0, 1, 0.07)
  m.add(ring)
  ;[-1, 1].forEach((sx) => {
    const r = new THREE.Mesh(new THREE.BoxGeometry(0.22, 1, 0.03), new THREE.MeshStandardMaterial({ color: '#6366f1' }))
    r.position.set(sx * 0.2, 1.8, 0)
    r.rotation.z = sx * 0.25
    m.add(r)
  })
  return m
}

function hackathons(ctx, g) {
  const short = [
    ['Albie', '1st Overall · Gator Hack V'],
    ['Backfill', 'Solana Track Winner'],
    ['GeoEMERGE', 'NASA Data Winner'],
    ['CypressWatch', 'SwampHacks XII'],
    ['Bend With Us', 'ShellHacks 2026'],
    ['JuggleIQ', 'Hacklytics 2026'],
  ]
  // HACKATHONS index per podium, left to right: winners in the middle, Albie tallest.
  const order = [5, 3, 1, 0, 2, 4]
  const heights = [1.2, 1.8, 2.6, 3.2, 2.6, 1.8]
  const slots = arcSlots(order.length, 56, 11, 4)
  const podMat = new THREE.MeshStandardMaterial({ color: '#1f1a3d', roughness: 0.35, metalness: 0.6 })
  order.forEach((hi, k) => {
    const h = HACKATHONS[hi]
    const s = slots[k]
    const ph = heights[k]
    const pod = new THREE.Group()
    pod.position.set(s.x, 0, s.z)
    g.add(pod)
    const col = new THREE.Mesh(new THREE.CylinderGeometry(1.5, 1.75, ph, 8), podMat)
    col.position.y = ph / 2
    col.castShadow = col.receiveShadow = true
    pod.add(clickable(col, 'hackathons', hi))
    const band = new THREE.Mesh(new THREE.TorusGeometry(1.55, 0.06, 6, 8), glowMat(h.tier === 'gold' ? '#fbbf24' : '#94a3b8', 2.8))
    band.rotation.x = Math.PI / 2
    band.position.y = ph
    pod.add(band)
    const prize = h.tier === 'gold' ? trophy() : medal()
    prize.position.y = ph
    pod.add(prize)
    prize.traverse((o) => o.isMesh && clickable(o, 'hackathons', hi))
    const lbl = makeSprite({ title: short[hi][0], sub: short[hi][1].toUpperCase(), color: h.tier === 'gold' ? '#fde68a' : '#e2e8f0', subColor: '#cbd5e1', size: 52 }, 1.15)
    lbl.position.y = ph + 3.6
    pod.add(lbl)
    ctx.updaters.push((t) => {
      prize.rotation.y = t * 0.8 + k
    })
    addCollider(ctx, g, new THREE.Vector3(s.x, 0, s.z), 1.9)
  })

  // rising golden sparkles
  const N = 60
  const rand = rng(31)
  const pos = new Float32Array(N * 3)
  const seeds = []
  for (let i = 0; i < N; i++) {
    seeds.push([(rand() - 0.5) * 22, rand() * 12, -6 + rand() * 8, 0.6 + rand() * 1.2])
  }
  const geo = new THREE.BufferGeometry()
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3))
  const pts = new THREE.Points(geo, new THREE.PointsMaterial({ color: glow('#fbbf24', 2.5), size: 0.16, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }))
  pts.frustumCulled = false
  g.add(pts)
  ctx.updaters.push((t) => {
    for (let i = 0; i < N; i++) {
      const [x, y0, z, sp] = seeds[i]
      pos[i * 3] = x + Math.sin(t + i) * 0.3
      pos[i * 3 + 1] = (y0 + t * sp) % 12
      pos[i * 3 + 2] = z
    }
    geo.attributes.position.needsUpdate = true
  })
}

/* ---- Skills: Crystal Grove */
function skills(ctx, g) {
  const slots = arcSlots(SKILLS.length, 55, 10, 4)
  const rand = rng(5)
  const crystal = new THREE.OctahedronGeometry(1, 0)
  SKILLS.forEach((cat, ci) => {
    const s = slots[ci]
    const cl = new THREE.Group()
    cl.position.set(s.x, 0, s.z)
    g.add(cl)
    const mat = new THREE.MeshStandardMaterial({ color: cat.color, emissive: cat.color, emissiveIntensity: 0.75, roughness: 0.15, metalness: 0.1, flatShading: true })
    const main = new THREE.Mesh(crystal, mat)
    main.scale.set(1.1, 3.1, 1.1)
    main.position.y = 3.3
    main.castShadow = true
    cl.add(clickable(main, 'skills'))
    for (let k = 0; k < 6; k++) {
      const m = new THREE.Mesh(crystal, mat)
      const a = (k / 6) * Math.PI * 2 + rand()
      const sc = 0.3 + rand() * 0.45
      m.scale.set(sc, sc * (2 + rand() * 2), sc)
      m.position.set(Math.cos(a) * 1.5, sc * 1.4, Math.sin(a) * 1.5)
      m.rotation.set((rand() - 0.5) * 0.8, rand() * 3, (rand() - 0.5) * 0.8)
      cl.add(m)
    }
    const lbl = makeSprite({ title: cat.title, color: cat.color, size: 56 }, 0.95)
    lbl.position.y = 8 + (ci % 2) * 1.3
    cl.add(lbl)
    ctx.updaters.push((t) => {
      main.rotation.y = t * 0.5 + ci
      main.position.y = 3.3 + Math.sin(t * 1.5 + ci) * 0.2
    })
    addCollider(ctx, g, new THREE.Vector3(s.x, 0, s.z), 2.2)
  })
}

/* ---- Contact: Signal Tower */
function contact(ctx, g, Z) {
  const H = 15
  const base = new THREE.Mesh(new THREE.CylinderGeometry(3, 3.4, 0.6, 8), new THREE.MeshStandardMaterial({ color: '#13213a', metalness: 0.6, roughness: 0.4 }))
  base.position.y = 0.3
  base.receiveShadow = true
  g.add(base)
  const truss = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 2.4, H, 4, 8, true), glowMat(Z.color, 1.6, { wireframe: true }))
  truss.position.y = H / 2 + 0.6
  g.add(clickable(truss, 'contact'))
  const core = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.3, H, 8), new THREE.MeshStandardMaterial({ color: '#334155', metalness: 0.9, roughness: 0.3 }))
  core.position.y = H / 2 + 0.6
  core.castShadow = true
  g.add(core)
  const dish = new THREE.Mesh(
    new THREE.SphereGeometry(1.8, 28, 12, 0, Math.PI * 2, 0, 0.95),
    new THREE.MeshStandardMaterial({ color: '#e2e8f0', metalness: 0.7, roughness: 0.25, side: THREE.DoubleSide }),
  )
  dish.position.set(0, H - 1.5, 0.6)
  dish.rotation.x = Math.PI * 0.62
  g.add(dish)
  const tip = new THREE.Mesh(new THREE.SphereGeometry(0.3, 16, 8), glowMat('#ef4444', 4))
  tip.position.y = H + 1
  g.add(tip)
  const hit = new THREE.Mesh(new THREE.CylinderGeometry(2.5, 3, H, 8), new THREE.MeshBasicMaterial({ visible: false }))
  hit.position.y = H / 2
  g.add(clickable(hit, 'contact'))

  const waves = [0, 1, 2].map(() => {
    const m = new THREE.Mesh(
      new THREE.TorusGeometry(1, 0.04, 6, 64),
      new THREE.MeshBasicMaterial({ color: glow(Z.color, 2.5), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }),
    )
    m.rotation.x = Math.PI / 2
    m.position.y = H + 1
    g.add(m)
    return m
  })
  const hello = makeSprite({ title: 'SAY HELLO ✉', sub: 'OPEN TO ML / CV / SYSTEMS ROLES', color: '#bbf7d0', subColor: '#86efac', size: 60 }, 1.7)
  hello.position.set(0, 5, 3.4)
  g.add(hello)

  ctx.updaters.push((t) => {
    tip.material.color.copy(glow('#ef4444', Math.sin(t * 5) > 0 ? 4 : 0.4))
    dish.rotation.z = Math.sin(t * 0.5) * 0.6
    waves.forEach((w, i) => {
      const k = (t * 0.35 + i / 3) % 1
      w.scale.setScalar(1 + k * 16)
      w.material.opacity = 1 - k
    })
    hello.position.y = 5 + Math.sin(t * 1.6) * 0.2
  })
  addCollider(ctx, g, new THREE.Vector3(0, 0, 0), 3.3)
}

/* ------------------------------------------------------------------ decor */

function onPath(ctx, x, z, margin) {
  for (const zn of ctx.zones) {
    const t = x * zn.dir.x + z * zn.dir.z
    if (t > 5 && t < ZONE_R + LANDMARK_OFFSET) {
      const px = x - zn.dir.x * t
      const pz = z - zn.dir.z * t
      if (Math.hypot(px, pz) < margin) return true
    }
  }
  return false
}

export function freeSpot(ctx, rand, { minR = 12, maxR = ISLAND_R - 5, clearance = 2 } = {}) {
  for (let tries = 0; tries < 200; tries++) {
    const a = rand() * Math.PI * 2
    const r = minR + rand() * (maxR - minR)
    const x = Math.cos(a) * r
    const z = Math.sin(a) * r
    if (onPath(ctx, x, z, 3.5)) continue
    if (ctx.zones.some((zn) => Math.hypot(x - zn.pad.x, z - zn.pad.z) < 8.5 || Math.hypot(x - zn.landmark.x, z - zn.landmark.z) < 15)) continue
    if (ctx.colliders.some((c) => Math.hypot(x - c.x, z - c.z) < c.r + clearance)) continue
    if (ctx.reserved?.some((s) => Math.hypot(x - s.x, z - s.z) < s.r + clearance)) continue
    return { x, z }
  }
  return null
}

function buildPaths(ctx) {
  const geo = new THREE.PlaneGeometry(0.5, 1.4)
  const mat = new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.9 })
  const count = ctx.zones.length * 12
  const inst = new THREE.InstancedMesh(geo, mat, count)
  const m = new THREE.Matrix4()
  const q = new THREE.Quaternion()
  const e = new THREE.Euler()
  let n = 0
  const lampMat = new THREE.MeshStandardMaterial({ color: '#1e293b', metalness: 0.8, roughness: 0.3 })
  const lampGeo = new THREE.CylinderGeometry(0.08, 0.12, 2.4, 6)
  const bulbGeo = new THREE.SphereGeometry(0.22, 12, 8)
  for (const zn of ctx.zones) {
    const c = new THREE.Color(zn.color).multiplyScalar(1.4)
    for (let i = 0; i < 12; i++) {
      const t = 9 + i * 1.9
      e.set(-Math.PI / 2, 0, zn.facing)
      q.setFromEuler(e)
      m.compose(new THREE.Vector3(zn.dir.x * t, 0.05, zn.dir.z * t), q, new THREE.Vector3(1, 1, 1))
      inst.setMatrixAt(n, m)
      inst.setColorAt(n, c)
      n++
    }
    for (const side of [-1, 1]) {
      const t = 19
      const perp = new THREE.Vector3(-zn.dir.z, 0, zn.dir.x).multiplyScalar(side * 2.6)
      const lp = zn.dir.clone().multiplyScalar(t).add(perp)
      const post = new THREE.Mesh(lampGeo, lampMat)
      post.position.set(lp.x, 1.2, lp.z)
      post.castShadow = true
      ctx.scene.add(post)
      const bulb = new THREE.Mesh(bulbGeo, glowMat(zn.color, 1.8))
      bulb.position.set(lp.x, 2.5, lp.z)
      ctx.scene.add(bulb)
      ctx.colliders.push({ x: lp.x, z: lp.z, r: 0.3 })
    }
  }
  ctx.scene.add(inst)
}

function buildFireflies(ctx) {
  const N = ctx.lowPower ? 80 : 140
  const rand = rng(3)
  const base = []
  const pos = new Float32Array(N * 3)
  for (let i = 0; i < N; i++) {
    const a = rand() * Math.PI * 2
    const r = Math.sqrt(rand()) * ISLAND_R
    base.push([Math.cos(a) * r, 0.6 + rand() * 9, Math.sin(a) * r, rand() * 6])
  }
  const geo = new THREE.BufferGeometry()
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3))
  const pts = new THREE.Points(geo, new THREE.PointsMaterial({ color: glow('#a5f3fc', 1.2), size: 0.14, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }))
  pts.frustumCulled = false
  ctx.scene.add(pts)
  ctx.updaters.push((t) => {
    for (let i = 0; i < N; i++) {
      const [x, y, z, ph] = base[i]
      pos[i * 3] = x + Math.sin(t * 0.4 + ph) * 1.5
      pos[i * 3 + 1] = y + Math.sin(t * 0.9 + ph * 2) * 0.6
      pos[i * 3 + 2] = z + Math.cos(t * 0.35 + ph) * 1.5
    }
    geo.attributes.position.needsUpdate = true
  })
}

export function buildShards(ctx, count = 12) {
  const rand = rng(2024)
  const geo = new THREE.OctahedronGeometry(0.45, 0)
  const shards = []
  for (let i = 0; i < count; i++) {
    const s = freeSpot(ctx, rand, { minR: 9, maxR: ISLAND_R - 6, clearance: 2.5 })
    if (!s) continue
    const mesh = new THREE.Mesh(geo, glowMat(i % 2 ? '#67e8f9' : '#f0abfc', 3))
    mesh.position.set(s.x, 1.3, s.z)
    const halo = new THREE.Mesh(
      new THREE.RingGeometry(0.7, 0.8, 32),
      new THREE.MeshBasicMaterial({ color: glow('#67e8f9', 1.5), transparent: true, opacity: 0.6, side: THREE.DoubleSide, depthWrite: false }),
    )
    halo.rotation.x = -Math.PI / 2
    halo.position.set(s.x, 0.06, s.z)
    ctx.scene.add(mesh, halo)
    shards.push({ mesh, halo, x: s.x, z: s.z, taken: false, phase: rand() * 6 })
  }
  return shards
}

/* ------------------------------------------------------------------ main */

/** `next()` is awaited between stages so building never freezes the page. */
export async function buildWorld(ctx, next = async () => {}) {
  ctx.zones = []
  ctx.colliders = []
  ctx.reserved = reservedAreas()
  ctx.clickables = []
  ctx.percepts = [] // things Vision Mode can detect; see vision/index.js
  ctx.updaters = []
  ctx.sky = buildSky(ctx)
  buildOcean(ctx)
  await next()
  buildIsland(ctx)
  buildPlaza(ctx)
  await next()
  for (const Z of ZONES) {
    buildZone(ctx, Z)
    await next()
  }
  buildPaths(ctx)
  buildFireflies(ctx)
  ctx.scene.traverse((o) => {
    if (o.userData.zone) ctx.clickables.push(o)
  })
  return ctx
}

/* ------------------------------------------------------------------ prop sites */

export const polar = (deg, r) => {
  const a = THREE.MathUtils.degToRad(deg)
  return { x: Math.sin(a) * r, z: -Math.cos(a) * r, deg }
}

/** Open areas between zones kept free of trees for ramps, crate walls and balls. */
export const PROP_SITES = {
  ramps: [polar(30, 20), polar(150, 20), polar(270, 20)],
  crates: [polar(90, 23), polar(330, 22)],
  balls: [polar(210, 21)],
}

export function reservedAreas() {
  const out = []
  for (const s of PROP_SITES.ramps) {
    out.push({ ...s, r: 7 })
    const land = polar(s.deg, 33)
    out.push({ ...land, r: 7 })
  }
  for (const s of PROP_SITES.crates) out.push({ ...s, r: 6.5 })
  for (const s of PROP_SITES.balls) out.push({ ...s, r: 6.5 })
  return out
}
