// Golden light that leaps from temple to temple, high over the valley. One mesh for all six arcs.
import * as THREE from 'three'
import { SITES } from '../world.js'

const SEGMENTS = 56
const LIFT = 15

export class Arcs {
  /** `flames` are the temples' fires by site id. */
  constructor(flames) {
    this.ends = SITES.map((s) => flames[s.id].group.getWorldPosition(new THREE.Vector3()).add(UP))
    /** How far the light has run along each arc; past 1 its tail follows. */
    this.head = SITES.map(() => 0)
    const n = SITES.length * (SEGMENTS + 1) * 2
    const [position, along, mark] = [new Float32Array(n * 3), new Float32Array(n * 3), new Float32Array(n * 3)]
    const index = []
    let v = 0
    SITES.forEach((_, arc) => {
      for (let i = 0; i <= SEGMENTS; i++) {
        const k = i / SEGMENTS
        this.point(arc, k, _p)
        this.point(arc, k + 0.004, _q).sub(this.point(arc, k - 0.004, _r)).normalize()
        for (const side of [-1, 1]) {
          _p.toArray(position, v * 3)
          _q.toArray(along, v * 3)
          mark.set([arc, k, side], v * 3)
          v++
        }
        if (i < SEGMENTS) index.push(v - 2, v - 1, v, v, v - 1, v + 1)
      }
    })
    const geometry = new THREE.BufferGeometry()
    geometry.setAttribute('position', new THREE.BufferAttribute(position, 3))
    geometry.setAttribute('aAlong', new THREE.BufferAttribute(along, 3))
    geometry.setAttribute('aMark', new THREE.BufferAttribute(mark, 3))
    geometry.setIndex(index)
    this.mesh = new THREE.Mesh(geometry, new THREE.ShaderMaterial({
      uniforms: { uHead: { value: this.head } },
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      vertexShader: `
        attribute vec3 aAlong, aMark;
        uniform float uHead[ ${SITES.length} ];
        varying vec3 vRun; // the light's lead over this point, side, how far along
        void main() {
          vec4 seen = viewMatrix * vec4( position, 1.0 );
          vec3 across = normalize( cross( mat3( viewMatrix ) * aAlong, seen.xyz ) );
          seen.xyz += across * aMark.z * max( 0.6, - seen.z * 0.016 ); // never thinner than a few pixels
          vRun = vec3( uHead[ int( aMark.x + 0.5 ) ] - aMark.y, aMark.z, aMark.y );
          gl_Position = projectionMatrix * seen;
        }`,
      fragmentShader: `
        varying vec3 vRun;
        void main() {
          if ( vRun.x < 0.0 ) discard;
          float tail = exp( - vRun.x * 2.6 );
          float tip = exp( - vRun.x * 34.0 );
          float line = exp( - vRun.y * vRun.y * mix( 60.0, 9.0, tip ) ) + 0.16 * exp( - vRun.y * vRun.y * 5.0 );
          vec3 gold = mix( vec3( 1.0, 0.46, 0.10 ), vec3( 1.0, 0.86, 0.58 ), tip );
          gl_FragColor = vec4( gold * line * ( tail * 6.5 + tip * 14.0 ) * ( 1.0 - vRun.y * vRun.y ), 1.0 );
        }`,
    }))
    this.mesh.frustumCulled = false
    this.mesh.visible = false
  }

  /** The point `k` of the way from temple `arc` to the next one. */
  point(arc, k, out) {
    out.lerpVectors(this.ends[arc], this.ends[(arc + 1) % this.ends.length], k)
    out.y += LIFT * 4 * k * (1 - k)
    return out
  }
}

const UP = new THREE.Vector3(0, 0.8, 0)
const _p = new THREE.Vector3()
const _q = new THREE.Vector3()
const _r = new THREE.Vector3()
