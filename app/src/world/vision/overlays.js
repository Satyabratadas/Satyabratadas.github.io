// The parts of Vision Mode that live in the 3D scene: ground segmentation, LiDAR and the
// predicted path. All three read real game data: colliders, ray casts and the drive model.
import * as THREE from 'three'
import { ISLAND_R, PROP_SITES } from '../builders.js'

export const GROUND_CLASSES = [
  ['Drivable', '#14b8a6'],
  ['Path', '#38bdf8'],
  ['Zone', '#a78bfa'],
  ['Obstacle', '#fb923c'],
  ['Edge', '#f43f5e'],
]
const CLASS = Object.fromEntries(GROUND_CLASSES)

/** Class map of the island, painted from the same data the physics and level layout use. */
function classMap(ctx, size) {
  const c = document.createElement('canvas')
  c.width = c.height = size
  const g = c.getContext('2d')
  const k = size / (ISLAND_R * 2)
  g.setTransform(k, 0, 0, k, size / 2, size / 2)
  const disc = (x, z, r, color) => {
    g.fillStyle = color
    g.beginPath()
    g.arc(x, z, r, 0, Math.PI * 2)
    g.fill()
  }
  disc(0, 0, ISLAND_R, CLASS.Edge)
  disc(0, 0, ISLAND_R - 4, CLASS.Drivable)
  g.strokeStyle = CLASS.Path
  g.lineWidth = 3.4
  for (const z of ctx.zones) {
    g.beginPath()
    g.moveTo(0, 0)
    g.lineTo(z.pad.x, z.pad.z)
    g.stroke()
  }
  disc(0, 0, 7.4, CLASS.Path)
  for (const z of ctx.zones) disc(z.pad.x, z.pad.z, 5.9, CLASS.Zone)
  for (const s of PROP_SITES.ramps) {
    g.save()
    g.translate(s.x, s.z)
    g.rotate(THREE.MathUtils.degToRad(s.deg))
    g.fillStyle = CLASS.Path
    g.fillRect(-2.5, -4.5, 5, 9)
    g.restore()
  }
  for (const o of ctx.colliders) disc(o.x, o.z, o.r + 0.35, CLASS.Obstacle)
  const t = new THREE.CanvasTexture(c)
  t.colorSpace = THREE.SRGBColorSpace
  t.flipY = false
  t.anisotropy = 8
  return t
}

export class GroundOverlay {
  constructor(ctx, mapSize) {
    this.uniforms = {
      uMap: { value: classMap(ctx, mapSize) },
      uSize: { value: ISLAND_R * 2 },
      uOrigin: { value: new THREE.Vector2() },
      uReveal: { value: 0 },
      uPulse: { value: -1 },
      uK: { value: 0 },
    }
    const mat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      uniforms: this.uniforms,
      vertexShader: /* glsl */ `
        varying vec2 vW;
        void main() {
          vec4 w = modelMatrix * vec4(position, 1.0);
          vW = w.xz;
          gl_Position = projectionMatrix * viewMatrix * w;
        }`,
      fragmentShader: /* glsl */ `
        varying vec2 vW;
        uniform sampler2D uMap;
        uniform vec2 uOrigin;
        uniform float uSize, uReveal, uPulse, uK;
        void main() {
          vec3 cls = texture2D(uMap, vW / uSize + 0.5).rgb;
          float d = distance(vW, uOrigin);
          // hatching reads as "annotation", not as a new ground texture
          float fw = fwidth(vW.x + vW.y);
          float h = abs(fract((vW.x + vW.y) * 0.9) - 0.5) * 2.0;
          float hatch = mix(smoothstep(0.72 - fw * 1.8, 0.72 + fw * 1.8, h), 0.28, smoothstep(0.2, 0.7, fw));
          float far = 1.0 - smoothstep(38.0, 85.0, d);
          float shown = smoothstep(uReveal, uReveal - 4.0, d);
          float a = (0.13 + hatch * 0.16) * far * shown;
          vec3 c = cls;
          float front = exp(-pow((d - uReveal) * 0.9, 2.0));
          float pulse = uPulse > 0.0 ? exp(-pow((d - uPulse) * 1.1, 2.0)) * (1.0 - uPulse / 60.0) : 0.0;
          float ring = front + pulse * 0.75;
          c = mix(c, vec3(0.55, 1.5, 1.7), clamp(ring, 0.0, 1.0));
          a = max(a, ring * 0.7);
          gl_FragColor = vec4(c, a * uK);
          #include <colorspace_fragment>
        }`,
    })
    this.mesh = new THREE.Mesh(new THREE.CircleGeometry(ISLAND_R - 0.8, 96).rotateX(-Math.PI / 2), mat)
    this.mesh.position.y = 0.09
    this.mesh.renderOrder = 1
  }
}

const CHANNELS = 16
const LIFE = 1.7

/**
 * A spinning 16-channel scanner. Every point is a real ray cast against the physics world, so
 * crates you knock over show up where they landed.
 */
export class Lidar {
  constructor(raysPerSecond, maxRange = 42) {
    this.rate = raysPerSecond
    this.maxRange = maxRange
    this.columns = 0
    this.azimuth = 0
    this.cursor = 0
    this.size = Math.ceil(raysPerSecond * LIFE)
    const pos = new Float32Array(this.size * 3)
    const info = new Float32Array(this.size * 2).fill(-99) // birth time, kind
    this.geo = new THREE.BufferGeometry()
    this.pos = new THREE.BufferAttribute(pos, 3).setUsage(THREE.DynamicDrawUsage)
    this.info = new THREE.BufferAttribute(info, 2).setUsage(THREE.DynamicDrawUsage)
    this.geo.setAttribute('position', this.pos)
    this.geo.setAttribute('info', this.info)
    this.uniforms = { uTime: { value: 0 }, uK: { value: 0 }, uScale: { value: 1 } }
    const mat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: this.uniforms,
      vertexShader: /* glsl */ `
        attribute vec2 info;
        uniform float uTime, uK, uScale;
        varying vec4 vC;
        void main() {
          float age = (uTime - info.x) / ${LIFE.toFixed(1)};
          vec4 mv = modelViewMatrix * vec4(position, 1.0);
          gl_Position = projectionMatrix * mv;
          gl_PointSize = uScale * clamp(46.0 / -mv.z, 1.6, 5.0);
          vec3 low = vec3(0.10, 0.75, 0.85), high = vec3(0.75, 0.45, 1.0);
          vec3 c = info.y > 1.5 ? vec3(1.5, 0.85, 0.2) : info.y > 0.5 ? mix(low, high, clamp(position.y / 6.0, 0.0, 1.0)) * 1.25 : vec3(0.06, 0.38, 0.42);
          float a = age < 0.0 || age > 1.0 ? 0.0 : pow(1.0 - age, 1.5);
          vC = vec4(c * (1.0 + 1.6 * smoothstep(0.08, 0.0, age)), a * uK);
          if (a <= 0.0) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
        }`,
      fragmentShader: /* glsl */ `
        varying vec4 vC;
        void main() {
          float d = length(gl_PointCoord - 0.5);
          gl_FragColor = vec4(vC.rgb, vC.a * smoothstep(0.5, 0.25, d));
        }`,
    })
    this.points = new THREE.Points(this.geo, mat)
    this.points.frustumCulled = false
    this.returns = 0
  }

  update(dt, t, origin, physics) {
    this.uniforms.uTime.value = t
    if (!physics) return
    this.columns += (this.rate / CHANNELS) * dt
    const n = Math.min(Math.floor(this.columns), 24) // a long hitch must not become a longer one
    this.columns = n < 24 ? this.columns - n : 0
    const turn = (Math.PI * 2) / (this.rate / CHANNELS) // one revolution per second
    let hits = 0
    for (let c = 0; c < n; c++) {
      this.azimuth += turn
      for (let ch = 0; ch < CHANNELS; ch++) {
        const el = THREE.MathUtils.degToRad(-15 + ch * 1.75)
        const flat = Math.cos(el)
        const dx = Math.sin(this.azimuth) * flat
        const dy = Math.sin(el)
        const dz = Math.cos(this.azimuth) * flat
        const hit = physics.range(origin, dx, dy, dz, this.maxRange)
        if (!hit) continue
        hits++
        const y = origin.y + dy * hit.distance
        const i = this.cursor
        this.cursor = (this.cursor + 1) % this.size
        this.pos.setXYZ(i, origin.x + dx * hit.distance, y, origin.z + dz * hit.distance)
        this.info.setXY(i, t, hit.dynamic ? 2 : y > 0.08 ? 1 : 0)
      }
    }
    if (dt > 0) this.returns += (hits / dt - this.returns) * (1 - Math.exp(-2 * dt))
    this.pos.needsUpdate = this.info.needsUpdate = true
  }
}

const STEPS = 24

/** The path the car will take if the current input is held, drawn on the ground. */
export class PathRibbon {
  constructor() {
    this.pos = new THREE.BufferAttribute(new Float32Array((STEPS + 1) * 6), 3).setUsage(THREE.DynamicDrawUsage)
    const uv = new Float32Array((STEPS + 1) * 4)
    const index = []
    for (let i = 0; i <= STEPS; i++) {
      uv.set([i / STEPS, -1, i / STEPS, 1], i * 4)
      if (i < STEPS) index.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2)
    }
    const geo = new THREE.BufferGeometry()
    geo.setAttribute('position', this.pos)
    geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2))
    geo.setIndex(index)
    this.uniforms = { uTime: { value: 0 }, uK: { value: 0 }, uRisk: { value: 0 }, uLength: { value: 1 }, uStop: { value: 1 } }
    const mat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      uniforms: this.uniforms,
      vertexShader: /* glsl */ `
        varying vec2 vUv;
        void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
      fragmentShader: /* glsl */ `
        varying vec2 vUv;
        uniform float uTime, uK, uRisk, uLength, uStop;
        void main() {
          if (vUv.x > uStop) discard;
          float side = abs(vUv.y);
          float chev = fract(vUv.x * uLength * 0.42 + side * 0.32 - uTime * 1.6);
          float body = smoothstep(0.0, 0.12, chev) * smoothstep(0.55, 0.3, chev);
          float rail = smoothstep(0.86, 0.93, side);
          vec3 c = mix(vec3(0.15, 1.15, 1.35), vec3(1.7, 0.35, 0.22), uRisk);
          float fade = smoothstep(0.0, 0.06, vUv.x) * (1.0 - smoothstep(uStop * 0.7, uStop, vUv.x) * (1.0 - uRisk));
          gl_FragColor = vec4(c, max(rail * 0.85, body * 0.42) * fade * uK);
        }`,
    })
    this.mesh = new THREE.Mesh(geo, mat)
    this.mesh.frustumCulled = false
    this.mesh.renderOrder = 2
    this.visible = 0
  }

  /**
   * @param path output of predictPath
   * @returns {{ kind: 'contact' | 'edge', t: number } | null} the first problem along the way
   */
  update(dt, t, path, physics) {
    let length = 0
    let stop = 1
    let event = null
    const from = { x: 0, y: 0, z: 0 }
    for (let i = 0; i < path.length; i++) {
      const p = path[i]
      const y = physics?.groundAt(p.x, p.y + 1.6, p.z, 6) ?? p.y
      const lift = Math.max(y, p.y) + 0.14
      const sx = Math.cos(p.heading) * 0.98
      const sz = -Math.sin(p.heading) * 0.98
      this.pos.setXYZ(i * 2, p.x - sx, lift, p.z - sz)
      this.pos.setXYZ(i * 2 + 1, p.x + sx, lift, p.z + sz)
      if (i && !event) {
        const a = path[i - 1]
        const step = Math.hypot(p.x - a.x, p.z - a.z)
        length += step
        if (Math.hypot(p.x, p.z) > ISLAND_R) event = { kind: 'edge', t: p.t }
        else if (physics && step > 0.02) {
          Object.assign(from, { x: a.x, y: lift + 0.75, z: a.z })
          const hit = physics.range(from, (p.x - a.x) / step, 0, (p.z - a.z) / step, step + 1.4)
          // ramps are for driving on; only things that stand up count
          if (hit && !hit.dynamic && !this.#isRamp(p)) event = { kind: 'contact', t: a.t + (p.t - a.t) * Math.min(1, hit.distance / step) }
        }
        if (event) stop = i / STEPS
      }
    }
    this.pos.needsUpdate = true
    const u = this.uniforms
    const ease = 1 - Math.exp(-9 * dt)
    this.visible += ((length > 1.2 ? 1 : 0) - this.visible) * ease
    u.uRisk.value += ((event ? 1 : 0) - u.uRisk.value) * ease
    u.uStop.value = event ? Math.max(0.12, stop) : 1
    u.uLength.value = Math.max(1, length)
    u.uTime.value = t
    return length > 1.2 ? event : null
  }

  #isRamp(p) {
    return PROP_SITES.ramps.some((r) => Math.hypot(p.x - r.x, p.z - r.z) < 5.6)
  }
}
