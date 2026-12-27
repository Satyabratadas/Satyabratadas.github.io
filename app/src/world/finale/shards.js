// The twelve collected shards on their last journey: up from where they lay, into a neural network
// high over the island, and on into the initials.
import * as THREE from 'three'
import { clamp, smoothstep } from '../../shared/motion.js'
import { glow } from '../builders.js'
import { initials, network } from './shape.js'

const LIFT = 15 // metres each shard climbs inside its pillar

export class Constellation {
  /** `sites` are the places the shards were found at. */
  constructor(sites, height) {
    this.sites = sites
    this.group = new THREE.Group()
    this.group.position.y = height
    this.group.userData.dynamic = true
    this.net = network()
    this.letters = initials(this.net)
    this.uniforms = { uTime: { value: 0 }, uDraw: { value: 0 }, uMorph: { value: 0 }, uGlow: { value: 1 } }
    this.nodes = new THREE.InstancedMesh(new THREE.OctahedronGeometry(0.45, 0), new THREE.MeshBasicMaterial({ color: '#fff' }), sites.length)
    sites.forEach((_, i) => this.nodes.setColorAt(i, glow(i % 2 ? '#22d3ee' : '#e879f9', 2.2)))
    this.links = new THREE.Mesh(this.#edges(), new THREE.ShaderMaterial({
      uniforms: this.uniforms,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      vertexShader: `
        attribute vec4 aNet, aLetter; // both ends, as [x, y, x, y]
        attribute vec2 aWhen; // when it is drawn, and when it moves on
        uniform float uDraw, uMorph;
        varying vec2 vAt;
        varying vec3 vMix;
        void main() {
          float m = smoothstep( 0.0, 1.0, clamp( uMorph * 1.6 - aWhen.y * 0.6, 0.0, 1.0 ) );
          float drawn = clamp( uDraw * 3.0 - aWhen.x, 0.0, 1.0 );
          // they swing through the depth of the picture on the way, not straight through each other
          float out_ = sin( m * 3.14159 ) * ( aWhen.y - 0.5 ) * 11.0;
          vec3 a = vec3( mix( aNet.xy, aLetter.xy, m ), out_ );
          vec3 b = vec3( mix( aNet.zw, aLetter.zw, m ), out_ );
          b = mix( a, b, drawn );
          vec4 va = modelViewMatrix * vec4( a, 1.0 );
          vec4 vb = modelViewMatrix * vec4( b, 1.0 );
          vec4 seen = mix( va, vb, position.x );
          vec2 dir = normalize( vb.xy - va.xy + vec2( 1e-5, 0.0 ) );
          float wide = max( mix( 0.16, 0.62, m ), - seen.z * mix( 0.004, 0.009, m ) );
          seen.xy += vec2( - dir.y, dir.x ) * position.y * wide + dir * ( position.x * 2.0 - 1.0 ) * wide * 0.3 * m;
          vAt = vec2( position.x, position.y );
          vMix = vec3( m, drawn, ( mix( a.x, b.x, position.x ) + 9.0 ) / 18.0 );
          gl_Position = projectionMatrix * seen;
        }`,
      fragmentShader: `
        uniform float uTime, uGlow;
        varying vec2 vAt;
        varying vec3 vMix;
        void main() {
          if ( vMix.y <= 0.0 ) discard;
          float across = vAt.y * vAt.y;
          float line = exp( - across * mix( 7.0, 11.0, vMix.x ) ) * ( 1.0 - across );
          // signals run through the network from its first layer to its last
          float run = fract( uTime * 0.75 ) * 1.25;
          float signal = exp( - pow( ( vAt.x - run ) * 5.0, 2.0 ) ) * ( 1.0 - vMix.x );
          vec3 ink = mix( vec3( 0.04, 0.62, 1.0 ), vec3( 0.95, 0.20, 0.92 ), clamp( vMix.z, 0.0, 1.0 ) );
          float core = exp( - across * 60.0 ) * vMix.x;
          gl_FragColor = vec4( ( ink * ( 0.55 + 0.85 * vMix.x + 3.0 * signal ) + ink * core * 1.1 ) * line * uGlow, 1.0 );
        }`,
    }))
    this.nodes.frustumCulled = this.links.frustumCulled = false
    this.group.add(this.nodes, this.links)
  }

  #edges() {
    const { nodes, edges } = this.net
    const geometry = new THREE.InstancedBufferGeometry()
    geometry.setAttribute('position', new THREE.Float32BufferAttribute([0, -1, 0, 1, -1, 0, 1, 1, 0, 0, 1, 0], 3))
    geometry.setIndex([0, 1, 2, 0, 2, 3])
    geometry.instanceCount = edges.length
    const left = Math.min(...nodes.map((n) => n[0]))
    const layer = (i) => Math.round((nodes[i][0] - left) / 4.5)
    const fill = (size, of) => new THREE.InstancedBufferAttribute(new Float32Array(edges.flatMap(of)), size)
    geometry.setAttribute('aNet', fill(4, ([a, b]) => [...nodes[a], ...nodes[b]]))
    geometry.setAttribute('aLetter', fill(4, (_, i) => this.letters.edges[i].flat()))
    geometry.setAttribute('aWhen', fill(2, ([a], i) => [layer(a), ((i * 7) % edges.length) / edges.length]))
    return geometry
  }

  /**
   * Place everything. `rise` lifts the shards in their pillars, `gather` brings them together,
   * `draw` connects them, `morph` turns the network into the initials; all run 0 to 1.
   */
  pose({ rise, gather, draw, morph }, time) {
    this.group.updateMatrixWorld()
    this.uniforms.uDraw.value = draw
    this.uniforms.uMorph.value = morph
    this.uniforms.uTime.value = time
    this.links.visible = draw > 0
    this.sites.forEach((site, i) => {
      _from.set(site.x, 1.3 + LIFT * rise + Math.sin(time * 2 + i) * 0.2, site.z)
      this.group.worldToLocal(_from)
      const own = smoothstep(0, 1, clamp(gather * 1.5 - (i / this.sites.length) * 0.5, 0, 1))
      const letter = smoothstep(0, 1, clamp(morph * 1.4 - (i / this.sites.length) * 0.4, 0, 1))
      const [nx, ny] = this.net.nodes[i]
      const [lx, ly] = this.letters.nodes[i]
      _to.set(nx + (lx - nx) * letter, ny + (ly - ny) * letter, 0)
      _at.lerpVectors(_from, _to, own)
      // they come in on a curve, turning around the island on the way
      const turn = (1 - own) * own * 2.4
      _at.set(_at.x * Math.cos(turn) - _at.z * Math.sin(turn), _at.y, _at.x * Math.sin(turn) + _at.z * Math.cos(turn))
      const size = (1 + Math.min(1, rise * 2) * 0.7 + own * 0.35) * (1 - letter * 0.62)
      _turn.setFromEuler(_euler.set(0, time * 2 + i, 0))
      this.nodes.setMatrixAt(i, _m.compose(_at, _turn, _size.setScalar(rise > 0 ? size : 0)))
    })
    this.nodes.instanceMatrix.needsUpdate = true
  }

  /** Where shard `i` is right now, in the world. */
  where(i, out) {
    this.nodes.getMatrixAt(i, _m)
    return this.group.localToWorld(out.setFromMatrixPosition(_m))
  }
}

const _from = new THREE.Vector3()
const _to = new THREE.Vector3()
const _at = new THREE.Vector3()
const _size = new THREE.Vector3()
const _turn = new THREE.Quaternion()
const _euler = new THREE.Euler()
const _m = new THREE.Matrix4()
