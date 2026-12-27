// Building blocks shared by every hologram: one hologram material (so a demo compiles one shader,
// not ten), text labels, tubes and rings, and a single place that frees all of it.
import * as THREE from 'three'
import { glow } from '../builders.js'

const DISPLAY = '"Bricolage Grotesque", Inter, system-ui, sans-serif'

/** Chart colours that stay apart for colour-blind viewers on the dark stage (checked with a validator). */
export const TONE = { a: '#0891b2', b: '#db2777', good: '#22c55e', warn: '#f59e0b', bad: '#ef4444', ink: '#dbe4f3', dim: '#8fa0ba' }

const VERTEX = /* glsl */ `
  varying vec3 vN, vV, vC;
  varying float vY;
  uniform vec3 uColor;
  void main() {
    vec4 p = vec4(position, 1.0);
    vec3 n = normal;
    vC = uColor;
    #ifdef USE_INSTANCING
      p = instanceMatrix * p;
      n = mat3(instanceMatrix) * n;
    #endif
    #ifdef USE_INSTANCING_COLOR
      vC *= instanceColor;
    #endif
    vec4 w = modelMatrix * p;
    vec4 v = viewMatrix * w;
    vY = w.y;
    vN = normalize(normalMatrix * n);
    vV = normalize(-v.xyz);
    gl_Position = projectionMatrix * v;
  }`

const FRAGMENT = /* glsl */ `
  varying vec3 vN, vV, vC;
  varying float vY;
  uniform float uTime, uOpacity, uRim, uScan;
  void main() {
    vec3 n = normalize(vN) * (gl_FrontFacing ? 1.0 : -1.0);
    float rim = pow(1.0 - clamp(dot(n, normalize(vV)), 0.0, 1.0), 2.2);
    float lit = 0.42 + 0.5 * max(dot(n, normalize(vec3(0.35, 0.8, 0.5))), 0.0);
    float scan = 1.0 - uScan * (0.5 + 0.5 * sin(vY * 26.0 - uTime * 2.4));
    gl_FragColor = vec4(vC * (lit + rim * uRim) * scan, uOpacity * (uOpacity < 1.0 ? 0.55 + 0.45 * rim : 1.0));
  }`

export class Kit {
  constructor({ reduced = false, detail = 1, narrow = false } = {}) {
    this.narrow = narrow // an upright phone: fewer pixels across, so larger letters and shorter names
    this.reduced = reduced
    this.detail = detail // 1 = high, 0.4 = low: only thins out decoration, never data
    this.root = new THREE.Group()
    this.time = { value: 0 }
    this.refresh = () => {}
  }

  /** A group shown only while its step is active. */
  stage() {
    const g = new THREE.Group()
    g.visible = false
    this.root.add(g)
    return g
  }

  /** Lit hologram surface. Below opacity 1 it is see-through and glows at the edges. */
  holo(hex, { k = 1, opacity = 1, rim = 0.9, scan = 0.1, side = THREE.FrontSide } = {}) {
    return new THREE.ShaderMaterial({
      vertexShader: VERTEX,
      fragmentShader: FRAGMENT,
      uniforms: { uColor: { value: glow(hex, k) }, uTime: this.time, uOpacity: { value: opacity }, uRim: { value: rim }, uScan: { value: scan } },
      transparent: opacity < 1,
      depthWrite: opacity >= 1,
      blending: opacity < 1 ? THREE.AdditiveBlending : THREE.NormalBlending,
      side,
    })
  }

  /** Plain glowing colour, for lines and small marks. */
  flat(hex, { k = 1, opacity = 1, side = THREE.FrontSide } = {}) {
    return new THREE.MeshBasicMaterial({ color: glow(hex, k), transparent: opacity < 1, opacity, depthWrite: opacity >= 1, side })
  }

  mesh(geometry, material, parent = this.root) {
    const m = new THREE.Mesh(geometry, material)
    parent.add(m)
    return m
  }

  instances(geometry, material, count, parent = this.root, color = '#ffffff') {
    const m = new THREE.InstancedMesh(geometry, material, count)
    const white = new THREE.Color(color)
    for (let i = 0; i < count; i++) m.setColorAt(i, white)
    m.frustumCulled = false
    parent.add(m)
    return m
  }

  /** A tube through points, straight between them: data is never rounded off into a curve. */
  tube(points, radius, material, parent = this.root, perSegment = 4) {
    const path = new THREE.CurvePath()
    for (let i = 1; i < points.length; i++) path.add(new THREE.LineCurve3(points[i - 1], points[i]))
    return this.mesh(new THREE.TubeGeometry(path, (points.length - 1) * perSegment, radius, 6), material, parent)
  }

  /** Thin segments in one draw call. `points` holds pairs. */
  lines(points, hex, { opacity = 0.5, k = 1 } = {}, parent = this.root) {
    const l = new THREE.LineSegments(
      new THREE.BufferGeometry().setFromPoints(points),
      new THREE.LineBasicMaterial({ color: glow(hex, k), transparent: true, opacity, depthWrite: false }),
    )
    parent.add(l)
    return l
  }

  /** Text that always faces the viewer. Call set() to change it. `size` is the line height in world units. */
  label(text, { size = 0.42, color = TONE.ink, weight = 700, align = 'center', plate = false } = {}, parent = this.root) {
    const canvas = document.createElement('canvas')
    const g = canvas.getContext('2d')
    const texture = new THREE.CanvasTexture(canvas)
    texture.colorSpace = THREE.SRGBColorSpace
    texture.anisotropy = 4
    const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: texture, transparent: true, depthWrite: false, depthTest: false }))
    sprite.renderOrder = 5
    sprite.center.x = { left: 0, center: 0.5, right: 1 }[align]
    const PX = 48
    sprite.set = (next, tint = color) => {
      const key = `${next}|${tint}`
      if (sprite.key === key) return sprite
      sprite.key = key
      const rows = String(next).split('\n')
      const font = (i) => `${i ? 500 : weight} ${i ? PX * 0.78 : PX}px ${DISPLAY}`
      const pad = plate ? 26 : 8
      let width = 0
      rows.forEach((r, i) => {
        g.font = font(i)
        width = Math.max(width, g.measureText(r).width)
      })
      const w = Math.ceil(width + pad * 2)
      const h = Math.ceil(rows.length * PX * 1.24 + pad * 1.2)
      if (canvas.width !== w || canvas.height !== h) {
        texture.dispose() // the GPU copy has a fixed size
        canvas.width = w
        canvas.height = h
      } else g.clearRect(0, 0, w, h)
      if (plate) {
        g.fillStyle = 'rgba(7, 11, 28, 0.92)'
        g.strokeStyle = tint
        g.lineWidth = 3
        g.beginPath()
        g.roundRect(3, 3, w - 6, h - 6, 16)
        g.fill()
        g.stroke()
      }
      g.textBaseline = 'middle'
      g.textAlign = align
      rows.forEach((r, i) => {
        g.font = font(i)
        g.fillStyle = i ? TONE.dim : plate ? TONE.ink : tint
        g.fillText(r, { left: pad, center: w / 2, right: w - pad }[align], pad * 0.6 + PX * 1.24 * (i + 0.5))
      })
      texture.needsUpdate = true
      const k = (this.narrow ? 1.35 : 1) * size
      sprite.scale.set((w / PX) * k, (h / PX) * k, 1)
      return sprite
    }
    parent.add(sprite)
    return sprite.set(text)
  }

  /** A flat panel with something drawn on it. draw(g, w, h) paints; call redraw() to repaint. */
  board(w, h, pixels, draw, parent = this.root) {
    const canvas = document.createElement('canvas')
    canvas.width = Math.round(w * pixels)
    canvas.height = Math.round(h * pixels)
    const g = canvas.getContext('2d')
    const texture = new THREE.CanvasTexture(canvas)
    texture.colorSpace = THREE.SRGBColorSpace
    texture.anisotropy = 8
    const mesh = this.mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: texture, transparent: true, side: THREE.DoubleSide }), parent)
    mesh.redraw = () => {
      g.clearRect(0, 0, canvas.width, canvas.height)
      draw(g, canvas.width, canvas.height)
      texture.needsUpdate = true
    }
    mesh.redraw()
    return mesh
  }

  /** Text lying on the floor, read from the front. `turn` rotates it a quarter, for column names. */
  floorText(text, { width = 1.7, height = 0.5, align = 'left', turn = false } = {}, parent = this.root) {
    const mesh = this.board(width, height, 90, (g, w, h) => {
      g.font = `600 ${h * 0.68}px ${DISPLAY}`
      g.fillStyle = TONE.ink
      g.textBaseline = 'middle'
      g.textAlign = align
      g.fillText(text, { left: 2, right: w - 2, center: w / 2 }[align], h / 2, w - 4)
    }, parent)
    mesh.rotation.set(-Math.PI / 2, 0, turn ? -Math.PI / 2 : 0)
    mesh.material.depthWrite = false
    return mesh
  }

  /** Frees every geometry, material and texture under the root, and the instance buffers. */
  dispose() {
    const done = new Set()
    const free = (r) => {
      if (!r?.dispose || done.has(r)) return
      done.add(r)
      r.dispose()
    }
    this.root.traverse((o) => {
      if (!o.isSprite) free(o.geometry) // all sprites, the island's too, share one
      for (const m of [].concat(o.material ?? [])) {
        for (const v of Object.values(m)) if (v?.isTexture) free(v)
        free(m)
      }
      if (o.isInstancedMesh) free(o)
    })
    this.root.removeFromParent()
    this.root.clear()
    return done.size
  }
}

/** The projector every hologram stands on: rings, spokes and a soft light cone, drawn by one shader. */
export function projector(kit, accent) {
  const material = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    uniforms: { uColor: { value: new THREE.Color(accent) }, uTime: kit.time, uCalm: { value: kit.reduced ? 1 : 0 } },
    vertexShader: /* glsl */ `
      varying vec2 vP;
      void main() {
        vP = position.xy;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }`,
    fragmentShader: /* glsl */ `
      varying vec2 vP;
      uniform vec3 uColor;
      uniform float uTime, uCalm;
      float line(float v, float w) {
        float d = abs(fract(v - 0.5) - 0.5) / fwidth(v);
        return 1.0 - smoothstep(w, w + 1.0, d);
      }
      void main() {
        float r = length(vP);
        if (r > 1.0) discard;
        float edge = 1.0 - smoothstep(0.0, 2.5, abs(r - 0.965) / fwidth(r));
        float rings = line(r * 8.0, 0.4) * 0.22;
        float spokes = line(atan(vP.y, vP.x) / 6.28318 * 24.0, 0.4) * 0.12 * smoothstep(0.12, 0.3, r);
        float sweep = (1.0 - uCalm) * 0.18 * pow(fract((atan(vP.y, vP.x) / 6.28318) - uTime * 0.05), 14.0);
        float a = edge * 0.9 + (rings + spokes + sweep) * (1.0 - r * 0.6) + 0.05 * (1.0 - r);
        gl_FragColor = vec4(uColor * 1.4, a);
      }`,
  })
  const floor = kit.mesh(new THREE.CircleGeometry(1, 96), material)
  floor.rotation.x = -Math.PI / 2
  floor.position.y = -0.02
  // a low wall of light around the rim
  const wall = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    uniforms: { uColor: { value: new THREE.Color(accent) } },
    vertexShader: 'varying float vH; void main() { vH = position.z; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: 'varying float vH; uniform vec3 uColor; void main() { gl_FragColor = vec4(uColor, 0.13 * pow(clamp(1.0 - vH, 0.0, 1.0), 2.5)); }',
  })
  const rim = kit.mesh(new THREE.CylinderGeometry(1, 1, 1, 72, 1, true).translate(0, 0.5, 0).rotateX(Math.PI / 2), wall, floor)
  rim.scale.set(0.965, 0.965, 0.7)
  return floor
}
