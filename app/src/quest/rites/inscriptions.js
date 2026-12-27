// The carvings themselves: dark cuts in the stone until a temple's flame wakes, then gold that
// runs from sign to sign and out along the road. One mesh, one draw, for the whole valley.
import * as THREE from 'three'
import { SITES } from '../world.js'
import { clamp, damp } from '../../shared/motion.js'
import { weather } from '../nature/weather.js'
import { buildBands } from './bands.js'
import { glyphStrip } from './glyphs.js'

export class Inscriptions {
  constructor({ ctx, calm, fog }) {
    const { geometry, roads } = buildBands(ctx)
    /** World points down each road, for the energy to follow. */
    this.roads = roads
    this.calm = calm
    /** Per temple: how much of its carvings, and of its road, is lit (0 to 1). */
    this.fill = SITES.map(() => 0)
    this.road = SITES.map(() => 0)
    this.uniforms = {
      uTime: weather.uTime,
      uStrip: { value: glyphStrip() },
      uFill: { value: this.fill },
      uRoad: { value: this.road },
      uBreath: { value: calm ? 0 : 1 },
      uCircuit: weather.uCircuit,
      uFog: { value: new THREE.Vector2(fog.near, fog.far) },
    }
    this.mesh = new THREE.Mesh(geometry, new THREE.ShaderMaterial({
      uniforms: this.uniforms,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
      // premultiplied: the same pixel can darken the stone and glow on top of it
      blending: THREE.CustomBlending,
      blendSrc: THREE.OneFactor,
      blendDst: THREE.OneMinusSrcAlphaFactor,
      vertexShader: `
        attribute vec3 aMark;
        uniform float uFill[ ${SITES.length} ];
        uniform float uRoad[ ${SITES.length} ];
        varying vec2 vUv;
        varying vec4 vRite; // how far the light has come, where this point is, road or carving, temple
        varying vec3 vAt;
        varying float vDepth;
        void main() {
          vUv = uv;
          int site = int( aMark.x + 0.5 );
          vRite = vec4( aMark.z > 0.5 ? uRoad[ site ] : uFill[ site ], aMark.y, aMark.z, aMark.x );
          vAt = position;
          vec4 seen = viewMatrix * vec4( position, 1.0 );
          vDepth = - seen.z;
          gl_Position = projectionMatrix * seen;
        }`,
      fragmentShader: `
        uniform sampler2D uStrip;
        uniform float uTime, uBreath, uCircuit;
        uniform vec2 uFog;
        varying vec2 vUv;
        varying vec4 vRite;
        varying vec3 vAt;
        varying float vDepth;
        void main() {
          vec3 strip = texture2D( uStrip, vUv ).rgb;
          float road = vRite.z;
          // on roads only every fourth stone carries a sign
          float sign = mix( 1.0, step( 0.75, fract( vUv.x * 4.0 ) ), road );
          float rim = 1.0 - smoothstep( 0.012, 0.045, abs( abs( vUv.y - 0.5 ) - 0.44 ) );
          float carve = max( strip.r * sign, rim * 0.8 );
          float halo = max( strip.b * sign, exp( - abs( abs( vUv.y - 0.5 ) - 0.44 ) * 22.0 ) * 0.5 );

          float ahead = vRite.x * 1.06 - vRite.y;
          float lit = smoothstep( 0.0, 0.03, ahead ) * step( 0.0001, vRite.x );
          float front = lit * exp( - max( ahead, 0.0 ) * mix( 16.0, 26.0, road ) ) * step( vRite.x, 0.995 );
          // afterwards a slow pulse keeps leaving the temple for the obelisk
          float beat = fract( uTime * 0.11 + vRite.w * 0.31 ) * 1.5;
          float pulse = lit * uBreath * exp( - pow( ( beat - vRite.y ) * 14.0, 2.0 ) ) * road;

          // the quest's last act: signs give way to circuits, in a wave from the obelisk
          float wave = uCircuit - length( vAt.xz );
          float circuit = smoothstep( 0.0, 5.0, wave );
          float edge = exp( - wave * wave * 0.03 ) * step( 0.001, uCircuit );
          carve = mix( carve, max( strip.g, rim * 0.6 ), circuit );
          halo = mix( halo, rim * 0.3, circuit );

          vec3 gold = mix( vec3( 1.0, 0.50, 0.13 ), vec3( 1.0, 0.80, 0.46 ), clamp( front + pulse * 0.6, 0.0, 1.0 ) );
          vec3 neon = mix( vec3( 0.10, 0.78, 1.0 ), vec3( 0.62, 0.42, 1.0 ), 0.5 + 0.5 * sin( vAt.x * 0.13 + vAt.z * 0.17 ) );
          vec3 ink = mix( gold, neon, circuit );
          float glow = ( carve * 2.1 + halo * 0.42 ) * lit;
          glow *= 1.0 + 4.5 * front + 1.6 * pulse + 3.0 * edge;
          glow += ( 0.9 * front + 0.5 * edge ) * smoothstep( 0.5, 0.2, abs( vUv.y - 0.5 ) );

          // lit lines cover the stone rather than add to it, or they would bleach on sunlit walls
          float shade = mix( carve * 0.5, min( carve * 0.92 + halo * 0.3, 0.95 ), lit );
          float air = 1.0 - smoothstep( uFog.x, uFog.y, vDepth );
          gl_FragColor = vec4( vec3( 0.10, 0.07, 0.045 ) * shade * ( 1.0 - lit ) + ink * glow, shade ) * air;
        }`,
    }))
    this.mesh.frustumCulled = false
    this.mesh.renderOrder = 1
  }

  /** A temple whose flame was lit on an earlier visit. */
  restore(site) {
    this.fill[site] = this.road[site] = 1
  }

  forget() {
    this.fill.fill(0)
    this.road.fill(0)
  }

  /** The point `k` (0 to 1) of the way down a temple's road. */
  along(id, k, out) {
    const { points, at } = this.roads[id]
    let i = 1
    while (i < at.length - 1 && at[i] < k) i++
    return out.copy(points[i - 1]).lerp(points[i], clamp((k - at[i - 1]) / Math.max(at[i] - at[i - 1], 1e-4), 0, 1))
  }

  /** A random carved point that the light is passing right now, or null. */
  atFront(site, k, out) {
    const { position, aMark } = this.mesh.geometry.attributes
    for (let tries = 0; tries < 24; tries++) {
      const i = Math.floor(Math.random() * position.count)
      if (aMark.getX(i) !== site || aMark.getZ(i) > 0.5 || Math.abs(aMark.getY(i) - k) > 0.12) continue
      return out.fromBufferAttribute(position, i)
    }
    return null
  }

  /** Ease a value toward full, whatever happened to the sequence that started it. */
  settle(site, dt) {
    this.fill[site] = damp(this.fill[site], 1, 3, dt)
    this.road[site] = damp(this.road[site], 1, 3, dt)
  }
}
