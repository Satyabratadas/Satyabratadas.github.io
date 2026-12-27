// Footprints: dry ones pressed into sand and grass, dark wet ones on stone after a swim.
import * as THREE from 'three'

const MAX = 56
export const LASTS = { sand: 34, grass: 13, wet: 11 }
const STRENGTH = { sand: 0.52, grass: 0.34, wet: 0.55 }

export class Footprints {
  constructor(uTime) {
    const geo = new THREE.PlaneGeometry(0.15, 0.32).rotateX(-Math.PI / 2)
    this.info = new THREE.InstancedBufferAttribute(new Float32Array(MAX * 4), 4) // born, lasts, strength, mirrored
    this.info.array.fill(-999)
    geo.setAttribute('aInfo', this.info)
    this.mesh = new THREE.InstancedMesh(geo, new THREE.ShaderMaterial({
      uniforms: { uTime },
      vertexShader: `
        attribute vec4 aInfo;
        uniform float uTime;
        varying vec2 vUv;
        varying float vAlpha;
        void main() {
          float k = ( uTime - aInfo.x ) / aInfo.y;
          vAlpha = k < 0.0 || k > 1.0 ? 0.0 : aInfo.z * ( 1.0 - k * k );
          vUv = vec2( ( uv.x - 0.5 ) * aInfo.w + 0.5, uv.y );
          gl_Position = projectionMatrix * viewMatrix * instanceMatrix * vec4( vAlpha > 0.0 ? position : vec3( 0.0 ), 1.0 );
        }`,
      fragmentShader: `
        varying vec2 vUv;
        varying float vAlpha;
        float oval( vec2 c, vec2 r ) { return 1.0 - smoothstep( 0.72, 1.0, length( ( vUv - c ) / r ) ); }
        void main() {
          float a = max( oval( vec2( 0.47, 0.34 ), vec2( 0.40, 0.32 ) ), oval( vec2( 0.52, 0.80 ), vec2( 0.31, 0.19 ) ) );
          a = max( a, oval( vec2( 0.54, 0.58 ), vec2( 0.24, 0.24 ) ) ) * vAlpha;
          if ( a < 0.01 ) discard;
          gl_FragColor = vec4( 0.035, 0.022, 0.012, a );
        }`,
      transparent: true,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -6,
    }), MAX)
    this.mesh.frustumCulled = false
    this.mesh.renderOrder = 1
    this.next = 0
  }

  /** `side` is 1 for the left foot, -1 for the right. `strength` 0..1 fades wet feet as they dry. */
  press(p, normal, facing, side, kind, t, strength = 1) {
    _q.setFromUnitVectors(_up, normal)
    _turn.setFromAxisAngle(_up, facing)
    _m.compose(p, _q.multiply(_turn), _one)
    this.mesh.setMatrixAt(this.next, _m)
    this.info.setXYZW(this.next, t, LASTS[kind], STRENGTH[kind] * strength, side)
    this.mesh.instanceMatrix.needsUpdate = true
    this.info.needsUpdate = true
    this.next = (this.next + 1) % MAX
  }
}

const _up = new THREE.Vector3(0, 1, 0)
const _one = new THREE.Vector3(1, 1, 1)
const _q = new THREE.Quaternion()
const _turn = new THREE.Quaternion()
const _m = new THREE.Matrix4()
