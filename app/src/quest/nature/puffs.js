// Soft particles that catch the sunlight: running dust, stone dust, mist and spray. Each one is
// written once and then flies on the GPU, so a cloud of them costs one draw and no work per frame.
import * as THREE from 'three'
import { CLOUDS, CLOUD_GLSL, GUSTS, GUST_GLSL, uniformsOf } from './weather.js'

const FIELDS = { position: 3, aVelocity: 3, aLife: 2, aSize: 2, aTint: 4, aForce: 2 }

function puffTexture() {
  const c = document.createElement('canvas')
  c.width = c.height = 64
  const g = c.getContext('2d')
  let s = 5
  const r = () => (s = (s * 16807) % 2147483647) / 2147483647
  for (let i = 0; i < 26; i++) {
    const a = r() * Math.PI * 2
    const d = Math.sqrt(r()) * 15
    const x = 32 + Math.cos(a) * d
    const y = 32 + Math.sin(a) * d
    const size = 8 + r() * 9
    const grd = g.createRadialGradient(x, y, 0, x, y, size)
    grd.addColorStop(0, 'rgba(255,255,255,0.22)')
    grd.addColorStop(1, 'rgba(255,255,255,0)')
    g.fillStyle = grd
    g.fillRect(0, 0, 64, 64)
  }
  return new THREE.CanvasTexture(c)
}

export class Puffs {
  constructor(max = 420) {
    this.max = max
    this.cursor = 0
    this.density = 1
    const geo = new THREE.BufferGeometry()
    for (const [name, size] of Object.entries(FIELDS)) {
      const a = new THREE.BufferAttribute(new Float32Array(max * size), size)
      a.setUsage(THREE.DynamicDrawUsage)
      geo.setAttribute(name, a)
    }
    geo.attributes.aLife.array.fill(-1)
    this.scale = { value: 500 }
    this.mesh = new THREE.Points(geo, new THREE.ShaderMaterial({
      uniforms: { ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog), ...uniformsOf(...GUSTS, ...CLOUDS), uScale: this.scale, uPuff: { value: puffTexture() } },
      vertexShader: `
        #include <fog_pars_vertex>
        attribute vec3 aVelocity;
        attribute vec2 aLife, aSize, aForce;
        attribute vec4 aTint;
        uniform float uScale;
        varying vec4 vTint;
        varying float vTurn;
        ${GUST_GLSL}
        ${CLOUD_GLSL}
        void main() {
          float age = uTime - aLife.x;
          float k = age / max( aLife.y, 0.001 );
          if ( aLife.x < 0.0 || k < 0.0 || k >= 1.0 ) { gl_Position = vec4( 2.0, 2.0, 2.0, 1.0 ); gl_PointSize = 0.0; return; }
          // air drag, gravity and the wind all have a closed form, so nothing is simulated on the CPU
          vec3 p = position + aVelocity * ( 1.0 - exp( - age * 2.4 ) ) / 2.4;
          p.y -= 0.5 * aForce.x * age * age;
          p.xz += WIND * aForce.y * age * age * ( 0.25 + gustAt( position.xz ) );
          vec4 mvPosition = viewMatrix * vec4( p, 1.0 );
          gl_Position = projectionMatrix * mvPosition;
          gl_PointSize = min( mix( aSize.x, aSize.y, sqrt( k ) ) * uScale / max( - mvPosition.z, 0.4 ), 420.0 );
          float fade = min( k * 9.0, 1.0 ) * pow( 1.0 - k, 1.4 ) * smoothstep( 0.4, 1.6, - mvPosition.z );
          vTint = vec4( aTint.rgb * ( 0.35 + 0.9 * sunlit( p ) ), aTint.a * fade );
          vTurn = aLife.x * 17.0 + age * 0.35;
          #include <fog_vertex>
        }`,
      fragmentShader: `
        #include <fog_pars_fragment>
        uniform sampler2D uPuff;
        varying vec4 vTint;
        varying float vTurn;
        void main() {
          vec2 q = gl_PointCoord - 0.5;
          float s = sin( vTurn ), c = cos( vTurn );
          float a = texture2D( uPuff, mat2( c, - s, s, c ) * q + 0.5 ).a * vTint.a * ( 1.0 - smoothstep( 0.32, 0.5, length( q ) ) );
          if ( a < 0.004 ) discard;
          gl_FragColor = vec4( vTint.rgb, a );
          #include <fog_fragment>
        }`,
      transparent: true,
      depthWrite: false,
      fog: true,
    }))
    this.mesh.frustumCulled = false
    this.mesh.renderOrder = 3
  }

  /** size: [start, end] in metres. force: [gravity, wind]. */
  emit(p, v, { color, alpha = 0.4, life = 1.2, size = [0.2, 0.9], force = [0, 0.4] }) {
    const i = this.cursor
    this.cursor = (this.cursor + 1) % this.max
    const values = { position: [p.x, p.y, p.z], aVelocity: [v.x, v.y, v.z], aLife: [this.now ?? 0, life], aSize: size, aTint: [color.r, color.g, color.b, alpha], aForce: force }
    for (const [name, n] of Object.entries(FIELDS)) {
      const a = this.mesh.geometry.attributes[name]
      a.array.set(values[name], i * n)
      a.addUpdateRange(i * n, n)
      a.needsUpdate = true
    }
  }

  update(t) {
    this.now = t
  }

  /** Points are sized in pixels: `height` is the drawing buffer's, `fov` the camera's in degrees. */
  setScale(height, fov) {
    this.scale.value = height / (2 * Math.tan(THREE.MathUtils.degToRad(fov) / 2))
  }
}
