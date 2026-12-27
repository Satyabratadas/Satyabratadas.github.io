// Dust and pollen in the air around the visitor. Positions are worked out on the GPU from the wind's
// drift, so thousands cost one draw call and nothing per frame on the CPU.
import * as THREE from 'three'
import { CLOUDS, CLOUD_GLSL, SUN_DIR, uniformsOf } from './weather.js'

export class Motes {
  constructor(count, rand) {
    this.count = count
    const geo = new THREE.BufferGeometry()
    const cube = new Float32Array(count * 3)
    const kind = new Float32Array(count * 2)
    for (let i = 0; i < count; i++) {
      cube.set([rand(), rand(), rand()], i * 3)
      kind.set([rand(), rand() < 0.2 ? 1 : 0], i * 2) // one in five is pollen
    }
    geo.setAttribute('position', new THREE.BufferAttribute(cube, 3))
    geo.setAttribute('aKind', new THREE.BufferAttribute(kind, 2))
    this.scale = { value: 500 }
    this.mesh = new THREE.Points(geo, new THREE.ShaderMaterial({
      uniforms: { ...uniformsOf('uTime', 'uDrift', ...CLOUDS), uScale: this.scale },
      vertexShader: `
        attribute vec2 aKind;
        uniform float uTime, uScale;
        uniform vec2 uDrift;
        varying vec4 vTint;
        varying float vSoft;
        ${CLOUD_GLSL}
        void main() {
          const vec3 box = vec3( 44.0, 13.0, 44.0 );
          vec3 p = position * box;
          float s = aKind.x * 40.0;
          p.xz += uDrift * ( 0.5 + aKind.x );
          p += vec3( sin( uTime * 0.37 + s ), sin( uTime * 0.23 + s * 1.7 ), cos( uTime * 0.31 + s ) ) * 0.8;
          // the same few hundred specks wrap around the camera wherever it goes
          vec3 middle = cameraPosition + vec3( 0.0, 2.5, 0.0 );
          vec3 rel = mod( p - middle + box * 0.5, box ) - box * 0.5;
          vec3 world = middle + rel;
          vec4 mv = viewMatrix * vec4( world, 1.0 );
          gl_Position = projectionMatrix * mv;
          float size = mix( 0.020 + 0.030 * aKind.x, 0.06, aKind.y );
          gl_PointSize = clamp( size * uScale / max( - mv.z, 0.1 ), 1.0, 26.0 );
          vec3 q = abs( rel ) / box;
          float edge = smoothstep( 0.5, 0.36, max( q.x, q.z ) ) * smoothstep( 0.5, 0.4, q.y ) * smoothstep( 0.6, 2.2, - mv.z );
          float facing = dot( normalize( rel ), vec3( ${SUN_DIR.x.toFixed(4)}, ${SUN_DIR.y.toFixed(4)}, ${SUN_DIR.z.toFixed(4)} ) ) * 0.5 + 0.5;
          float glow = 0.5 + 2.6 * pow( max( facing, 0.0 ), 5.0 );
          float twinkle = 0.65 + 0.35 * sin( uTime * ( 1.0 + aKind.x * 2.0 ) + s );
          vTint = vec4( mix( vec3( 1.0, 0.74, 0.40 ), vec3( 1.0, 0.93, 0.78 ), aKind.y ) * glow * ( 0.25 + 0.75 * sunlit( world ) ), edge * mix( twinkle * 0.8, 0.75, aKind.y ) );
          vSoft = aKind.y;
        }`,
      fragmentShader: `
        varying vec4 vTint;
        varying float vSoft;
        void main() {
          float d = length( gl_PointCoord - 0.5 ) * 2.0;
          float a = mix( pow( max( 1.0 - d, 0.0 ), 1.6 ), smoothstep( 1.0, 0.25, d ) * 0.7, vSoft ) * vTint.a;
          if ( a < 0.01 ) discard;
          gl_FragColor = vec4( vTint.rgb * a, 1.0 );
        }`,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    }))
    this.mesh.frustumCulled = false
  }

  setAmount(k) {
    this.mesh.geometry.setDrawRange(0, Math.round(this.count * k))
  }

  setScale(height, fov) {
    this.scale.value = height / (2 * Math.tan(THREE.MathUtils.degToRad(fov) / 2))
  }
}
