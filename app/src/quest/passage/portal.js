// The way to the other world: fourteen carved stones that climb out of the plaza and lock into a
// ring, and a window inside it. What shows in the window is not a picture: every pixel follows its
// own line of sight onto a small drawing of the neon island, so it shifts as the visitor moves.
import * as THREE from 'three'
import { SITES, glowColor } from '../world.js'
import { worldUV } from '../textures.js'
import { weather } from '../nature/weather.js'
import { clamp } from '../../shared/motion.js'

export const OPENING = 2.3
const OUTER = 3.15
const DEPTH = 0.72
const STONES = 14
const FLOOR = 0.2
const BEARING = (30 * Math.PI) / 180 // between the roads to the first two temples
const DISTANCE = 12.4

/** Where the portal stands: `x`, `z`, the height of its centre, and the way it faces. */
export const PLACE = {
  x: Math.sin(BEARING) * DISTANCE,
  y: FLOOR + 2.2,
  z: -Math.cos(BEARING) * DISTANCE,
  rot: Math.atan2(-Math.sin(BEARING), Math.cos(BEARING)),
}

const settle = (k) => 1 - (1 - k) ** 3 * Math.cos(k * 4.4) // arrives, leans past, comes to rest

export class Portal {
  /** `strip` is the valley's script from glyphs.js. */
  constructor({ mat, strip, calm }) {
    this.group = new THREE.Group()
    this.group.position.set(PLACE.x, PLACE.y, PLACE.z)
    this.group.rotation.y = PLACE.rot
    this.group.visible = false
    this.group.userData.dynamic = true
    this.uniforms = {
      uTime: weather.uTime,
      uNoise: weather.uCloudMap,
      uOpen: { value: 0 },
      uFlash: { value: 0 },
      uCalm: { value: calm ? 1 : 0 },
      uEye: { value: new THREE.Vector3() },
      uBeams: { value: SITES.map((s) => new THREE.Color(s.color)) },
    }
    this.#stones(mat)
    this.#signs(strip)
    this.#window()
    /** One of the valley's pooled lights shines from here while the portal is open. */
    this.light = { x: 0, y: PLACE.y - 0.4, z: 0, level: 0, color: new THREE.Color('#7f7dff') }
    this.group.updateMatrixWorld()
    const front = new THREE.Vector3(0, 0, 1.5).applyMatrix4(this.group.matrixWorld)
    Object.assign(this.light, { x: front.x, z: front.z })
    /** The foot of the ring on either side; `y1` drops below ground while there is no portal. */
    this.solids = [-1, 1].map((side) => {
      const p = new THREE.Vector3(side * 2.72, 0, 0).applyMatrix4(this.group.matrixWorld)
      return { c: 1, x: p.x, z: p.z, r: 0.45, y0: 0, y1: -9 }
    })
  }

  #stones(mat) {
    const half = Math.PI / STONES - 0.012
    const shape = new THREE.Shape()
    shape.absarc(0, 0, OUTER, -half, half, false)
    shape.absarc(0, 0, OPENING, half, -half, true)
    const one = new THREE.ExtrudeGeometry(shape, { depth: DEPTH - 0.12, bevelThickness: 0.06, bevelSize: 0.05, bevelSegments: 2, curveSegments: 5 })
    one.translate(0, 0, -(DEPTH - 0.12) / 2)
    this.stones = new THREE.InstancedMesh(worldUV(one, 2), mat.smooth, STONES)
    this.stones.castShadow = this.stones.receiveShadow = true
    this.stones.frustumCulled = false
    this.group.add(this.stones)
  }

  #signs(strip) {
    const quads = []
    const uv = []
    const order = []
    const middle = (OPENING + OUTER) / 2
    for (let i = 0; i < STONES; i++) {
      const a = Math.PI / 2 + ((i + 0.5) / STONES) * Math.PI * 2
      for (const face of [1, -1]) {
        const at = (u, v) => {
          const across = (u - 0.5) * 0.56 * face
          const out = middle + (v - 0.5) * 0.56
          quads.push(Math.cos(a) * out + Math.sin(a) * across, Math.sin(a) * out - Math.cos(a) * across, face * (DEPTH / 2 + 0.012))
          uv.push((i + u) / 16, v)
          order.push(i / STONES)
        }
        for (const [u, v] of [[0, 0], [1, 0], [1, 1], [0, 0], [1, 1], [0, 1]]) at(u, v)
      }
    }
    const geometry = new THREE.BufferGeometry()
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(quads, 3))
    geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
    geometry.setAttribute('aOrder', new THREE.Float32BufferAttribute(order, 1))
    this.marks = new THREE.Mesh(geometry, new THREE.ShaderMaterial({
      uniforms: { uTime: weather.uTime, uStrip: { value: strip }, uLit: (this.lit = { value: 0 }) },
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      vertexShader: `
        attribute float aOrder;
        varying vec2 vUv;
        varying float vOrder;
        void main() {
          vUv = uv;
          vOrder = aOrder;
          gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 );
        }`,
      fragmentShader: `
        uniform sampler2D uStrip;
        uniform float uTime, uLit;
        varying vec2 vUv;
        varying float vOrder;
        void main() {
          vec3 strip = texture2D( uStrip, vUv ).rgb;
          float lit = smoothstep( 0.0, 0.12, uLit * 1.12 - vOrder );
          float turn = pow( 0.5 + 0.5 * cos( ( vOrder - uTime * 0.07 ) * 6.2832 ), 8.0 );
          vec3 ink = mix( vec3( 1.0, 0.62, 0.22 ), vec3( 0.32, 0.80, 1.0 ), turn );
          gl_FragColor = vec4( ink * ( strip.r * ( 2.2 + 4.0 * turn ) + strip.b * 0.5 ) * lit, 1.0 );
        }`,
    }))
    this.group.add(this.marks)
  }

  #window() {
    this.rim = new THREE.Mesh(new THREE.TorusGeometry(OPENING + 0.02, 0.055, 8, 72), new THREE.MeshBasicMaterial({ color: '#000' }))
    this.pane = new THREE.Mesh(new THREE.CircleGeometry(OPENING + 0.03, 72), new THREE.ShaderMaterial({
      uniforms: this.uniforms,
      side: THREE.DoubleSide,
      vertexShader: `
        varying vec3 vAt;
        void main() {
          vAt = position;
          gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 );
        }`,
      fragmentShader: `
        uniform float uTime, uOpen, uFlash, uCalm;
        uniform vec3 uEye;
        uniform vec3 uBeams[ ${SITES.length} ];
        uniform sampler2D uNoise;
        varying vec3 vAt;
        const float SEA = - 7.5; // the island floats lower than the window, and some way behind it
        const vec2 ISLE = vec2( 0.0, 58.0 );

        float hash( vec3 p ) { return fract( sin( dot( p, vec3( 127.1, 311.7, 74.7 ) ) ) * 43758.5453 ); }

        vec3 island( vec3 from, vec3 ray ) {
          float up = clamp( ray.y, - 1.0, 1.0 );
          vec3 sky = mix( vec3( 0.20, 0.07, 0.46 ), vec3( 0.012, 0.015, 0.09 ), smoothstep( - 0.10, 0.34, up ) );
          sky += vec3( 0.62, 0.14, 0.62 ) * exp( - abs( up + 0.05 ) * 15.0 );
          vec3 cell = ray * 90.0;
          float star = hash( floor( cell ) );
          sky += step( 0.985, star ) * smoothstep( 0.34, 0.0, length( fract( cell ) - 0.5 ) ) * 5.0 * smoothstep( 0.0, 0.2, up );
          vec3 col = sky;
          if ( ray.y < - 0.002 ) {
            float t = ( SEA - from.y ) / ray.y;
            vec2 at = from.xz + ray.xz * t - ISLE;
            float r = length( at );
            float far = exp( - t * 0.012 );
            vec2 g = abs( fract( at * 0.32 ) - 0.5 );
            vec2 wide = fwidth( at * 0.32 );
            vec2 lines = ( 1.0 - smoothstep( wide * 0.6, wide * 1.8 + 0.03, 0.5 - g ) ) * ( 1.0 - smoothstep( 0.2, 0.6, wide ) );
            vec3 ground = vec3( 0.035, 0.05, 0.13 ) + vec3( 0.10, 0.55, 0.95 ) * max( lines.x, lines.y ) * 0.9;
            for ( int i = 0; i < ${SITES.length}; i ++ ) {
              float a = float( i ) * ${(Math.PI / 3).toFixed(5)};
              ground += uBeams[ i ] * 2.2 * exp( - length( at - vec2( sin( a ), cos( a ) ) * 17.0 ) * 0.55 );
            }
            vec3 below = mix( vec3( 0.05, 0.03, 0.16 ), sky, 1.0 - far );
            float shore = 1.0 - smoothstep( 27.0, 27.3 + fwidth( r ), r );
            col = mix( below, ground, shore );
            col += vec3( 0.20, 1.5, 2.2 ) * exp( - abs( r - 27.0 ) * 1.6 ) * 2.0;
          }
          float flat_ = length( ray.xz );
          vec2 dir = ray.xz / flat_;
          for ( int i = 0; i < ${SITES.length}; i ++ ) {
            float a = float( i ) * ${(Math.PI / 3).toFixed(5)};
            vec2 to = ISLE + vec2( sin( a ), cos( a ) ) * 17.0 - from.xz;
            float along = dot( to, dir );
            float off = abs( to.x * dir.y - to.y * dir.x );
            float y = from.y + ray.y * along / flat_;
            col += uBeams[ i ] * ( exp( - off * off * 5.0 ) * 6.0 + exp( - off * 1.1 ) * 0.38 ) * smoothstep( SEA - 0.3, SEA + 0.2, y ) * exp( - ( y - SEA ) * 0.045 );
          }
          return col;
        }

        void main() {
          float r = length( vAt.xy ) / ${OPENING.toFixed(2)};
          float a = atan( vAt.y, vAt.x );
          float move = uTime * ( 1.0 - uCalm * 0.85 );
          float ruffle = texture2D( uNoise, vec2( a * 0.4775, r * 0.35 - move * 0.05 ) ).g - 0.5;
          float edge = uOpen * 1.05 + ruffle * 0.5 * uOpen * ( 1.05 - uOpen );
          if ( r > edge || uOpen <= 0.0 ) discard;
          // a gentler parallax than a real window's keeps the island in view from the side as well
          vec3 ray = normalize( vAt - uEye * vec3( 0.35, 0.55, 1.0 ) );
          ray = vec3( ray.xy, abs( ray.z ) );
          // the air near the rim turns, and bends what is behind it
          float near = smoothstep( 0.45, 1.0, r / edge );
          float swirl = texture2D( uNoise, vec2( a * 0.3183 + r * 1.3 - move * 0.06, r * 0.7 - move * 0.09 ) ).g;
          ray = normalize( ray + vec3( - vAt.y, vAt.x, 0.0 ) * near * ( swirl - 0.35 ) * 0.22 );
          vec3 col = island( vAt, ray );
          vec3 rim = mix( vec3( 0.25, 0.85, 1.0 ), vec3( 0.78, 0.35, 1.0 ), 0.5 + 0.5 * sin( a * 2.0 + move * 0.7 ) );
          col += rim * ( near * near * near * smoothstep( 0.36, 0.72, swirl ) * 3.2 + exp( - ( edge - r ) * 26.0 ) * 6.0 );
          col += vec3( 0.8, 0.9, 1.0 ) * uFlash * ( 9.0 * exp( - r * 2.0 ) + 2.0 );
          gl_FragColor = vec4( col * 1.7, 1.0 );
        }`,
    }))
    this.group.add(this.rim, this.pane)
  }

  /** Put the stones where they are `k` (0 to 1) of the way through the climb. */
  rise(k) {
    this.group.visible = k > 0
    for (let i = 0; i < STONES; i++) {
      // the lowest stones lock first, then both sides climb to the keystone
      const a = Math.PI / 2 + ((i + 0.5) / STONES) * Math.PI * 2
      const start = ((Math.sin(a) + 1) / 2) * 0.5
      const own = settle(clamp((k - start) / 0.5, 0, 1))
      _m.makeRotationZ(a - (1 - own) * 1.9).setPosition(0, (own - 1) * 7.5, 0)
      this.stones.setMatrixAt(i, _m)
    }
    this.stones.instanceMatrix.needsUpdate = true
    for (const s of this.solids) s.y1 = k > 0.5 ? 5 : -9
  }

  /** `signs`, `open` and `flash` run 0 to 1. */
  shine(signs, open, flash) {
    this.lit.value = signs
    this.uniforms.uOpen.value = open
    this.uniforms.uFlash.value = flash
    this.pane.visible = this.rim.visible = open > 0
    this.marks.visible = signs > 0
    this.rim.material.color.copy(RIM).multiplyScalar(open * (1 + flash * 2))
    this.light.level = open * (16 + flash * 40)
  }

  /** 1 when the way is fully open. */
  get open() {
    return this.group.visible ? this.uniforms.uOpen.value : 0
  }

  /** The window shows what this camera would see through it. */
  look(camera) {
    if (!this.group.visible) return
    this.group.worldToLocal(this.uniforms.uEye.value.copy(camera.position))
  }

  /** Whether somebody standing at `p` is in the opening. */
  holds(p) {
    if (this.open < 0.9) return false
    this.group.worldToLocal(_v.copy(p))
    return Math.abs(_v.z) < 0.55 && Math.abs(_v.x) < 2.1 && _v.y < 1.5
  }
}

const RIM = glowColor('#8fd8ff', 1.4)
const _m = new THREE.Matrix4()
const _v = new THREE.Vector3()
