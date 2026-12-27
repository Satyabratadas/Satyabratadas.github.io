// A pillar of light at every place a shard was found. They all share one beat.
import * as THREE from 'three'

const HEIGHT = 70

export class Pillars {
  constructor(sites) {
    this.uniforms = { uTime: { value: 0 }, uRise: { value: 0 }, uLevel: { value: 0 }, uBeat: { value: 0 } }
    const beam = new THREE.CylinderGeometry(1.05, 1.05, HEIGHT, 20, 1, true).translate(0, HEIGHT / 2, 0)
    const wave = new THREE.RingGeometry(0, 6, 40).rotateX(-Math.PI / 2).translate(0, 0.12, 0)
    this.group = new THREE.Group()
    this.group.userData.dynamic = true
    this.group.visible = false
    for (const [geometry, fragmentShader] of [[beam, BEAM], [wave, WAVE]]) {
      const mesh = new THREE.InstancedMesh(geometry, new THREE.ShaderMaterial({
        uniforms: this.uniforms,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        vertexShader: `
          varying vec3 vAt, vSeen, vOut, vInk;
          void main() {
            vAt = position;
            vInk = instanceColor;
            vec4 seen = modelViewMatrix * instanceMatrix * vec4( position, 1.0 );
            vSeen = seen.xyz;
            vOut = normalMatrix * normal;
            gl_Position = projectionMatrix * seen;
          }`,
        fragmentShader,
      }), sites.length)
      sites.forEach((s, i) => {
        mesh.setMatrixAt(i, _m.makeTranslation(s.x, 0, s.z))
        mesh.setColorAt(i, _c.set(i % 2 ? '#22d3ee' : '#e879f9'))
      })
      mesh.frustumCulled = false
      this.group.add(mesh)
    }
  }

  /** `rise` and `level` run 0 to 1; `beat` is 1 on the beat and fades until the next. */
  set(rise, level, beat, time) {
    this.group.visible = level > 0.002
    Object.entries({ uRise: rise, uLevel: level, uBeat: beat, uTime: time }).forEach(([k, v]) => (this.uniforms[k].value = v))
  }
}

const HEAD = 'uniform float uTime, uRise, uLevel, uBeat;\nvarying vec3 vAt, vSeen, vOut, vInk;\n'
const BEAM = `${HEAD}
  void main() {
    float top = uRise * ${HEIGHT.toFixed(1)};
    if ( vAt.y > top ) discard;
    float through = pow( abs( dot( normalize( vSeen ), normalize( vOut ) ) ), 2.2 );
    float rings = 0.72 + 0.28 * sin( vAt.y * 1.4 - uTime * 9.0 );
    float tip = exp( - ( top - vAt.y ) * 0.35 ) * step( uRise, 0.999 );
    float fade = pow( 1.0 - vAt.y / ${HEIGHT.toFixed(1)}, 1.5 );
    gl_FragColor = vec4( ( vInk * rings * ( 0.75 + 1.5 * uBeat ) * fade + vec3( 1.0 ) * tip * 1.6 ) * through * uLevel, 1.0 );
  }`
const WAVE = `${HEAD}
  void main() {
    float r = length( vAt.xz ) / 6.0;
    float ring = exp( - pow( ( r - ( 1.0 - uBeat ) ) * 11.0, 2.0 ) ) * uBeat * ( 1.0 - r );
    gl_FragColor = vec4( vInk * ( ring * 3.2 + exp( - r * 8.0 ) * 1.2 ) * uLevel * min( 1.0, uRise * 6.0 ), 1.0 );
  }`

const _m = new THREE.Matrix4()
const _c = new THREE.Color()
