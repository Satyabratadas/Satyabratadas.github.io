// The Valley of Chronicles: terrain, sky, six temples (one per portfolio section),
// ruins, vegetation, water, relics and a tiny collision model the hero walks on.
import * as THREE from 'three'
import { Sky } from 'three/examples/jsm/objects/Sky.js'
import { mergeGeometries, mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { ZONES, EXPERIENCE, PROJECTS, HACKATHONS, SKILLS } from '../world/data.js'
import { masonry, stone, groundDetail, bark, leafCard, worldUV } from './textures.js'
import { flame } from './fire.js'
import { batchStatic, chunkInstances, findAnimated } from '../shared/batch.js'
import { timeSlicer } from '../shared/loading.js'
import { SUN_DIR, cloudMap, weather } from './nature/weather.js'
import { dressAll } from './nature/surface.js'
import { buildAqueduct } from './nature/falls.js'
import { Pond } from './nature/water.js'

export const WORLD_R = 96
export const SITE_R = 56
export const PLAZA_R = 15
export const WATER_Y = -0.55
export const LAKE = { x: -36, z: 62, r: 13 }
const WATER_RADIUS = LAKE.r + 6

export function overPond(x, z) {
  return Math.hypot(x - LAKE.x, z - LAKE.z) < WATER_RADIUS
}

/* ================================================================ helpers */

function rng(seed) {
  let s = seed >>> 0
  return () => {
    s = (s + 0x6d2b79f5) >>> 0
    let t = s
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}
const smooth = (a, b, x) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)))
  return t * t * (3 - 2 * t)
}
const lerp = (a, b, t) => a + (b - a) * t

function hash(x, z) {
  const s = Math.sin(x * 127.1 + z * 311.7) * 43758.5453
  return s - Math.floor(s)
}
function vnoise(x, z) {
  const ix = Math.floor(x)
  const iz = Math.floor(z)
  const fx = x - ix
  const fz = z - iz
  const ux = fx * fx * (3 - 2 * fx)
  const uz = fz * fz * (3 - 2 * fz)
  const a = hash(ix, iz)
  const b = hash(ix + 1, iz)
  const c = hash(ix, iz + 1)
  const d = hash(ix + 1, iz + 1)
  return lerp(lerp(a, b, ux), lerp(c, d, ux), uz)
}
function fbm(x, z) {
  let v = 0
  let amp = 0.5
  for (let i = 0; i < 4; i++) {
    v += vnoise(x, z) * amp
    x *= 2.03
    z *= 2.03
    amp *= 0.5
  }
  return v
}

/* ================================================================ layout */

// Temples sit on a ring around the central plaza; each faces the plaza.
export const SITES = ZONES.map((z) => {
  const a = THREE.MathUtils.degToRad(z.angle)
  const dir = { x: Math.sin(a), z: -Math.cos(a) }
  return {
    ...z,
    dir,
    x: dir.x * SITE_R,
    z: dir.z * SITE_R,
    rot: Math.atan2(-dir.x, -dir.z), // local +Z points back toward the plaza
  }
})
const SITE_FLAT = { about: 15, experience: 17, projects: 17, hackathons: 18, skills: 15, contact: 12 }

function distToSeg(px, pz, ax, az, bx, bz) {
  const dx = bx - ax
  const dz = bz - az
  const t = Math.max(0, Math.min(1, ((px - ax) * dx + (pz - az) * dz) / (dx * dx + dz * dz)))
  return Math.hypot(px - (ax + dx * t), pz - (az + dz * t))
}

/** 0 = wild terrain, 1 = flattened site or road. */
export function flatness(x, z) {
  let f = 1 - smooth(PLAZA_R + 1, PLAZA_R + 9, Math.hypot(x, z))
  for (const s of SITES) {
    f = Math.max(f, 1 - smooth(SITE_FLAT[s.id], SITE_FLAT[s.id] + 9, Math.hypot(x - s.x, z - s.z)))
    f = Math.max(f, 1 - smooth(2.6, 7, distToSeg(x, z, 0, 0, s.x, s.z)))
  }
  return f
}
export function roadness(x, z) {
  let f = 0
  for (const s of SITES) f = Math.max(f, 1 - smooth(1.7, 2.6, distToSeg(x, z, s.dir.x * PLAZA_R, s.dir.z * PLAZA_R, s.x - s.dir.x * 10, s.z - s.dir.z * 10)))
  return f
}

export function heightAt(x, z) {
  const r = Math.hypot(x, z)
  let h = (fbm(x * 0.022 + 3, z * 0.022 - 7) - 0.45) * 7
  const m = smooth(84, 128, r)
  h += m * m * (34 + fbm(x * 0.035 + 11, z * 0.035 + 5) * 34)
  // lake basin with a small island in the middle
  const dl = Math.hypot(x - LAKE.x, z - LAKE.z)
  if (dl < WATER_RADIUS + 5) {
    const basin = 1 - smooth(LAKE.r - 5, LAKE.r + 7, dl)
    h = lerp(h, -2.3, basin)
    h += (1 - smooth(0, 3.6, dl)) * 2.2
    // Close the basin with a dry bank, even where the surrounding valley dips.
    const bank = smooth(WATER_RADIUS - 4, WATER_RADIUS - 1, dl) * (1 - smooth(WATER_RADIUS, WATER_RADIUS + 5, dl))
    h = lerp(h, Math.max(h, WATER_Y + 0.28), bank)
  }
  return lerp(h, 0, flatness(x, z))
}

/* ================================================================ textures */

function noiseCanvas(size, base, spread, seed = 1) {
  const c = document.createElement('canvas')
  c.width = c.height = size
  const g = c.getContext('2d')
  g.fillStyle = base
  g.fillRect(0, 0, size, size)
  const r = rng(seed)
  const img = g.getImageData(0, 0, size, size)
  for (let i = 0; i < img.data.length; i += 4) {
    const n = (r() - 0.5) * spread
    img.data[i] += n
    img.data[i + 1] += n
    img.data[i + 2] += n
  }
  g.putImageData(img, 0, 0)
  // a few cracks / stains
  g.globalAlpha = 0.18
  for (let i = 0; i < 26; i++) {
    g.strokeStyle = r() > 0.5 ? '#3b2f22' : '#fff4dd'
    g.lineWidth = 0.6 + r() * 1.4
    g.beginPath()
    let x = r() * size
    let y = r() * size
    g.moveTo(x, y)
    for (let k = 0; k < 5; k++) {
      x += (r() - 0.5) * 40
      y += (r() - 0.5) * 40
      g.lineTo(x, y)
    }
    g.stroke()
  }
  g.globalAlpha = 1
  return c
}

function tex(canvas, repeat = 1) {
  const t = new THREE.CanvasTexture(canvas)
  t.colorSpace = THREE.SRGBColorSpace
  t.wrapS = t.wrapT = THREE.RepeatWrapping
  t.repeat.set(repeat, repeat)
  t.anisotropy = 8
  return t
}

/** A stone tablet with carved lettering. lines: [{ text, size, color? }] */
export function carved(lines, { w = 512, h = 256, bg = '#bfa781', border = true, ink = '#3b2a18' } = {}) {
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  const g = c.getContext('2d')
  g.drawImage(noiseCanvas(256, bg, 26, w + h), 0, 0, w, h)
  if (border) {
    g.strokeStyle = 'rgba(59, 42, 24, 0.55)'
    g.lineWidth = Math.max(3, w * 0.012)
    const p = w * 0.04
    g.strokeRect(p, p, w - p * 2, h - p * 2)
    g.lineWidth = 1.5
    g.strokeRect(p * 1.6, p * 1.6, w - p * 3.2, h - p * 3.2)
  }
  const total = lines.reduce((a, l) => a + l.size * 1.25, 0)
  let y = h / 2 - total / 2
  g.textAlign = 'center'
  g.textBaseline = 'middle'
  for (const l of lines) {
    y += l.size * 0.625
    let size = l.size
    const family = l.serif === false ? 'Inter, sans-serif' : 'Cinzel, Georgia, serif'
    g.font = `${l.weight ?? 700} ${size}px ${family}`
    while (g.measureText(l.text).width > w * 0.86 && size > 10) {
      size -= 2
      g.font = `${l.weight ?? 700} ${size}px ${family}`
    }
    // carved look: light lower edge, dark fill
    g.fillStyle = 'rgba(255, 244, 220, 0.55)'
    g.fillText(l.text, w / 2 + 1.5, y + 2)
    g.fillStyle = l.color ?? ink
    g.fillText(l.text, w / 2, y)
    y += l.size * 0.625
  }
  const t = tex(c)
  t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping
  return t
}

/* ================================================================ materials */

async function makeMaterials(pause) {
  const tm = (t, extra = {}) => new THREE.MeshStandardMaterial({ map: t.map, normalMap: t.normalMap, roughness: t.roughness ?? 0.9, ...extra })
  const blocks = masonry({ seed: 1, tone: '#d4bc96' })
  await pause()
  const blocksDark = masonry({ seed: 2, tone: '#ad9775', rows: 3 })
  await pause()
  const blocksRed = masonry({ seed: 3, tone: '#b98d66', rows: 4 })
  await pause()
  const smoothT = stone({ seed: 4, tone: '#dcc9a5' })
  await pause()
  const marbleT = stone({ seed: 5, tone: '#ddd0bb', veins: true })
  await pause()
  const rockT = stone({ seed: 6, tone: '#9c8d7a', strength: 7 })
  await pause()
  const barkT = bark(41)
  const foliageT = stone({ seed: 8, tone: '#56703a', strength: 10 })
  await pause()
  const foliageDarkT = stone({ seed: 9, tone: '#34502c', strength: 10 })
  await pause()
  const blossomT = stone({ seed: 10, tone: '#efb6cb', strength: 10 })
  const leafT = leafCard({ seed: 51 })
  // how each plant moves in the wind: see dress() in nature/surface.js
  const sways = (material, ...sway) => {
    material.userData.sway = sway
    return material
  }
  const masonryOf = (t) => tm(t, { userData: { stone: true } })
  return {
    stone: masonryOf(blocks),
    stoneDark: masonryOf(blocksDark),
    stoneRed: masonryOf(blocksRed),
    smooth: masonryOf(smoothT),
    marble: masonryOf(marbleT),
    gold: new THREE.MeshStandardMaterial({ color: '#e0a944', metalness: 1, roughness: 0.3 }),
    bronze: new THREE.MeshStandardMaterial({ color: '#8a5d34', metalness: 0.9, roughness: 0.5, normalMap: rockT.normalMap, normalScale: new THREE.Vector2(0.3, 0.3) }),
    silver: new THREE.MeshStandardMaterial({ color: '#d4d9df', metalness: 1, roughness: 0.25 }),
    wood: tm(barkT, { color: '#9a7a60' }),
    bark: tm(barkT),
    leaf: tm(foliageT),
    leafDark: sways(tm(foliageDarkT), 0.045, 0.007, 1, 0),
    blossom: tm(blossomT),
    leafCard: sways(new THREE.MeshStandardMaterial({ map: leafT, alphaTest: 0.45, side: THREE.DoubleSide, roughness: 0.8 }), 0.2, 0.05, 0, 0),
    rock: tm(rockT),
    ember: new THREE.MeshBasicMaterial({ color: new THREE.Color('#ff6a1a').multiplyScalar(1.2) }),
    dark: new THREE.MeshBasicMaterial({ color: '#120c08' }),
  }
}

// emissive colours are scaled so they read as light sources at the scene's exposure
const GLOW = 2.6
export const glowColor = (hex, k) => new THREE.Color(hex).multiplyScalar(k * GLOW)

/* ================================================================ sky */

function buildSky(ctx) {
  const sky = new Sky()
  sky.scale.setScalar(1000)
  const u = sky.material.uniforms
  u.turbidity.value = 6.5
  u.rayleigh.value = 2.2
  u.mieCoefficient.value = 0.006
  u.mieDirectionalG.value = 0.86
  u.sunPosition.value.copy(SUN_DIR)
  u.cloudCoverage.value = 0.32
  u.cloudDensity.value = 0.45
  u.cloudElevation.value = 0.55
  // The model's brightness near the sun is far beyond what a screen can show: it lights the valley
  // well, but bloom turns it into a white-out. `uSeen` = 1 rolls it off into gold for the visitor,
  // 0 gives the true values for the reflections and ambient light.
  u.uSeen = { value: 1 }
  u.uMood = weather.uMood
  sky.material.fragmentShader = sky.material.fragmentShader
    .replace('void main() {', 'uniform float uSeen, uMood;\nvoid main() {')
    .replace('gl_FragColor = vec4( texColor, 1.0 );', `
      float peak = max( texColor.r, max( texColor.g, texColor.b ) );
      float nearSun = max( cosTheta, 0.0 );
      vec3 seen = texColor / ( 1.0 + peak / 3.1 ) * mix( vec3( 1.0 ), vec3( 1.28, 0.95, 0.60 ), pow( nearSun, 5.0 ) );
      seen += vec3( 1.5, 0.72, 0.24 ) * pow( nearSun, 80.0 ) + vec3( 17.0, 9.5, 4.2 ) * smoothstep( 0.9994, 0.9998, cosTheta );
      if ( uMood > 0.0 ) {
        // the dusk at the end of the quest: rose at the horizon, violet above, and the first stars
        float up = max( direction.y, 0.0 );
        vec3 dusk = mix( vec3( 1.7, 0.62, 1.15 ), vec3( 0.20, 0.15, 0.68 ), smoothstep( 0.0, 0.40, up ) );
        dusk += vec3( 2.2, 0.75, 0.55 ) * pow( nearSun, 9.0 ) * exp( - up * 5.0 );
        dusk *= 0.45 + 0.40 * dot( seen, vec3( 0.30, 0.55, 0.15 ) );
        vec3 cell = direction * 130.0;
        float star = fract( sin( dot( floor( cell ), vec3( 127.1, 311.7, 74.7 ) ) ) * 43758.5453 );
        dusk += step( 0.99, star ) * smoothstep( 0.30, 0.0, length( fract( cell ) - 0.5 ) ) * smoothstep( 0.12, 0.45, up ) * 4.0;
        seen = mix( seen, dusk, uMood );
      }
      gl_FragColor = vec4( mix( texColor, seen, uSeen ), 1.0 );`)
  sky.renderOrder = -1
  ctx.scene.add(sky)
  ctx.updaters.push((t) => (u.time.value = t))
  return sky
}



/* ================================================================ terrain */

function buildTerrain(ctx) {
  const SIZE = 300
  const SEG = ctx.lowPower ? 170 : 240
  const geo = new THREE.PlaneGeometry(SIZE, SIZE, SEG, SEG)
  geo.rotateX(-Math.PI / 2)
  const pos = geo.attributes.position
  const colors = new Float32Array(pos.count * 3)
  const grass = new THREE.Color('#7f9a45')
  const dry = new THREE.Color('#b9a45e')
  const sand = new THREE.Color('#d9c08a')
  const road = new THREE.Color('#c9ae80')
  const rock = new THREE.Color('#8e7c68')
  const snow = new THREE.Color('#efe4d4')
  const bed = new THREE.Color('#8a7a56')
  const c = new THREE.Color()
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i)
    const z = pos.getZ(i)
    const h = heightAt(x, z)
    pos.setY(i, h)
    const n = fbm(x * 0.08, z * 0.08)
    c.copy(grass).lerp(dry, smooth(0.35, 0.75, n))
    const sl = Math.abs(heightAt(x + 1, z) - h) + Math.abs(heightAt(x, z + 1) - h)
    c.lerp(rock, smooth(0.6, 1.4, sl))
    c.lerp(sand, (1 - smooth(PLAZA_R + 2, PLAZA_R + 8, Math.hypot(x, z))) * 0.9)
    for (const s of SITES) c.lerp(sand, (1 - smooth(SITE_FLAT[s.id] - 2, SITE_FLAT[s.id] + 5, Math.hypot(x - s.x, z - s.z))) * 0.75)
    c.lerp(road, roadness(x, z) * 0.9)
    if (h > 34) c.lerp(snow, smooth(34, 52, h) * 0.9)
    const dl = Math.hypot(x - LAKE.x, z - LAKE.z)
    if (dl < LAKE.r + 8) {
      if (h < -0.2) c.lerp(bed, smooth(-0.2, -1.4, h))
      else if (h < 0.5) c.lerp(sand, 0.8)
    }
    colors.set([Math.min(1, c.r * 1.22), Math.min(1, c.g * 1.22), Math.min(1, c.b * 1.22)], i * 3)
  }
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3))
  geo.computeVertexNormals()
  ctx.terrainHeight = (x, z) => {
    const u = (x / SIZE + 0.5) * SEG
    const v = (z / SIZE + 0.5) * SEG
    if (u < 0 || u > SEG || v < 0 || v > SEG) return heightAt(x, z)
    const col = Math.min(SEG - 1, Math.floor(u))
    const row = Math.min(SEG - 1, Math.floor(v))
    const a = row * (SEG + 1) + col
    const dx = u - col
    const dz = v - row
    // PlaneGeometry divides each grid square along the same diagonal.
    const b = pos.getY(a + SEG + 1)
    const d = pos.getY(a + 1)
    if (dx + dz <= 1) return pos.getY(a) * (1 - dx - dz) + d * dx + b * dz
    return pos.getY(a + SEG + 2) * (dx + dz - 1) + b * (1 - dx) + d * (1 - dz)
  }
  const det = groundDetail()
  det.map.repeat.set(72, 72)
  det.normalMap.repeat.set(72, 72)
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, map: det.map, roughness: 0.96 })
  // triplanar detail so steep mountain faces don't smear the texture
  mat.onBeforeCompile = (sh) => {
    sh.vertexShader = 'varying vec3 vWPos;\nvarying vec3 vWNrm;\n' + sh.vertexShader.replace(
      '#include <worldpos_vertex>',
      `#include <worldpos_vertex>
       vWPos = (modelMatrix * vec4(transformed, 1.0)).xyz;
       vWNrm = normalize(mat3(modelMatrix) * objectNormal);`,
    )
    sh.fragmentShader = 'varying vec3 vWPos;\nvarying vec3 vWNrm;\n' + sh.fragmentShader.replace(
      '#include <map_fragment>',
      `vec3 bw = pow(abs(vWNrm), vec3(4.0));
       bw /= (bw.x + bw.y + bw.z);
       vec3 tp = vWPos * 0.24;
       vec4 tri = texture2D(map, tp.zy) * bw.x + texture2D(map, tp.xz) * bw.y + texture2D(map, tp.xy) * bw.z;
       vec4 far = texture2D(map, tp.xz * 0.11);
       diffuseColor *= mix(tri, far, 0.35);`,
    )
  }
  const mesh = new THREE.Mesh(geo, mat)
  mesh.receiveShadow = true
  ctx.scene.add(mesh)
  ctx.terrain = mesh
}

function buildWater(ctx) {
  ctx.falls = buildAqueduct({
    kitAt(x, z, rot) {
      const group = makeGroup(ctx, x, z, rot)
      return { group, k: kit(ctx, group, x, z, rot) }
    },
    mat: ctx.mat,
    lake: LAKE,
    waterY: WATER_Y,
    ground: ctx.terrainHeight,
    bearing: THREE.MathUtils.degToRad(126),
  })
  ctx.pond = new Pond({
    x: LAKE.x,
    z: LAKE.z,
    radius: WATER_RADIUS,
    y: WATER_Y,
    depthAt: (x, z) => (overPond(x, z) ? WATER_Y - ctx.terrainHeight(x, z) : -1),
    falls: ctx.falls.splash,
  })
  ctx.scene.add(ctx.pond.mesh)
}

/* ================================================================ collision */

// Solids include cylinders, oriented boxes, and boxes with a sloped cross-section.
export const STEP = 0.62
export const HERO_H = 1.8
export const HERO_RADIUS = 0.42
const RAIL_CLEARANCE = 0.06

// Clip the rail's [local Z, world Y] cross-section and project onto the other axis.
function sectionSpan(section, low, high, axis) {
  const other = 1 - axis
  const cuts = low === high ? [low] : [low, high]
  let min = Infinity
  let max = -Infinity
  for (let i = 0; i < section.length; i++) {
    const a = section[i]
    const b = section[(i + 1) % section.length]
    if (a[axis] >= low && a[axis] <= high) {
      min = Math.min(min, a[other])
      max = Math.max(max, a[other])
    }
    for (const cut of cuts) {
      if (cut <= Math.min(a[axis], b[axis]) || cut >= Math.max(a[axis], b[axis])) continue
      const t = (cut - a[axis]) / (b[axis] - a[axis])
      const point = lerp(a[other], b[other], t)
      min = Math.min(min, point)
      max = Math.max(max, point)
    }
  }
  return min <= max ? [min, max] : null
}

function railHeights(s, x, z, radius = 0) {
  const dx = x - s.x
  const dz = z - s.z
  const lx = dx * s.cs - dz * s.sn
  const lz = dx * s.sn + dz * s.cs
  const side = Math.max(0, Math.abs(lx) - s.hx)
  if (side > radius) return null
  const reach = Math.sqrt(radius * radius - side * side)
  return sectionSpan(s.section, lz - reach, lz + reach, 0)
}

export function makeCollider(solids, terrainHeight = heightAt) {
  // coarse spatial hash so each query only checks nearby solids
  const CELL = 8
  const grid = new Map()
  const key = (i, j) => i * 4096 + j
  function add(s) {
    const ext = (s.c ? s.r : Math.hypot(s.hx, s.hz)) + 0.8
    for (let i = Math.floor((s.x - ext) / CELL); i <= Math.floor((s.x + ext) / CELL); i++)
      for (let j = Math.floor((s.z - ext) / CELL); j <= Math.floor((s.z + ext) / CELL); j++) {
        const k = key(i, j)
        if (!grid.has(k)) grid.set(k, [])
        grid.get(k).push(s)
      }
  }
  solids.forEach(add)
  const near = (x, z) => grid.get(key(Math.floor(x / CELL), Math.floor(z / CELL))) ?? []

  function inside(s, x, z, pad) {
    const dx = x - s.x
    const dz = z - s.z
    if (s.c) return dx * dx + dz * dz < (s.r + pad) * (s.r + pad)
    const lx = dx * s.cs - dz * s.sn
    const lz = dx * s.sn + dz * s.cs
    return Math.abs(lx) < s.hx + pad && Math.abs(lz) < s.hz + pad
  }

  /** Highest walkable surface under (x,z) reachable from feet height `feet`. */
  function ground(x, z, feet = Infinity) {
    let g = terrainHeight(x, z)
    for (const s of near(x, z)) {
      if (s.y1 <= g) continue
      if (s.section) {
        const rail = railHeights(s, x, z)
        if (rail && rail[1] <= feet + RAIL_CLEARANCE) g = Math.max(g, rail[1])
        continue
      }
      const surface = s.surface ? s.surface(x, z) : inside(s, x, z, 0.12) ? s.y1 : -Infinity
      if (surface <= feet + STEP && surface > g) g = surface
    }
    return g
  }

  /** Push a circle of radius r at feet height out of every solid it cannot step onto. */
  function resolve(p, r, feet) {
    let hit = false
    for (let it = 0; it < 2; it++) {
      for (const s of near(p.x, p.z)) {
        const clearance = s.section ? RAIL_CLEARANCE : STEP
        if (s.y1 <= feet + clearance || s.y0 >= feet + HERO_H) continue
        const dx = p.x - s.x
        const dz = p.z - s.z
        if (s.c) {
          const d = Math.hypot(dx, dz)
          const min = s.r + r
          if (d < min) {
            const nx = d > 1e-5 ? dx / d : 1
            const nz = d > 1e-5 ? dz / d : 0
            let target = min
            if (s.surface) {
              // Find the visible slope that the capsule contacts along this radius.
              const threshold = feet + STEP
              let blocked = Math.max(0, d - r)
              if (s.surface(s.x + nx * blocked, s.z + nz * blocked) <= threshold) continue
              let free = s.r
              for (let i = 0; i < 5; i++) {
                const mid = (blocked + free) * 0.5
                if (s.surface(s.x + nx * mid, s.z + nz * mid) > threshold) blocked = mid
                else free = mid
              }
              target = free + r
            }
            p.x += nx * (target - d)
            p.z += nz * (target - d)
            hit = true
          }
        } else {
          const span = s.section && sectionSpan(s.section, feet + clearance, feet + HERO_H, 1)
          if (s.section && !span) continue
          const back = span ? span[0] : -s.hz
          const front = span ? span[1] : s.hz
          const lx = dx * s.cs - dz * s.sn
          const lz = dx * s.sn + dz * s.cs
          const cx = Math.max(-s.hx, Math.min(s.hx, lx))
          const cz = Math.max(back, Math.min(front, lz))
          let ox = lx - cx
          let oz = lz - cz
          const d = Math.hypot(ox, oz)
          if (d >= r) continue
          let nx, nz, push
          if (d > 1e-5) {
            nx = ox / d
            nz = oz / d
            push = r - d
          } else {
            // centre is inside the box: leave through the nearest face
            const px = s.hx - Math.abs(lx)
            const pz = Math.min(lz - back, front - lz)
            if (px < pz) {
              nx = Math.sign(lx) || 1
              nz = 0
              push = px + r
            } else {
              nx = 0
              nz = lz - back < front - lz ? -1 : 1
              push = pz + r
            }
          }
          ox = nx * push
          oz = nz * push
          p.x += ox * s.cs + oz * s.sn
          p.z += -ox * s.sn + oz * s.cs
          hit = true
        }
      }
    }
    return hit
  }

  function ceiling(x, z, head, radius) {
    let limit = Infinity
    for (const s of near(x, z)) {
      if (!s.section || s.y1 < head) continue
      const rail = railHeights(s, x, z, radius)
      if (rail && rail[0] >= head - 0.001) limit = Math.min(limit, rail[0])
    }
    return limit
  }

  function ledge(p, dx, dz) {
    let closest = null
    let reach = 0.88
    for (const s of near(p.x, p.z)) {
      const rise = s.y1 - p.y
      if (s.c || s.section || rise < 0.56 || rise > 1.68) continue
      const ox = p.x - s.x
      const oz = p.z - s.z
      const lx = ox * s.cs - oz * s.sn
      const lz = ox * s.sn + oz * s.cs
      const vx = dx * s.cs - dz * s.sn
      const vz = dx * s.sn + dz * s.cs
      for (const alongX of [true, false]) {
        const from = alongX ? lx : lz
        const half = alongX ? s.hx : s.hz
        const side = Math.sign(from)
        const toward = alongX ? vx : vz
        if (half < 0.39 || Math.abs(from) <= half || side * toward > -0.28) continue
        const distance = (side * half - from) / toward
        if (distance > reach) continue
        const across = alongX ? lz + vz * distance : lx + vx * distance
        if (Math.abs(across) > (alongX ? s.hz : s.hx) - 0.29) continue

        const nx = side * (alongX ? s.cs : s.sn)
        const nz = side * (alongX ? -s.sn : s.cs)
        const edge = new THREE.Vector3(p.x + dx * distance, s.y1, p.z + dz * distance)
        const top = new THREE.Vector3(edge.x - nx * 0.45, s.y1, edge.z - nz * 0.45)
        const hangX = edge.x + nx * 0.37
        const hangZ = edge.z + nz * 0.37
        const railInWay = near(hangX, hangZ).some((other) => {
          if (!other.section) return false
          const rail = railHeights(other, hangX, hangZ, HERO_RADIUS)
          return rail && rail[1] > p.y + RAIL_CLEARANCE && rail[0] < top.y + HERO_H
        })
        if (railInWay) continue
        const obstructed = near(top.x, top.z).some((other) => {
          if (other === s || other.y1 <= top.y + 0.05 || other.y0 >= top.y + HERO_H) return false
          if (other.section) {
            const rail = railHeights(other, top.x, top.z, HERO_RADIUS)
            return rail && rail[1] > top.y + 0.05 && rail[0] < top.y + HERO_H
          }
          return other.surface ? other.surface(top.x, top.z) > top.y + 0.05 : inside(other, top.x, top.z, 0.27)
        })
        if (obstructed || terrainHeight(top.x, top.z) > top.y + 0.05) continue
        closest = { edge, top, nx, nz, hangX, hangZ }
        reach = distance
      }
    }
    return closest
  }

  /** Is the point inside terrain or any solid? (camera occlusion) */
  function blocked(x, y, z) {
    if (y < terrainHeight(x, z) + 0.3) return true
    for (const s of near(x, z)) {
      if (y <= s.y0 || y >= s.y1 + 0.2) continue
      if (s.section) {
        const rail = railHeights(s, x, z, 0.18)
        if (rail && y >= rail[0] - 0.08 && y <= rail[1] + 0.08) return true
        continue
      }
      if (s.surface ? y < s.surface(x, z) + 0.2 : inside(s, x, z, 0.25)) return true
    }
    return false
  }

  return { ground, resolve, ceiling, ledge, blocked, add }
}

function addMeshSolid(ctx, geometry, matrix) {
  if (!geometry.boundingBox) geometry.computeBoundingBox()
  const { min, max } = geometry.boundingBox.clone().applyMatrix4(matrix)
  const x = (min.x + max.x) * 0.5
  const z = (min.z + max.z) * 0.5
  const r = Math.hypot(max.x - x, max.z - z)
  const mesh = new THREE.Mesh(geometry, ctx.mat.rock)
  mesh.matrixWorld.copy(matrix)
  const ray = new THREE.Raycaster(new THREE.Vector3(), new THREE.Vector3(0, -1, 0))
  const hits = []
  ctx.solids.push({
    c: 1, x, z, r, y0: min.y, y1: max.y,
    surface(px, pz) {
      if (px < min.x || px > max.x || pz < min.z || pz > max.z) return -Infinity
      ray.ray.origin.set(px, max.y + 0.1, pz)
      hits.length = 0
      mesh.raycast(ray, hits)
      let height = -Infinity
      for (const hit of hits) height = Math.max(height, hit.point.y)
      return height
    },
  })
}

/* ================================================================ build kit */

// Builds meshes in a site's local frame and registers matching world-space solids.
function kit(ctx, group, ox, oz, rot) {
  const cs = Math.cos(rot)
  const sn = Math.sin(rot)
  const W = (lx, lz) => ({ x: ox + lx * cs + lz * sn, z: oz - lx * sn + lz * cs })
  const add = (mesh, cast = true) => {
    mesh.castShadow = cast
    mesh.receiveShadow = true
    group.add(mesh)
    return mesh
  }
  return {
    W,
    box(lx, y0, lz, w, h, d, mat, { solid = true, ry = 0, cast = true } = {}) {
      const m = add(new THREE.Mesh(worldUV(new THREE.BoxGeometry(w, h, d), 2.6), mat), cast)
      m.position.set(lx, y0 + h / 2, lz)
      m.rotation.y = ry
      if (solid) {
        const p = W(lx, lz)
        const a = rot + ry
        ctx.solids.push({ x: p.x, z: p.z, hx: w / 2, hz: d / 2, cs: Math.cos(a), sn: Math.sin(a), y0, y1: y0 + h })
      }
      return m
    },
    cyl(lx, y0, lz, rTop, rBot, h, mat, { solid = true, seg = 16, cast = true, solidR, uv = true } = {}) {
      const geo = new THREE.CylinderGeometry(rTop, rBot, h, seg)
      const m = add(new THREE.Mesh(uv ? worldUV(geo, 2.6) : geo, mat), cast)
      m.position.set(lx, y0 + h / 2, lz)
      if (solid) {
        const p = W(lx, lz)
        ctx.solids.push({ c: 1, x: p.x, z: p.z, r: solidR ?? Math.max(rTop, rBot), y0, y1: y0 + h })
      }
      return m
    },
    mesh(m, cast = true) {
      return add(m, cast)
    },
  }
}

function makeGroup(ctx, x, z, rot) {
  const g = new THREE.Group()
  g.position.set(x, 0, z)
  g.rotation.y = rot
  ctx.scene.add(g)
  return g
}

/* ---------------------------------------------------------------- fire */

/** Bowl-on-tripod brazier. */
function brazier(ctx, k, lx, lz, { lit = true, scale = 1, y0 = 0 } = {}) {
  // The profile runs under the base, over the rolled lip, and back down inside.
  const profile = [
    [0, 0], [0.25, 0], [0.43, 0.035], [0.59, 0.11], [0.73, 0.22],
    [0.83, 0.35], [0.90, 0.49], [0.95, 0.51], [0.955, 0.57], [0.91, 0.59],
    [0.86, 0.57], [0.85, 0.49], [0.78, 0.36], [0.67, 0.25], [0.49, 0.13], [0, 0.10],
  ].map(([radius, height]) => new THREE.Vector2(radius, height))
  const bowlGeometry = new THREE.LatheGeometry(profile, 32)
  const colors = new Float32Array(bowlGeometry.attributes.position.count * 3)
  for (let i = 0; i < colors.length / 3; i++) {
    const soot = 1 - smooth(9, 13, i % profile.length) * 0.6
    colors.set([soot, soot, soot], i * 3)
  }
  bowlGeometry.setAttribute('color', new THREE.BufferAttribute(colors, 3))
  const bowlMaterial = ctx.bowlMaterial ??= ctx.mat.bronze.clone()
  bowlMaterial.vertexColors = true
  bowlMaterial.roughness = 0.7
  const bowl = k.mesh(new THREE.Mesh(bowlGeometry, bowlMaterial))
  bowl.scale.setScalar(scale)
  bowl.position.set(lx, y0 + 1.05 * scale, lz)
  const up = new THREE.Vector3(0, 1, 0)
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2 + 0.35
    const foot = new THREE.Vector3(lx + Math.cos(a) * 0.68 * scale, y0, lz + Math.sin(a) * 0.68 * scale)
    const top = new THREE.Vector3(lx + Math.cos(a) * 0.35 * scale, y0 + 1.14 * scale, lz + Math.sin(a) * 0.35 * scale)
    const axis = top.clone().sub(foot)
    const leg = k.mesh(new THREE.Mesh(new THREE.CylinderGeometry(0.083 * scale, 0.062 * scale, axis.length(), 10), ctx.mat.bronze))
    leg.position.copy(foot).lerp(top, 0.5)
    leg.quaternion.setFromUnitVectors(up, axis.normalize())
  }
  const p = k.W(lx, lz)
  ctx.solids.push({ c: 1, x: p.x, z: p.z, r: 0.75 * scale, y0, y1: y0 + 1.6 * scale })
  return flame(ctx, bowl.parent, lx, y0 + 1.37 * scale, lz, 0.75 * scale, lit)
}

function column(ctx, k, lx, y0, lz, h, { r = 0.45, broken = false, mat } = {}) {
  const sm = mat ?? ctx.mat.marble
  k.box(lx, y0, lz, r * 2.6, 0.35, r * 2.6, ctx.mat.smooth, { solid: false })
  k.cyl(lx, y0 + 0.35, lz, r * 0.92, r, h, sm, { seg: 14, solidR: r + 0.1 })
  if (!broken) k.box(lx, y0 + 0.35 + h, lz, r * 2.8, 0.38, r * 2.8, ctx.mat.smooth, { solid: false })
}

function tablet(ctx, k, lx, lz, ry, lines, { w = 3.2, h = 1.8, y0 = 0, color } = {}) {
  k.box(lx, y0, lz, w + 0.4, 0.45, 1.1, ctx.mat.stoneDark, { ry })
  const slab = k.box(lx, y0 + 0.45, lz, w, h, 0.4, ctx.mat.smooth, { ry })
  const face = new THREE.Mesh(new THREE.PlaneGeometry(w * 0.94, h * 0.9), new THREE.MeshStandardMaterial({ map: carved(lines, { w: 512, h: Math.round((512 * h) / w), ink: color }), roughness: 0.9 }))
  face.position.set(0, 0, 0.205)
  slab.add(face)
  return slab
}

/**
 * A stone table for a temple's optional discovery. The pieces on it belong to quest/discoveries;
 * this is only the masonry, so it can be folded into the rest of the scenery.
 */
function altar(ctx, k, s, lx, lz, ry, { round = 0, w = 0, d = 0, h = 1, wall = 0 }) {
  const { mat } = ctx
  if (round) {
    k.cyl(lx, 0, lz, round * 0.92, round, 0.28, mat.stoneDark, { seg: 24 })
    k.cyl(lx, 0.28, lz, round * 0.72, round * 0.78, h - 0.44, mat.stone, { seg: 24 })
    k.cyl(lx, h - 0.16, lz, round, round * 0.96, 0.16, mat.smooth, { seg: 32 })
  } else {
    k.box(lx, 0, lz, w + 0.3, 0.26, d + 0.3, mat.stoneDark, { ry })
    k.box(lx, 0.26, lz, w - 0.3, h - 0.4, d - 0.3, mat.stone, { ry })
    k.box(lx, h - 0.14, lz, w, 0.14, d, mat.smooth, { ry })
  }
  if (wall) k.box(lx - Math.sin(ry) * (d / 2 - 0.2), h, lz - Math.cos(ry) * (d / 2 - 0.2), w - 0.2, wall, 0.3, mat.stoneDark, { ry })
  ctx.altars[s.id] = { ...k.W(lx, lz), y: h, rot: s.rot + ry }
}

/* ================================================================ plaza */

function buildPlaza(ctx) {
  const g = makeGroup(ctx, 0, 0, 0)
  const k = kit(ctx, g, 0, 0, 0)
  // radial paving pattern
  const c = document.createElement('canvas')
  c.width = c.height = 1024
  const p = c.getContext('2d')
  p.drawImage(noiseCanvas(256, '#cdb58c', 26, 3), 0, 0, 1024, 1024)
  p.strokeStyle = 'rgba(80, 60, 38, 0.45)'
  p.lineWidth = 3
  for (let r = 60; r < 512; r += 58) {
    p.beginPath()
    p.arc(512, 512, r, 0, Math.PI * 2)
    p.stroke()
    const n = Math.round(r / 18)
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + r
      p.beginPath()
      p.moveTo(512 + Math.cos(a) * r, 512 + Math.sin(a) * r)
      p.lineTo(512 + Math.cos(a) * (r + 58), 512 + Math.sin(a) * (r + 58))
      p.stroke()
    }
  }
  // sun glyph in the centre ring
  p.strokeStyle = 'rgba(140, 90, 30, 0.6)'
  p.lineWidth = 6
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2
    p.beginPath()
    p.moveTo(512 + Math.cos(a) * 90, 512 + Math.sin(a) * 90)
    p.lineTo(512 + Math.cos(a) * 160, 512 + Math.sin(a) * 160)
    p.stroke()
  }
  const floorTex = tex(c)
  floorTex.wrapS = floorTex.wrapT = THREE.ClampToEdgeWrapping
  const floorMat = new THREE.MeshStandardMaterial({ map: floorTex, roughness: 0.9, userData: { stone: true } })
  const floor = k.cyl(0, -0.3, 0, PLAZA_R, PLAZA_R + 0.4, 0.5, [ctx.mat.stoneDark, floorMat, ctx.mat.stoneDark], { seg: 48, cast: false, uv: false })
  floor.receiveShadow = true

  // obelisk
  k.box(0, 0.2, 0, 3.4, 0.5, 3.4, ctx.mat.stoneDark)
  k.box(0, 0.7, 0, 2.7, 0.5, 2.7, ctx.mat.stone)
  const shaft = k.mesh(new THREE.Mesh(new THREE.CylinderGeometry(0.62, 1.05, 11, 4, 1), ctx.mat.marble))
  shaft.position.set(0, 1.2 + 5.5, 0)
  shaft.rotation.y = Math.PI / 4
  ctx.solids.push({ c: 1, x: 0, z: 0, r: 1.1, y0: 1.2, y1: 12.2 })
  const cap = k.mesh(new THREE.Mesh(new THREE.ConeGeometry(0.88, 1.5, 4), ctx.mat.gold))
  cap.position.set(0, 12.95, 0)
  cap.rotation.y = Math.PI / 4
  // rune strips that glow brighter as flames are lit
  const runeMat = new THREE.MeshBasicMaterial({ color: glowColor('#ffb347', 0.4) })
  for (let side = 0; side < 4; side++) {
    for (let i = 0; i < 6; i++) {
      const rune = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.62, 0.04), runeMat)
      const a = side * (Math.PI / 2)
      const y = 2.6 + i * 1.45
      const rr = 1.02 - (y - 1.2) * 0.0385 + 0.01
      rune.position.set(Math.sin(a) * rr * 0.72, y, Math.cos(a) * rr * 0.72)
      rune.rotation.y = a
      rune.rotation.x = -0.035
      g.add(rune)
    }
  }
  ctx.obelisk = { runeMat, top: new THREE.Vector3(0, 13.7, 0) }

  // beam that fires when every flame is lit
  const beam = new THREE.Mesh(
    new THREE.CylinderGeometry(0.6, 1.4, 300, 16, 1, true),
    new THREE.ShaderMaterial({
      uniforms: { uBeam: (ctx.obelisk.uBeam = { value: 0 }), uTime: weather.uTime },
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      vertexShader: `
        varying vec3 vSeen, vOut;
        varying float vUp;
        void main() {
          vec4 seen = modelViewMatrix * vec4( position, 1.0 );
          vSeen = seen.xyz;
          vOut = normalMatrix * normal;
          vUp = position.y + 150.0;
          gl_Position = projectionMatrix * seen;
        }`,
      fragmentShader: `
        uniform float uBeam, uTime;
        varying vec3 vSeen, vOut;
        varying float vUp;
        void main() {
          // brightest through its middle, nothing at its edge: light, not a pillar
          float through = pow( abs( dot( normalize( vSeen ), normalize( vOut ) ) ), 2.4 );
          float foot = smoothstep( 1.0, 14.0, vUp ); // it leaves from the golden cap
          float run = 0.86 + 0.14 * sin( vUp * 0.55 - uTime * 7.0 );
          gl_FragColor = vec4( vec3( 1.0, 0.66, 0.28 ) * through * ( 0.10 + 0.90 * foot ) * run * uBeam * 3.4 * exp( - vUp * 0.006 ), 1.0 );
        }`,
    }),
  )
  beam.position.set(0, 150, 0)
  beam.visible = false
  g.add(beam)
  ctx.obelisk.beam = beam

  // six braziers, one per temple, pointing toward it
  ctx.plazaFlames = {}
  for (const s of SITES) {
    ctx.plazaFlames[s.id] = brazier(ctx, k, s.dir.x * 9, s.dir.z * 9, { lit: false, scale: 1.05, y0: 0.2 })
  }

  // the Oracle: a hooded statue with glowing eyes
  const ox = -5.5
  const oz = 10.5
  k.box(ox, 0.2, oz, 1.8, 0.7, 1.8, ctx.mat.stoneDark)
  const robe = k.mesh(new THREE.Mesh(new THREE.ConeGeometry(0.85, 2.6, 24), ctx.mat.smooth))
  robe.position.set(ox, 0.9 + 1.3, oz)
  const hood = k.mesh(new THREE.Mesh(new THREE.SphereGeometry(0.48, 24, 18), ctx.mat.smooth))
  hood.position.set(ox, 3.45, oz)
  hood.scale.set(1, 1.15, 1)
  const faceHole = k.mesh(new THREE.Mesh(new THREE.CircleGeometry(0.3, 14), ctx.mat.dark), false)
  const toC = new THREE.Vector2(-ox, -oz).normalize()
  faceHole.position.set(ox + toC.x * 0.5, 3.4, oz + toC.y * 0.5)
  faceHole.lookAt(0, 3.4, 0)
  const eyeMat = new THREE.MeshBasicMaterial({ color: glowColor('#7ff3ff', 3) })
  for (const s of [-1, 1]) {
    const e = new THREE.Mesh(new THREE.SphereGeometry(0.045, 6, 4), eyeMat)
    e.position.set(s * 0.1, 0.05, 0.01)
    faceHole.add(e)
  }
  const staff = k.mesh(new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.06, 3.6, 6), ctx.mat.wood))
  staff.position.set(ox + 0.75, 0.9 + 1.8, oz - 0.2)
  const orb = new THREE.Mesh(new THREE.IcosahedronGeometry(0.2, 1), new THREE.MeshBasicMaterial({ color: glowColor('#7ff3ff', 2.4) }))
  orb.position.set(ox + 0.75, 4.75, oz - 0.2)
  g.add(orb)
  ctx.solids.push({ c: 1, x: ox, z: oz, r: 1.1, y0: 0, y1: 4 })
  ctx.updaters.push((t) => {
    orb.position.y = 4.75 + Math.sin(t * 2) * 0.08
    eyeMat.color.copy(glowColor('#7ff3ff', 2 + Math.sin(t * 3) * 0.8))
  })
  ctx.interacts.push({ x: ox, z: oz, r: 3.2, kind: 'oracle', label: 'Speak with the Oracle' })
  ctx.interacts.push({ x: 0, z: 0, r: 3.6, kind: 'obelisk', label: 'Read the Obelisk' })
}

/* ================================================================ roads */

function buildRoads(ctx, r) {
  const slabs = []
  for (const s of SITES) {
    const a0 = PLAZA_R + 0.5
    const a1 = SITE_R - 10
    const px = -s.dir.z
    const pz = s.dir.x
    for (let d = a0; d < a1; d += 1.15) {
      for (let j = -1; j <= 1; j++) {
        if (r() < 0.12) continue
        const off = j * 1.15 + (r() - 0.5) * 0.15
        slabs.push({ x: s.dir.x * d + px * off, z: s.dir.z * d + pz * off, ry: Math.atan2(s.dir.x, s.dir.z) + (r() - 0.5) * 0.12, s: 0.85 + r() * 0.2 })
      }
    }
    // torches along the road
    const g = makeGroup(ctx, 0, 0, 0)
    const k = kit(ctx, g, 0, 0, 0)
    for (let d = a0 + 5; d < a1; d += 9) {
      for (const side of [-1, 1]) {
        const x = s.dir.x * d + px * side * 3.1
        const z = s.dir.z * d + pz * side * 3.1
        const y = ctx.terrainHeight(x, z)
        k.cyl(x, y, z, 0.09, 0.12, 2.3, ctx.mat.wood, { seg: 6, solidR: 0.2 })
        const cup = k.mesh(new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.12, 0.3, 8), ctx.mat.bronze))
        cup.position.set(x, y + 2.4, z)
        flame(ctx, g, x, y + 2.58, z, 0.32)
      }
    }
  }
  const geo = new THREE.BoxGeometry(1.05, 0.12, 1.05)
  const mesh = new THREE.InstancedMesh(geo, ctx.mat.smooth, slabs.length)
  const m4 = new THREE.Matrix4()
  const q = new THREE.Quaternion()
  const e = new THREE.Euler()
  slabs.forEach((sl, i) => {
    q.setFromEuler(e.set(0, sl.ry, 0))
    m4.compose(new THREE.Vector3(sl.x, ctx.terrainHeight(sl.x, sl.z) + 0.02, sl.z), q, new THREE.Vector3(sl.s, 1, sl.s))
    mesh.setMatrixAt(i, m4)
  })
  mesh.receiveShadow = true
  ctx.scene.add(mesh)
}

/* ================================================================ temples */

function siteKit(ctx, s) {
  const g = makeGroup(ctx, s.x, s.z, s.rot)
  return { g, k: kit(ctx, g, s.x, s.z, s.rot) }
}

function templeFlame(ctx, k, s, lx, lz, opts = {}) {
  ctx.templeFlames[s.id] = brazier(ctx, k, lx, lz, { lit: false, scale: 1.3, ...opts })
}

function interact(ctx, k, lx, lz, r, zone, label, extra = {}) {
  const p = k.W(lx, lz)
  ctx.interacts.push({ x: p.x, z: p.z, r, kind: 'zone', zone, label, ...extra })
}

// I. Shrine of Origins (About)
function buildAbout(ctx, s) {
  const { g, k } = siteKit(ctx, s)
  k.cyl(0, 0, 0, 10, 10.3, 0.4, ctx.mat.stoneDark, { seg: 40 })
  k.cyl(0, 0.4, 0, 9, 9.2, 0.4, ctx.mat.stone, { seg: 40 })
  k.cyl(0, 0.8, 0, 8, 8.2, 0.4, ctx.mat.marble, { seg: 40 })
  const N = 10
  const pos = []
  for (let i = 0; i < N; i++) {
    const a = (i / N) * Math.PI * 2 + Math.PI / N
    const x = Math.sin(a) * 6.8
    const z = Math.cos(a) * 6.8
    const broken = i === 3 || i === 7
    column(ctx, k, x, 1.2, z, broken ? 2.2 + i * 0.2 : 6.2, { broken })
    pos.push({ x, z, broken })
    if (broken) {
      const drum = k.mesh(new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.45, 1.6, 14), ctx.mat.marble))
      drum.position.set(x * 1.35, 0.45, z * 1.35)
      drum.rotation.set(Math.PI / 2, 0, a + 0.6)
      const p = k.W(x * 1.35, z * 1.35)
      ctx.solids.push({ c: 1, x: p.x, z: p.z, r: 0.75, y0: 0, y1: 0.9 })
    }
  }
  // lintels between intact neighbours
  for (let i = 0; i < N; i++) {
    const a = pos[i]
    const b = pos[(i + 1) % N]
    if (a.broken || b.broken) continue
    const len = Math.hypot(b.x - a.x, b.z - a.z) + 1
    const m = k.box((a.x + b.x) / 2, 1.2 + 0.35 + 6.2 + 0.38, (a.z + b.z) / 2, len, 0.7, 1.1, ctx.mat.stone, { solid: false, ry: Math.atan2(b.z - a.z, -(b.x - a.x)) })
    m.castShadow = true
  }
  // pedestal + floating crystal
  k.cyl(0, 1.2, 0, 1.2, 1.5, 1.1, ctx.mat.stoneDark, { seg: 8 })
  const crystalMat = new THREE.MeshPhysicalMaterial({
    // No `transmission`: it makes Three.js draw the whole valley a second time whenever the
    // crystal is on screen. Clearcoat and iridescence keep the cut-glass look for free.
    color: '#ffe2b0', emissive: '#ffb347', emissiveIntensity: 0.6, metalness: 0, roughness: 0.06,
    clearcoat: 1, clearcoatRoughness: 0.04, iridescence: 0.7, iridescenceIOR: 1.6, envMapIntensity: 2, flatShading: true,
  })
  const crystal = new THREE.Mesh(new THREE.OctahedronGeometry(0.75, 0), crystalMat)
  crystal.scale.set(1, 1.6, 1)
  crystal.position.set(0, 4, 0)
  g.add(crystal)
  const rings = []
  for (let i = 0; i < 2; i++) {
    const ring = new THREE.Mesh(new THREE.TorusGeometry(1.35 + i * 0.4, 0.03, 8, 64), ctx.mat.gold)
    ring.position.copy(crystal.position)
    g.add(ring)
    rings.push(ring)
  }
  ctx.updaters.push((t) => {
    crystal.rotation.y = t * 0.8
    crystal.position.y = 4 + Math.sin(t * 1.6) * 0.18
    rings[0].rotation.set(t * 0.7, t * 0.4, 0)
    rings[1].rotation.set(-t * 0.5, 0, t * 0.6)
  })
  // portrait medallion
  const frame = k.mesh(new THREE.Mesh(new THREE.CylinderGeometry(1.7, 1.7, 0.35, 32), ctx.mat.gold))
  frame.rotation.x = Math.PI / 2
  frame.position.set(0, 4.6, -5.2)
  const photo = new THREE.TextureLoader(ctx.manager).load('/profile_pic.jpeg')
  photo.colorSpace = THREE.SRGBColorSpace
  const pic = new THREE.Mesh(new THREE.CircleGeometry(1.45, 40), new THREE.MeshStandardMaterial({ map: photo, roughness: 0.7 }))
  pic.position.set(0, 4.6, -5.02)
  g.add(pic)
  k.box(0, 1.2, -5.3, 0.9, 2.2, 0.5, ctx.mat.stone)
  tablet(ctx, k, 0, 12.5, 0, [
    { text: 'SHRINE OF ORIGINS', size: 46 },
    { text: 'About the Seeker', size: 30, weight: 500 },
  ])
  templeFlame(ctx, k, s, 4.6, 11.5)
  altar(ctx, k, s, -5.4, 12.4, 0.3, { round: 1.75 })
  interact(ctx, k, 0, 0, 3.8, 'about', 'Touch the Origin Crystal')
  interact(ctx, k, 0, 12.5, 3, 'about', 'Read the Shrine tablet')
  ctx.landmarks.about = k.W(0, 0)
}

// II. Hall of Chronicles (Experience)
function buildExperience(ctx, s) {
  const { k } = siteKit(ctx, s)
  k.box(0, 0, -2, 12, 0.14, 31, ctx.mat.stoneDark, { cast: false })
  // gateway
  k.box(-4.6, 0, 12.5, 1.7, 8, 1.7, ctx.mat.stone)
  k.box(4.6, 0, 12.5, 1.7, 8, 1.7, ctx.mat.stone)
  const lintel = k.box(0, 8, 12.5, 11.4, 1.6, 2.1, ctx.mat.stone, { solid: false })
  const sign = new THREE.Mesh(new THREE.PlaneGeometry(9.6, 1.35), new THREE.MeshStandardMaterial({ map: carved([{ text: 'HALL OF CHRONICLES', size: 64 }], { w: 1024, h: 144, border: false }), roughness: 0.9 }))
  sign.position.set(0, 0, 1.06)
  lintel.add(sign)
  // one stele per role, oldest nearest the gate, growing with each chapter
  EXPERIENCE.forEach((x, i) => {
    const side = i % 2 === 0 ? -1 : 1
    const lz = 7.5 - i * 3.3
    const lx = side * 4.4
    const h = 2.8 + i * 0.45
    k.box(lx, 0, lz, 1.4, 0.5, 2.6, ctx.mat.stoneDark)
    const stele = k.box(lx, 0.5, lz, 0.6, h, 2.1, x.current ? ctx.mat.marble : ctx.mat.smooth)
    const cap = k.mesh(new THREE.Mesh(new THREE.ConeGeometry(1.15, 0.9, 4), x.current ? ctx.mat.gold : ctx.mat.stoneDark))
    cap.position.set(lx, 0.5 + h + 0.45, lz)
    cap.rotation.y = Math.PI / 4
    cap.scale.set(0.42, 1, 1.3)
    const face = new THREE.Mesh(
      new THREE.PlaneGeometry(1.9, Math.min(h * 0.9, 3.4)),
      new THREE.MeshStandardMaterial({
        map: carved(
          [
            { text: x.year, size: 64, color: x.current ? '#8a5a12' : undefined },
            { text: x.company, size: 34 },
            { text: x.role, size: 24, weight: 500 },
          ],
          { w: 380, h: Math.round((380 * Math.min(h * 0.9, 3.4)) / 1.9), bg: x.current ? '#e6dccb' : '#bfa781' },
        ),
        roughness: 0.9,
      }),
    )
    face.rotation.y = side < 0 ? Math.PI / 2 : -Math.PI / 2
    face.position.set(-side * 0.31, h * 0.04, 0)
    stele.add(face)
    interact(ctx, k, lx - side * 2.1, lz, 1.9, 'experience', `Read the stele: ${x.company}`, { focus: i })
  })
  templeFlame(ctx, k, s, -7.5, 13.5)
  altar(ctx, k, s, 7.4, 15.4, -0.25, { w: 5, d: 1.9, h: 0.9 })
  interact(ctx, k, 0, 13.5, 2.6, 'experience', 'Enter the Hall of Chronicles')
  ctx.landmarks.experience = k.W(0, 0)
}

// III. Artisan's Gallery (Projects): a roofless Greek temple full of murals
function buildProjects(ctx, s) {
  const { g, k } = siteKit(ctx, s)
  k.box(0, 0, 0, 18.5, 0.4, 26.5, ctx.mat.stoneDark)
  k.box(0, 0.4, 0, 17.5, 0.4, 25.5, ctx.mat.stone)
  k.box(0, 0.8, 0, 16.5, 0.4, 24.5, ctx.mat.marble)
  const Y = 1.2
  const H = 6.4
  const cols = []
  for (let z = -10.5; z <= 10.6; z += 3) cols.push([-7.2, z], [7.2, z])
  for (const x of [-4.3, -1.45, 1.45, 4.3]) cols.push([x, -11.5], [x, 11.5])
  const r = rng(77)
  cols.forEach(([x, z]) => {
    const broken = Math.abs(z) < 11 && r() < 0.22
    column(ctx, k, x, Y, z, broken ? 1.5 + r() * 2.5 : H, { broken })
  })
  // front + back entablature and a pediment over the entrance
  for (const z of [-11.5, 11.5]) k.box(0, Y + H + 0.7, z, 16.6, 1.1, 1.5, ctx.mat.stone, { solid: false })
  const tri = new THREE.Shape()
  tri.moveTo(-8.6, 0)
  tri.lineTo(8.6, 0)
  tri.lineTo(0, 2.8)
  tri.closePath()
  const ped = k.mesh(new THREE.Mesh(new THREE.ExtrudeGeometry(tri, { depth: 1.3, bevelEnabled: false }), ctx.mat.stone))
  ped.position.set(0, Y + H + 1.8, 10.85)
  const sign = new THREE.Mesh(new THREE.PlaneGeometry(10, 1), new THREE.MeshStandardMaterial({ map: carved([{ text: "THE ARTISAN'S GALLERY", size: 60 }], { w: 1024, h: 102, border: false }), roughness: 0.9 }))
  sign.position.set(0, Y + H + 1.25, 12.27)
  g.add(sign)
  // murals
  const loader = new THREE.TextureLoader(ctx.manager)
  const artWidth = 3.1
  const artHeight = 2.08
  const artGeometry = new THREE.PlaneGeometry(artWidth, artHeight)
  const matting = new THREE.MeshBasicMaterial({ color: '#352820' })
  const labelGeometry = new THREE.PlaneGeometry(artWidth, 0.42)
  const slots = [
    [0, -8.6, 0], // centre of the back wall: the featured project
    [-4.2, -8.6, 0],
    [4.2, -8.6, 0],
    [-5.3, -3.2, Math.PI / 2],
    [5.3, -3.2, -Math.PI / 2],
    [-5.3, 2.6, Math.PI / 2],
    [5.3, 2.6, -Math.PI / 2],
    [-5.3, 8.4, Math.PI / 2],
    [5.3, 8.4, -Math.PI / 2],
  ]
  PROJECTS.forEach((p, i) => {
    const [lx, lz, ry] = slots[i]
    const frame = k.box(lx, Y, lz, 3.5, 2.9, 0.35, ctx.mat.stoneDark, { ry })
    const backing = new THREE.Mesh(artGeometry, matting)
    backing.position.set(0, 0.25, 0.186)
    frame.add(backing)

    // Keep the printed pixels out of the scene lighting so they read like photographs.
    const pic = new THREE.Mesh(artGeometry, new THREE.MeshBasicMaterial({ transparent: true, alphaTest: 0.02 }))
    const img = loader.load(p.image, ({ image }) => {
      const ratio = image.width / image.height
      pic.scale.set(Math.min(1, artHeight * ratio / artWidth), Math.min(1, artWidth / (artHeight * ratio)), 1)
    })
    img.colorSpace = THREE.SRGBColorSpace
    img.anisotropy = ctx.lowPower ? 4 : 8
    pic.material.map = img
    pic.position.set(0, 0.25, 0.198)
    frame.add(pic)

    const labelTexture = carved([{ text: p.name, size: 54 }], { w: 512, h: 70, border: false, bg: '#d4bd9e', ink: '#2b1b11' })
    const label = new THREE.Mesh(labelGeometry, new THREE.MeshBasicMaterial({ map: labelTexture }))
    label.position.set(0, -1.08, 0.186)
    frame.add(label)
    const ox = Math.sin(ry) * 2
    const oz = Math.cos(ry) * 2
    interact(ctx, k, lx + ox, lz + oz, 1.6, 'projects', `Study the mural: ${p.name}`, { focus: i })
  })
  tablet(ctx, k, 0, 15.5, 0, [
    { text: "ARTISAN'S GALLERY", size: 46 },
    { text: 'Works of his hands', size: 30, weight: 500 },
  ])
  templeFlame(ctx, k, s, -5.5, 15)
  altar(ctx, k, s, 6.6, 15.6, -0.25, { w: 4.8, d: 1.2, h: 0.6, wall: 2.7 })
  interact(ctx, k, 0, 15.5, 2.8, 'projects', 'Read the Gallery tablet')
  ctx.landmarks.projects = k.W(0, 0)
}

// IV. Ziggurat of Trials (Hackathons): climb the grand stair to the altar
function buildHackathons(ctx, s) {
  const { g, k } = siteKit(ctx, s)
  const tiers = [22, 17, 12, 7.5]
  tiers.forEach((w, i) => k.box(0, i * 2, 0, w, 2, w, i % 2 ? ctx.mat.stoneRed : ctx.mat.stone))
  const top = tiers.length * 2
  const RISE = 0.4
  const RUN = 0.56
  const n = Math.round(top / RISE)
  const zTop = tiers[tiers.length - 1] / 2
  for (let i = 0; i < n; i++) {
    const h = (i + 1) * RISE
    const z = zTop + (n - i - 0.5) * RUN
    k.box(0, 0, z, 4.4, h, RUN + 0.02, ctx.mat.stoneDark)
  }
  for (const side of [-1, 1]) {
    // stair balustrades
    const len = Math.hypot(n * RUN, top)
    const rail = k.mesh(new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.6, len), ctx.mat.stoneRed))
    rail.position.set(side * 2.45, top / 2 + 0.3, zTop + (n * RUN) / 2)
    rail.rotation.x = Math.atan2(top, n * RUN)
    const { width, height, depth } = rail.geometry.parameters
    const pitchCos = Math.cos(rail.rotation.x)
    const pitchSin = Math.sin(rail.rotation.x)
    const halfLength = depth / 2
    const halfHeight = height / 2
    const section = [
      [-halfLength, -halfHeight], [-halfLength, halfHeight], [halfLength, halfHeight], [halfLength, -halfHeight],
    ].map(([z, y]) =>
      [z * pitchCos + y * pitchSin, rail.position.y + y * pitchCos - z * pitchSin],
    )
    ctx.solids.push({
      ...k.W(rail.position.x, rail.position.z),
      hx: width / 2,
      hz: Math.max(...section.map(([z]) => Math.abs(z))),
      cs: Math.cos(s.rot),
      sn: Math.sin(s.rot),
      y0: Math.min(...section.map(([, y]) => y)),
      y1: Math.max(...section.map(([, y]) => y)),
      section,
    })
  }
  // summit altar with offerings, one per hackathon
  k.box(0, top, -1.2, 3.2, 1, 1.8, ctx.mat.marble)
  const behind = k.W(0, -3)
  ctx.trophies = []
  ctx.relicSpots.push({ x: behind.x, z: behind.z, y: top + 1.1 })
  const chalice = new THREE.LatheGeometry(
    [
      [0, 0],
      [0.32, 0],
      [0.3, 0.06],
      [0.08, 0.12],
      [0.06, 0.5],
      [0.12, 0.56],
      [0.34, 0.72],
      [0.4, 1.0],
      [0.36, 1.0],
      [0.3, 0.76],
      [0, 0.7],
    ].map(([x, y]) => new THREE.Vector2(x, y)),
    16,
  )
  HACKATHONS.forEach((h, i) => {
    const a = (i / HACKATHONS.length) * Math.PI * 2 + 0.3
    let lx = Math.sin(a) * 2.9
    let lz = Math.cos(a) * 2.9
    if (Math.abs(lx) < 1.9 && lz > 1.5) [lx, lz] = [2, 2.2] // beside the stair, not in its way
    k.cyl(lx, top, lz, 0.32, 0.38, 0.6, ctx.mat.stoneDark, { seg: 8 })
    const c = k.mesh(new THREE.Mesh(chalice, h.tier === 'gold' ? ctx.mat.gold : ctx.mat.silver))
    c.position.set(lx, top + 0.6, lz)
    c.scale.setScalar(h.tier === 'gold' ? 1.05 : 0.85)
    ctx.trophies[i] = { ...k.W(lx, lz), y: top }
  })
  templeFlame(ctx, k, s, 0, -1.2, { y0: top + 1, scale: 1.1 })
  // corner torches on each tier
  tiers.slice(0, 3).forEach((w, i) => {
    for (const sx of [-1, 1])
      for (const sz of [-1, 1]) {
        const x = sx * (w / 2 - 0.6)
        const z = sz * (w / 2 - 0.6)
        k.cyl(x, (i + 1) * 2, z, 0.18, 0.22, 0.5, ctx.mat.bronze, { seg: 6 })
        flame(ctx, g, x, (i + 1) * 2 + 0.55, z, 0.35)
      }
  })
  tablet(ctx, k, 4.2, 18.4, -0.2, [
    { text: 'ZIGGURAT OF TRIALS', size: 44 },
    { text: 'Hackathons · climb to the altar', size: 28, weight: 500 },
  ])
  interact(ctx, k, 4.2, 18.4, 2.8, 'hackathons', 'Read the tablet of Trials')
  interact(ctx, k, 0, 0.8, 3.8, 'hackathons', 'Claim the Trials at the altar', { minY: top - 0.5 })
  ctx.landmarks.hackathons = k.W(0, 0)
}

// V. Garden of Runes (Skills): a blossom tree circled by rune stones
function buildSkills(ctx, s) {
  const { k } = siteKit(ctx, s)
  // great tree, on a low stone ring
  k.cyl(0, 0, 0, 3.3, 3.45, 0.16, ctx.mat.stoneDark, { seg: 32 })
  const trunk = k.cyl(0, 0, 0, 0.7, 1.3, 5.5, ctx.mat.bark, { seg: 9, solidR: 1.4 })
  trunk.rotation.z = 0.05
  const r = rng(5)
  for (let i = 0; i < 14; i++) {
    const a = r() * Math.PI * 2
    const d = 1 + r() * 3.6
    const b = k.mesh(new THREE.Mesh(ctx.blossomCluster, ctx.blossomMat))
    b.scale.setScalar(1.6 + r() * 1.2)
    b.position.set(Math.cos(a) * d, 5.6 + r() * 2.6, Math.sin(a) * d)
    b.rotation.set(r() * 3, r() * 3, 0)
  }
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + 0.4
    const br = k.mesh(new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.35, 3.4, 6), ctx.mat.bark))
    br.position.set(Math.cos(a) * 1.3, 5.4, Math.sin(a) * 1.3)
    br.rotation.set(Math.sin(a) * 0.8, 0, -Math.cos(a) * 0.8)
  }
  ctx.petalOrigin = k.W(0, 0)
  ctx.trees.push(ctx.petalOrigin)
  // category menhirs + item rune stones
  const n = SKILLS.length
  SKILLS.forEach((cat, ci) => {
    const a = Math.PI + (ci - (n - 1) / 2) * 1.2
    const mx = Math.sin(a) * 10.5
    const mz = Math.cos(a) * 10.5
    const face = a + Math.PI
    const men = k.box(mx, 0, mz, 2.4, 5.6, 1.1, ctx.mat.smooth, { ry: face })
    men.rotation.z = (r() - 0.5) * 0.06
    men.updateWorldMatrix(true, false)
    ctx.menhirs.push(men.matrixWorld.clone())
    const plate = new THREE.Mesh(
      new THREE.PlaneGeometry(2.2, 2.2),
      new THREE.MeshStandardMaterial({ map: carved(cat.title.split(/,? & | & |, /).map((t, ti) => ({ text: t.toUpperCase(), size: ti ? 40 : 52 })), { w: 400, h: 400, bg: '#9c8a70' }), roughness: 0.9 }),
    )
    plate.position.set(0, 0.6, 0.56)
    men.add(plate)
    const rune = new THREE.Mesh(new THREE.RingGeometry(0.42, 0.55, 6), new THREE.MeshBasicMaterial({ color: glowColor(cat.color, 1.2) }))
    rune.position.set(0, 2.1, 0.56)
    men.add(rune)
    const runeIn = new THREE.Mesh(new THREE.CircleGeometry(0.16, 6), new THREE.MeshBasicMaterial({ color: glowColor(cat.color, 1.3) }))
    runeIn.position.set(0, 2.1, 0.57)
    men.add(runeIn)
    ctx.updaters.push((t) => rune.rotation.set(0, 0, t * 0.6 + ci))
    // items: two arcs
    const items = cat.items
    const half = Math.ceil(items.length / 2)
    items.forEach((name, ii) => {
      const row = ii < half ? 0 : 1
      const idx = row ? ii - half : ii
      const cnt = row ? items.length - half : half
      const rr = row ? 5.4 : 7.2
      const ia = a + (idx - (cnt - 1) / 2) * (1.42 / rr)
      const x = Math.sin(ia) * rr
      const z = Math.cos(ia) * rr
      const st = k.box(x, 0, z, 1.25, 0.72, 0.36, ctx.mat.smooth, { ry: ia + Math.PI })
      if (ii % 2) ctx.flowers.push({ ...k.W(x, z), y: 0.74 }) // butterflies like the warm stones too
      const lab = new THREE.Mesh(new THREE.PlaneGeometry(1.15, 0.58), new THREE.MeshStandardMaterial({ map: carved([{ text: name, size: 44, color: '#2b1d10' }], { w: 256, h: 128, bg: '#cdb791' }), roughness: 0.9 }))
      lab.position.set(0, 0.02, 0.185)
      st.add(lab)
      const glow = new THREE.Mesh(new THREE.BoxGeometry(1.26, 0.03, 0.37), new THREE.MeshBasicMaterial({ color: glowColor(cat.color, 0.9) }))
      glow.position.y = 0.37
      st.add(glow)
    })
    const ip = { x: Math.sin(a) * 8.4, z: Math.cos(a) * 8.4 }
    interact(ctx, k, ip.x, ip.z, 1.7, 'skills', `Read the rune of ${cat.title}`)
  })
  tablet(ctx, k, 0, 13.8, 0, [
    { text: 'GARDEN OF RUNES', size: 48 },
    { text: 'Tools he has mastered', size: 30, weight: 500 },
  ])
  templeFlame(ctx, k, s, 4.2, 12.8)
  altar(ctx, k, s, -4.8, 13.4, 0.3, { round: 1.9 })
  interact(ctx, k, 0, 2.6, 2.4, 'skills', 'Rest beneath the Tree of Knowledge')
  interact(ctx, k, 0, 13.8, 2.8, 'skills', 'Read the Garden tablet')
  ctx.landmarks.skills = k.W(0, 0)
}

// VI. Signal Tower (Contact): spiral stair to a beacon you can light
function buildContact(ctx, s) {
  const { g, k } = siteKit(ctx, s)
  const R = 3.8
  const H = 16
  k.cyl(0, 0, 0, R, R + 0.25, H, ctx.mat.stone, { seg: 20, solidR: R + 0.15 })
  k.cyl(0, H, 0, 4.6, 4.2, 0.6, ctx.mat.stoneDark, { seg: 20 })
  // door
  const door = new THREE.Mesh(new THREE.PlaneGeometry(1.6, 2.8), ctx.mat.dark)
  door.position.set(0, 1.4, R + 0.27)
  g.add(door)
  const arch = new THREE.Mesh(new THREE.TorusGeometry(0.95, 0.16, 6, 16, Math.PI), ctx.mat.stoneDark)
  arch.position.set(0, 2.8, R + 0.3)
  g.add(arch)
  // spiral stair
  const STEP_A = 0.27
  const RISE = 0.36
  const n = Math.ceil((H + 0.6) / RISE)
  const a0 = 0.9
  for (let i = 0; i < n; i++) {
    const a = a0 + i * STEP_A
    const top = Math.min(H + 0.6, (i + 1) * RISE)
    const rm = R + 1.3
    const x = Math.sin(a) * rm
    const z = Math.cos(a) * rm
    k.box(x, Math.max(0, top - 0.55), z, 2.5, Math.min(0.55, top), rm * STEP_A * 1.18, ctx.mat.stoneDark, { ry: a + Math.PI / 2 })
  }
  const arrive = a0 + (n - 1) * STEP_A
  // crenellations with a gap where the stair arrives
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2
    const d = Math.atan2(Math.sin(a - arrive), Math.cos(a - arrive))
    if (Math.abs(d) < 0.55) continue
    k.box(Math.sin(a) * 4.25, H + 0.6, Math.cos(a) * 4.25, 0.7, 0.8, 0.5, ctx.mat.stone, { ry: a })
  }
  templeFlame(ctx, k, s, 0, 0, { y0: H + 0.6, scale: 1.6 })
  altar(ctx, k, s, 5, 10.6, -0.25, { w: 4.4, d: 2.7, h: 0.9 })
  // stone messenger altar at the foot
  tablet(ctx, k, -3.5, 9.5, 0.25, [
    { text: 'SIGNAL TOWER', size: 50 },
    { text: 'Send word to the Seeker', size: 30, weight: 500 },
  ])
  interact(ctx, k, -3.5, 9.5, 2.8, 'contact', 'Read the Signal tablet')
  interact(ctx, k, 0, 0, 3.6, 'contact', 'Light the Signal Beacon', { minY: H - 0.2 })
  ctx.landmarks.contact = k.W(0, 0)
  ctx.relicSpots.push({ ...k.W(Math.sin(arrive + 2.4) * 2.6, Math.cos(arrive + 2.4) * 2.6), y: H + 0.6 + 1.1 })
}

/* ================================================================ wilds */

/** A clump of crossed alpha leaf cards with soft, sphere-like normals. */
function cardCluster(r, n = 16, size = 1, radius = 0.9) {
  const geos = []
  for (let i = 0; i < n; i++) {
    const g = new THREE.PlaneGeometry(size, size)
    g.rotateX(r() * Math.PI)
    g.rotateY(r() * Math.PI)
    g.rotateZ(r() * Math.PI)
    const u = r() * 2 - 1
    const t = r() * Math.PI * 2
    const d = Math.cbrt(r()) * radius
    const s = Math.sqrt(1 - u * u)
    g.translate(Math.cos(t) * s * d, u * d * 0.7, Math.sin(t) * s * d)
    geos.push(g)
  }
  const m = mergeGeometries(geos)
  const p = m.attributes.position
  const nrm = m.attributes.normal
  const v = new THREE.Vector3()
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i).normalize()
    nrm.setXYZ(i, v.x, v.y + 0.3, v.z)
  }
  return m
}

/** Push vertices along their normals with smooth pseudo-noise (organic shapes). */
function lumpy(geo, amp, freq, seed = 0) {
  let g = geo
  if (!g.index) {
    // weld a non-indexed mesh so it shades smoothly
    g.deleteAttribute('normal')
    g.deleteAttribute('uv')
    g = mergeVertices(g)
  }
  g.computeVertexNormals()
  const p = g.attributes.position
  const n = g.attributes.normal
  // shared vertices (same position) must move together
  const key = (i) => `${p.getX(i).toFixed(4)},${p.getY(i).toFixed(4)},${p.getZ(i).toFixed(4)}`
  const off = new Map()
  for (let i = 0; i < p.count; i++) {
    const k = key(i)
    if (!off.has(k)) {
      const x = p.getX(i) * freq + seed
      const y = p.getY(i) * freq
      const z = p.getZ(i) * freq - seed
      off.set(k, (Math.sin(x * 1.3 + Math.sin(y * 1.7)) * Math.sin(y * 1.1 + z * 0.7) + Math.sin(z * 2.3 + x * 0.6) * 0.5 + Math.sin(x * 4.1 + y * 3.7 + z * 2.9) * 0.25) * amp)
    }
  }
  for (let i = 0; i < p.count; i++) {
    const d = off.get(key(i))
    p.setXYZ(i, p.getX(i) + n.getX(i) * d, p.getY(i) + n.getY(i) * d, p.getZ(i) + n.getZ(i) * d)
  }
  g.computeVertexNormals()
  return g
}

function buildVegetation(ctx, r) {
  const ok = (x, z, pad = 0) => {
    if (flatness(x, z) > 0.02) return false
    if (Math.hypot(x - LAKE.x, z - LAKE.z) < LAKE.r + 2 + pad) return false
    return true
  }
  const pick = (n, rMin, rMax, pad) => {
    const out = []
    let guard = 0
    while (out.length < n && guard++ < n * 40) {
      const a = r() * Math.PI * 2
      const d = rMin + r() * (rMax - rMin)
      const x = Math.cos(a) * d
      const z = Math.sin(a) * d
      if (ok(x, z, pad)) out.push({ x, z, y: ctx.terrainHeight(x, z) })
    }
    return out
  }
  const m4 = new THREE.Matrix4()
  const q = new THREE.Quaternion()
  const e = new THREE.Euler()
  const V = (x, y, z) => new THREE.Vector3(x, y, z)
  const gc = new THREE.Color()
  const inst = (geo, mat, list, fn, { cast = true, tint } = {}) => {
    const mesh = new THREE.InstancedMesh(geo, mat, list.length)
    list.forEach((p, i) => {
      const t = fn(p, i)
      q.setFromEuler(e.set(t.rx ?? 0, t.ry ?? 0, t.rz ?? 0, 'YXZ'))
      m4.compose(t.p, q, t.s)
      mesh.setMatrixAt(i, m4)
      if (tint) mesh.setColorAt(i, tint(p, i))
    })
    mesh.castShadow = cast
    mesh.receiveShadow = true
    ctx.scene.add(mesh)
    return mesh
  }
  const leafTint = () => gc.setHSL(0.2 + r() * 0.07, 0.35 + r() * 0.2, 0.42 + r() * 0.2)

  // Italian cypresses: tall lumpy columns of dense foliage
  const cyp = pick(ctx.lowPower ? 50 : 85, 20, 90, 1)
  cyp.forEach((p) => {
    p.h = 6 + r() * 6
    p.w = 0.75 + r() * 0.45
    ctx.solids.push({ c: 1, x: p.x, z: p.z, r: 0.45, y0: p.y, y1: p.y + 6 })
  })
  inst(new THREE.CylinderGeometry(0.12, 0.2, 1.6, 8), ctx.mat.bark, cyp, (p) => ({ p: V(p.x, p.y + 0.8, p.z), s: V(1, 1, 1) }))
  const cypGeo = new THREE.SphereGeometry(1, 20, 24)
  cypGeo.translate(0, 1, 0)
  cypGeo.scale(1, 0.5, 1)
  {
    const pp = cypGeo.attributes.position
    for (let i = 0; i < pp.count; i++) {
      const y = pp.getY(i)
      const taper = Math.pow(1 - Math.min(1, y), 0.55) * (0.65 + Math.min(1, y * 3) * 0.35)
      pp.setX(i, pp.getX(i) * taper)
      pp.setZ(i, pp.getZ(i) * taper)
    }
  }
  lumpy(cypGeo, 0.09, 9, 2)
  const cypMesh = inst(worldUV(cypGeo, 0.6), ctx.mat.leafDark, cyp, (p) => ({ p: V(p.x, p.y + 0.9, p.z), s: V(p.w, p.h, p.w), ry: r() * 6 }), { tint: () => gc.setHSL(0.28, 0.2, 0.75 + r() * 0.25) })
  cypMesh.material = ctx.mat.leafDark

  // broadleaf olive trees: gnarled trunk + branches + clumps of leaf cards
  const olives = pick(ctx.lowPower ? 30 : 55, 22, 88, 2)
  const branches = []
  const clumps = []
  olives.forEach((p) => {
    p.h = 2.4 + r() * 1.6
    p.lean = (r() - 0.5) * 0.25
    ctx.solids.push({ c: 1, x: p.x, z: p.z, r: 0.5, y0: p.y, y1: p.y + 4 })
    const nb = 3 + Math.floor(r() * 2)
    for (let i = 0; i < nb; i++) {
      const a = (i / nb) * Math.PI * 2 + r()
      const len = 1.4 + r() * 1.2
      const tilt = 0.6 + r() * 0.5
      branches.push({ x: p.x, y: p.y + p.h * 0.85, z: p.z, a, tilt, len })
      const ex = p.x + Math.sin(a) * Math.sin(tilt) * len
      const ez = p.z + Math.cos(a) * Math.sin(tilt) * len
      const ey = p.y + p.h * 0.85 + Math.cos(tilt) * len
      clumps.push({ x: ex, y: ey + 0.3, z: ez, s: 1.2 + r() * 0.7 })
    }
    clumps.push({ x: p.x, y: p.y + p.h + 1.3, z: p.z, s: 1.5 + r() * 0.6 })
  })
  const trunkGeo = lumpy(new THREE.CylinderGeometry(0.17, 0.32, 1, 10, 6), 0.05, 6, 1)
  trunkGeo.translate(0, 0.5, 0)
  inst(worldUV(trunkGeo, 1), ctx.mat.bark, olives, (p) => ({ p: V(p.x, p.y, p.z), s: V(1, p.h, 1), rz: p.lean }))
  const branchGeo = new THREE.CylinderGeometry(0.06, 0.13, 1, 7)
  branchGeo.translate(0, 0.5, 0)
  inst(branchGeo, ctx.mat.bark, branches, (b) => ({ p: V(b.x, b.y, b.z), s: V(1, b.len, 1), ry: b.a, rx: b.tilt }))
  const clumpGeo = cardCluster(r, 22, 0.95, 1)
  inst(clumpGeo, ctx.mat.leafCard, clumps, (c) => ({ p: V(c.x, c.y, c.z), s: V(c.s * 1.25, c.s * 0.85, c.s * 1.25), ry: r() * 6 }), { tint: leafTint })

  // date palms around the lake
  const palmCard = new THREE.MeshStandardMaterial({ map: leafCard({ seed: 61, palm: true, hue: 0.22, sat: 0.4, light: 0.32 }), alphaTest: 0.4, side: THREE.DoubleSide, roughness: 0.8 })
  palmCard.userData.sway = [0.035, 0.012, 1, 0]
  const fronds = []
  for (let i = 0; i < 11; i++) {
    const a = (i / 11) * Math.PI * 2 + r() * 0.3
    const d = i === 10 ? 0.6 : LAKE.r + 3 + r() * 3
    const x = LAKE.x + Math.cos(a) * d
    const z = LAKE.z + Math.sin(a) * d
    if (i < 10 && flatness(x, z) > 0.3) continue
    const y = ctx.terrainHeight(x, z)
    const h = 6 + r() * 2.5
    const lean = new THREE.Vector3(Math.cos(a + Math.PI) * 1.4, 0, Math.sin(a + Math.PI) * 1.4)
    const curve = new THREE.QuadraticBezierCurve3(V(x, y - 0.2, z), V(x + lean.x * 0.2, y + h * 0.55, z + lean.z * 0.2), V(x + lean.x, y + h, z + lean.z))
    const trunk = new THREE.Mesh(lumpy(new THREE.TubeGeometry(curve, 14, 0.2, 9), 0.025, 18), ctx.mat.bark)
    trunk.castShadow = trunk.receiveShadow = true
    ctx.scene.add(trunk)
    const top = curve.getPoint(1)
    for (let f = 0; f < 11; f++) fronds.push({ x: top.x, y: top.y, z: top.z, a: (f / 11) * Math.PI * 2 + r() * 0.4, tilt: 0.7 + r() * 0.7 })
    ctx.solids.push({ c: 1, x, z, r: 0.35, y0: y, y1: y + 5 })
  }
  const frondGeo = new THREE.PlaneGeometry(1.1, 3.4, 1, 10)
  frondGeo.translate(0, 1.7, 0)
  {
    const fp = frondGeo.attributes.position
    for (let i = 0; i < fp.count; i++) {
      const y = fp.getY(i)
      fp.setZ(i, -0.11 * y * y)
      fp.setX(i, fp.getX(i) * (1 - (y / 3.4) * 0.6))
    }
    frondGeo.computeVertexNormals()
  }
  inst(frondGeo, palmCard, fronds, (f) => ({ p: V(f.x, f.y, f.z), s: V(1, 1, 1), ry: f.a, rx: f.tilt }))

  // shrubs dotted along roads, ruins and the mountain foot
  const shrubs = pick(ctx.lowPower ? 70 : 160, 18, 95, 0)
  inst(cardCluster(r, 14, 0.7, 0.55), ctx.mat.leafCard, shrubs, (p) => ({ p: V(p.x, p.y + 0.35, p.z), s: V(0.8 + r() * 0.8, 0.55 + r() * 0.4, 0.8 + r() * 0.8), ry: r() * 6 }), { tint: leafTint })

  // weathered boulders
  const rocks = pick(ctx.lowPower ? 60 : 100, 18, 100, 0)
  rocks.forEach((p) => {
    p.s = 0.35 + r() * r() * 2.4
  })
  const rockGeo = worldUV(lumpy(new THREE.IcosahedronGeometry(1, 4), 0.16, 1.6, 3), 1.2)
  const rockMesh = inst(rockGeo, ctx.mat.rock, rocks, (p) => ({ p: V(p.x, p.y + p.s * 0.15, p.z), s: V(p.s * 1.3, p.s * 0.75, p.s), rx: r() * 0.4, ry: r() * 6 }))
  rocks.forEach((p, i) => {
    if (p.s <= 0.9) return
    rockMesh.getMatrixAt(i, m4)
    addMeshSolid(ctx, rockGeo, m4)
  })

  // grass: thin tapered blades, dark at the root, sunlit at the tip, swaying in the wind
  const N = ctx.lowPower ? 8000 : 30000
  const blades = []
  let guard = 0
  while (blades.length < N && guard++ < N * 6) {
    const x = (r() - 0.5) * 200
    const z = (r() - 0.5) * 200
    const rr = Math.hypot(x, z)
    if (rr > 92 || roadness(x, z) > 0.05 || rr < PLAZA_R + 1.5) continue
    if (SITES.some((s) => Math.hypot(x - s.x, z - s.z) < SITE_FLAT[s.id] - 0.5)) continue
    if (Math.hypot(x - LAKE.x, z - LAKE.z) < LAKE.r + 1.5) continue
    const y = ctx.terrainHeight(x, z)
    if (y > 18) continue
    blades.push({ x, y, z })
  }
  const bladeGeo = new THREE.PlaneGeometry(0.032, 1, 1, 4)
  bladeGeo.translate(0, 0.5, 0)
  {
    const bp = bladeGeo.attributes.position
    const cols = new Float32Array(bp.count * 3)
    const root = new THREE.Color('#2f4119')
    const tip = new THREE.Color('#c2b56e')
    const c = new THREE.Color()
    for (let i = 0; i < bp.count; i++) {
      const y = bp.getY(i)
      bp.setX(i, bp.getX(i) * (1 - y * 0.9))
      bp.setZ(i, y * y * 0.16)
      c.copy(root).lerp(tip, Math.pow(y, 0.8))
      cols.set([c.r, c.g, c.b], i * 3)
    }
    bladeGeo.setAttribute('color', new THREE.BufferAttribute(cols, 3))
    const nn = bladeGeo.attributes.normal
    for (let i = 0; i < nn.count; i++) nn.setXYZ(i, 0, 1, 0)
  }
  const grassMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, side: THREE.DoubleSide })
  grassMat.userData.sway = [0.95, 0.14, 1, 1.5]
  const grassMesh = new THREE.InstancedMesh(bladeGeo, grassMat, blades.length)
  blades.forEach((b, i) => {
    const h = 0.18 + r() * r() * 0.42
    q.setFromEuler(e.set((r() - 0.5) * 0.35, r() * 6.28, (r() - 0.5) * 0.35))
    m4.compose(V(b.x, b.y - 0.02, b.z), q, V(0.7 + r() * 0.6, h, 1))
    grassMesh.setMatrixAt(i, m4)
    const dry = fbm(b.x * 0.06, b.z * 0.06)
    grassMesh.setColorAt(i, gc.setRGB(0.85 + dry * 0.35, 0.85 + dry * 0.2, 0.7 + r() * 0.2))
  })
  grassMesh.receiveShadow = true
  ctx.scene.add(grassMesh)
  // blades are sub-pixel in the distance: draw fewer of them the farther away a patch is
  ctx.grass = chunkInstances(grassMesh, 16, (d) => THREE.MathUtils.clamp(1.2 - d / 95, 0.35, 1))

  // wildflowers
  const flowers = blades.filter(() => r() < 0.025)
  const fl = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(0.06, 1), new THREE.MeshStandardMaterial({ roughness: 0.7 }), flowers.length)
  const palette = ['#e8c547', '#e07a6a', '#f4efe6', '#a77ad6', '#e8954a']
  flowers.forEach((b, i) => {
    m4.compose(V(b.x + 0.1, b.y + 0.3 + r() * 0.2, b.z), q.identity(), V(1, 0.6, 1))
    fl.setMatrixAt(i, m4)
    fl.setColorAt(i, gc.set(palette[i % palette.length]))
    ctx.flowers.push({ x: b.x + 0.1, y: b.y + 0.4, z: b.z })
  })
  ctx.scene.add(fl)
  ctx.trees.push(...cyp, ...olives)
}

// distant domed citadels rising out of the haze beyond the mountains
function buildPalaces(ctx) {
  const domeGeo = (R, H) =>
    new THREE.LatheGeometry(
      [
        [R * 0.98, 0],
        [R * 1.12, H * 0.25],
        [R * 1.08, H * 0.45],
        [R * 0.8, H * 0.66],
        [R * 0.42, H * 0.84],
        [R * 0.12, H * 0.96],
        [0.001, H * 1.05],
      ].map(([x, y]) => new THREE.Vector2(x, y)),
      36,
    )
  const place = (deg, dist, scale) => {
    const a = THREE.MathUtils.degToRad(deg)
    const x = Math.sin(a) * dist
    const z = -Math.cos(a) * dist
    let y = Infinity
    for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) y = Math.min(y, ctx.terrainHeight(x + i * 12, z + j * 12))
    const g = new THREE.Group()
    g.position.set(x, y - 2, z)
    g.rotation.y = Math.atan2(-x, -z)
    g.scale.setScalar(scale)
    ctx.scene.add(g)
    const add = (geo, mat, px, py, pz) => {
      const m = new THREE.Mesh(geo, mat)
      m.position.set(px, py, pz)
      m.castShadow = m.receiveShadow = true
      g.add(m)
      return m
    }
    // terraced base and walls
    add(worldUV(new THREE.BoxGeometry(46, 8, 34), 3), ctx.mat.stoneDark, 0, 4, 0)
    add(worldUV(new THREE.BoxGeometry(34, 10, 24), 3), ctx.mat.stone, 0, 13, 0)
    for (const sx of [-1, 1]) add(worldUV(new THREE.BoxGeometry(10, 14, 10), 3), ctx.mat.stone, sx * 15, 15, 4)
    // great dome on a drum
    add(worldUV(new THREE.CylinderGeometry(8.5, 8.5, 6, 36), 3), ctx.mat.stone, 0, 21, 0)
    add(domeGeo(8.5, 18), ctx.mat.smooth, 0, 24, 0)
    add(new THREE.CylinderGeometry(0.25, 0.4, 5, 8), ctx.mat.gold, 0, 44, 0)
    add(new THREE.SphereGeometry(0.9, 16, 12), ctx.mat.gold, 0, 43, 0)
    // side domes
    for (const sx of [-1, 1]) {
      add(domeGeo(4, 9), ctx.mat.smooth, sx * 15, 22, 4)
      add(new THREE.SphereGeometry(0.5, 12, 8), ctx.mat.gold, sx * 15, 31.6, 4)
    }
    // dark pointed arches along the facade
    const archMat = new THREE.MeshStandardMaterial({ color: '#1c130c', roughness: 1 })
    for (let i = -3; i <= 3; i++) {
      const sh = new THREE.Shape()
      sh.moveTo(-1.6, 0)
      sh.lineTo(-1.6, 4)
      sh.quadraticCurveTo(-1.6, 6.2, 0, 7.4)
      sh.quadraticCurveTo(1.6, 6.2, 1.6, 4)
      sh.lineTo(1.6, 0)
      const arch = new THREE.Mesh(new THREE.ShapeGeometry(sh), archMat)
      arch.position.set(i * 4.6, 8.4, 12.05)
      g.add(arch)
    }
    // four minarets
    for (const [mx, mz] of [
      [-21, 15],
      [21, 15],
      [-21, -15],
      [21, -15],
    ]) {
      add(worldUV(new THREE.CylinderGeometry(1.5, 1.9, 34, 20), 3), ctx.mat.stone, mx, 17, mz)
      add(new THREE.CylinderGeometry(2.4, 2.4, 1.2, 20), ctx.mat.stoneDark, mx, 26, mz)
      add(new THREE.CylinderGeometry(1.2, 1.2, 4, 16), ctx.mat.smooth, mx, 36, mz)
      add(domeGeo(1.4, 3.2), ctx.mat.gold, mx, 38, mz)
    }
  }
  place(18, 142, 1.25)
  place(232, 140, 0.9)
}

// broken columns, fallen drums, a ruined wall and a colossal stone head
function buildRuins(ctx, r) {
  const g = makeGroup(ctx, 0, 0, 0)
  const k = kit(ctx, g, 0, 0, 0)
  const clusters = [
    [30, 78],
    [75, 74],
    [160, 76],
    [205, 40],
    [265, 82],
    [335, 76],
    [100, 36],
    [280, 34],
  ]
  for (const [deg, d] of clusters) {
    const a = THREE.MathUtils.degToRad(deg)
    const cx = Math.sin(a) * d
    const cz = -Math.cos(a) * d
    for (let i = 0; i < 4; i++) {
      const x = cx + (r() - 0.5) * 9
      const z = cz + (r() - 0.5) * 9
      if (flatness(x, z) > 0.3) continue
      const y = ctx.terrainHeight(x, z) - 0.2
      const h = 0.8 + r() * 4.5
      k.cyl(x, y, z, 0.48, 0.52, h, ctx.mat.marble, { seg: 12, solidR: 0.62 })
      if (r() < 0.6) {
        const dr = k.mesh(new THREE.Mesh(new THREE.CylinderGeometry(0.48, 0.48, 1.4, 12), ctx.mat.marble))
        const fx = x + (r() - 0.5) * 4
        const fz = z + (r() - 0.5) * 4
        dr.position.set(fx, ctx.terrainHeight(fx, fz) + 0.35, fz)
        dr.rotation.set(Math.PI / 2, 0, r() * 3)
      }
    }
  }

  // ruined wall you can climb via fallen blocks (relic on top)
  {
    const a = THREE.MathUtils.degToRad(92)
    const cx = Math.sin(a) * 80
    const cz = -Math.cos(a) * 80
    const y = ctx.terrainHeight(cx, cz)
    const ry = a
    const wk = kit(ctx, makeGroup(ctx, cx, cz, ry), cx, cz, ry)
    wk.box(0, y - 0.5, 0, 11, 4.4, 1.6, ctx.mat.stoneDark)
    wk.box(-3.6, y + 3.9, 0, 2.6, 1.2, 1.6, ctx.mat.stoneDark)
    // arch opening
    wk.box(3.4, y + 3.9, 0, 3.4, 2, 1.6, ctx.mat.stone)
    const steps = [0.55, 1.1, 1.65, 2.2, 2.8, 3.35]
    steps.forEach((h, i) => wk.box(-4.2 + i * 1.2, y - 0.4, 1.9 + (i % 2) * 0.1, 1.3, h + 0.4, 1.6, ctx.mat.stone, { ry: (r() - 0.5) * 0.3 }))
    const top = wk.W(1.2, 0)
    ctx.relicSpots.push({ x: top.x, z: top.z, y: y + 3.9 + 1.1 })
  }

  // colossal half-buried head of an ancient king
  {
    const a = THREE.MathUtils.degToRad(150)
    const cx = Math.sin(a) * 79
    const cz = -Math.cos(a) * 79
    const y = ctx.terrainHeight(cx, cz)
    const face = Math.atan2(-cx, -cz)
    const hg = makeGroup(ctx, cx, cz, face)
    hg.position.y = y - 2.6
    const hk = kit(ctx, hg, cx, cz, face)
    const head = hk.mesh(new THREE.Mesh(new THREE.SphereGeometry(3.2, 16, 12), ctx.mat.stone))
    head.scale.set(0.95, 1.2, 1)
    head.position.y = 2.6
    head.rotation.z = 0.25
    const nose = hk.mesh(new THREE.Mesh(new THREE.BoxGeometry(0.9, 1.4, 1.2), ctx.mat.stone))
    nose.position.set(0.25, 2.8, 3.05)
    nose.rotation.set(-0.25, 0, 0.25)
    for (const sx of [-1, 1]) {
      const eye = hk.mesh(new THREE.Mesh(new THREE.SphereGeometry(0.42, 10, 8), ctx.mat.dark), false)
      eye.position.set(sx * 1.05 + 0.25, 3.8 + sx * 0.25, 2.75)
      const brow = hk.mesh(new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.35, 0.6), ctx.mat.stoneDark))
      brow.position.set(sx * 1.05 + 0.25, 4.35 + sx * 0.25, 2.75)
      brow.rotation.z = 0.25
    }
    const crown = hk.mesh(new THREE.Mesh(new THREE.CylinderGeometry(2.7, 3.0, 1.3, 12, 1, true), ctx.mat.gold))
    crown.position.set(-0.4, 5.9, 0)
    crown.rotation.z = 0.25
    head.updateWorldMatrix(true, false)
    addMeshSolid(ctx, head.geometry, head.matrixWorld)
    // a boulder beside it to hop up from
    const bx = cx + Math.sin(face + Math.PI / 2) * 4.3
    const bz = cz + Math.cos(face + Math.PI / 2) * 4.3
    const by = ctx.terrainHeight(bx, bz)
    const b = new THREE.Mesh(new THREE.DodecahedronGeometry(1.5, 0), ctx.mat.rock)
    b.position.set(bx, by + 0.2, bz)
    b.castShadow = b.receiveShadow = true
    ctx.scene.add(b)
    b.updateMatrixWorld()
    addMeshSolid(ctx, b.geometry, b.matrixWorld)
    ctx.relicSpots.push({ x: cx, z: cz, y: y + 3.7 + 1.1 })
  }
}

/** What a foot lands on. */
function surfaceAt(ctx, x, z, y) {
  const h = ctx.terrainHeight(x, z)
  if (y > h + 0.07 || roadness(x, z) > 0.5) return 'stone'
  if (Math.hypot(x, z) < PLAZA_R + 5) return 'sand'
  for (const s of SITES) if (Math.hypot(x - s.x, z - s.z) < SITE_FLAT[s.id] + 2) return 'sand'
  if (Math.hypot(x - LAKE.x, z - LAKE.z) < LAKE.r + 8 && h < 0.5) return 'sand'
  return Math.hypot(ctx.terrainHeight(x + 1, z) - h, ctx.terrainHeight(x, z + 1) - h) > 0.8 ? 'stone' : 'grass'
}

/* ================================================================ relics */

function buildRelics(ctx) {
  const spots = [...ctx.relicSpots]
  const extra = [
    [LAKE.x, LAKE.z + 1.4],
    [40, 52],
    [-62, -8],
    [12, -88],
    [70, -40],
    [-20, -30],
    [24, 18],
    [-74, 40],
  ]
  for (const [x, z] of extra) spots.push({ x, z, y: ctx.terrainHeight(x, z) + 1.2 })
  const disc = new THREE.CylinderGeometry(0.42, 0.42, 0.08, 40)
  disc.rotateX(Math.PI / 2)
  const rays = new THREE.TorusGeometry(0.58, 0.05, 4, 12)
  ctx.relics = spots.slice(0, 12).map((s, i) => {
    const g = new THREE.Group()
    g.position.set(s.x, s.y, s.z)
    const d = new THREE.Mesh(disc, ctx.mat.gold)
    const ring = new THREE.Mesh(rays, new THREE.MeshBasicMaterial({ color: glowColor('#ffcf6a', 1.4) }))
    g.add(d, ring)
    d.castShadow = true
    ctx.scene.add(g)
    return { g, x: s.x, y: s.y, z: s.z, taken: false, phase: i * 0.7 }
  })
}

/* ================================================================ entry */

/** `report(fraction)` is called between stages; the work yields so the page never freezes. */
export async function buildWorld(ctx, report = () => {}) {
  const pause = timeSlicer()
  let stage = 0
  const next = () => {
    report(++stage / 17)
    return pause()
  }
  const r = rng(1312)
  ctx.mat = await makeMaterials(pause)
  await next()
  ctx.solids = []
  ctx.interacts = []
  ctx.updaters = ctx.updaters ?? []
  ctx.flames = []
  ctx.templeFlames = {}
  ctx.landmarks = {}
  ctx.altars = {}
  ctx.menhirs = []
  ctx.relicSpots = []
  ctx.flowers = []
  ctx.trees = []
  weather.uCloudMap.value = cloudMap()

  ctx.sky = buildSky(ctx)
  ctx.blossomCluster = cardCluster(rng(9), 20, 0.85, 0.9)
  ctx.blossomMat = new THREE.MeshStandardMaterial({ map: leafCard({ seed: 77, hue: 0.94, sat: 0.55, light: 0.78 }), alphaTest: 0.45, side: THREE.DoubleSide, roughness: 0.8 })
  ctx.blossomMat.userData.sway = [0.24, 0.05, 0, 0]
  await next()
  buildTerrain(ctx)
  await next()
  buildWater(ctx)
  buildPlaza(ctx)
  await next()
  buildRoads(ctx, r)
  await next()
  const builders = { about: buildAbout, experience: buildExperience, projects: buildProjects, hackathons: buildHackathons, skills: buildSkills, contact: buildContact }
  for (const s of SITES) {
    builders[s.id](ctx, s)
    await next()
  }
  buildRuins(ctx, r)
  await next()
  buildVegetation(ctx, r)
  await next()
  buildPalaces(ctx)
  buildRelics(ctx)
  ctx.collider = makeCollider(ctx.solids, ctx.terrainHeight)
  ctx.sites = SITES
  ctx.surfaceAt = (x, z, y) => surfaceAt(ctx, x, z, y)
  // flat, warm stone where doves like to sit
  const court = (id, side) => {
    const s = SITES.find((o) => o.id === id)
    return { x: s.x - s.dir.x * 19 - s.dir.z * side, y: 0.02, z: s.z - s.dir.z * 19 + s.dir.x * side, r: 1.7 }
  }
  ctx.roosts = [{ x: 9.6, y: 0.21, z: 0.4, r: 2.3 }, { x: -9.6, y: 0.21, z: -0.4, r: 2.3 }, court('experience', 5.2), court('skills', -5.2), court('about', 5.2)]
  await next()
  await optimise(ctx, next)
}

/** Fold the finished valley into as few draws as possible. Looks identical; costs far less. */
async function optimise(ctx, next) {
  const { scene } = ctx
  ctx.sky.userData.dynamic = true
  for (const relic of ctx.relics) relic.g.userData.dynamic = true
  ctx.obelisk.runeMat.userData.live = true
  const skip = findAnimated(scene, ctx.updaters)
  batchStatic(scene, { skip, cell: 45 })
  await next()
  // map-wide instance sets (trees, shrubs, stones) become patches the camera and sun can cull
  const wide = []
  scene.traverse((o) => o.isInstancedMesh && o.frustumCulled && !ctx.grass.chunks.includes(o) && wide.push(o))
  for (const mesh of wide) if (mesh.count > 24) chunkInstances(mesh, 45)
  dressAll(scene)
  await next()
}
