// Everything alive: birds riding the thermals, doves on the plaza, butterflies over the flowers.
import * as THREE from 'three'
import { CLOUDS, CLOUD_GLSL, SUN_DIR, gustAt, uniformsOf } from './weather.js'
import { Doves } from './flock.js'

const vec3 = (v) => `vec3( ${v.x.toFixed(4)}, ${v.y.toFixed(4)}, ${v.z.toFixed(4)} )`

/** A low-poly bird, one metre across the wings, nose toward +z. `aWing` is the signed reach. */
function birdGeometry() {
  const p = []
  const w = []
  const tri = (...v) => v.forEach(([x, y, z, wing = 0]) => (p.push(x, y, z), w.push(wing)))
  const ring = (z, r, y = 0) => Array.from({ length: 6 }, (_, i) => [Math.cos((i / 6) * 6.283) * r, y + Math.sin((i / 6) * 6.283) * r * 0.9, z])
  const rings = [ring(0.31, 0.004, 0.035), ring(0.255, 0.042, 0.045), ring(0.17, 0.05, 0.035), ring(0.05, 0.085, 0), ring(-0.12, 0.066, 0), ring(-0.25, 0.018, 0.015)]
  for (let r = 0; r < rings.length - 1; r++) {
    for (let i = 0; i < 6; i++) {
      const j = (i + 1) % 6
      tri(rings[r][i], rings[r + 1][i], rings[r][j])
      tri(rings[r][j], rings[r + 1][i], rings[r + 1][j])
    }
  }
  tri([0, 0.015, -0.2], [0.085, 0.015, -0.4], [-0.085, 0.015, -0.4])
  for (const s of [-1, 1]) {
    const v = (x, z) => [s * x, 0.035, z, s * x]
    tri(v(0.03, 0.1), v(0.26, 0.13), v(0.03, -0.1))
    tri(v(0.26, 0.13), v(0.25, -0.09), v(0.03, -0.1))
    tri(v(0.26, 0.13), v(0.5, -0.02), v(0.25, -0.09))
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3))
  g.setAttribute('aWing', new THREE.Float32BufferAttribute(w, 1))
  return g
}

function birdMaterial() {
  return new THREE.ShaderMaterial({
    uniforms: { ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog), ...uniformsOf(...CLOUDS) },
    side: THREE.DoubleSide,
    fog: true,
    vertexShader: `
      #include <fog_pars_vertex>
      attribute float aWing;
      attribute vec4 aPose; // flap, fold, pale, peck
      varying vec3 vWorld;
      varying float vPale, vTip, vAlong;
      void main() {
        vec3 p = position;
        vAlong = position.z;
        float reach = abs( aWing ), s = sign( aWing );
        if ( reach > 0.0 ) {
          // the outer half of the wing trails behind the inner half
          float a = aPose.x * 0.95, b = a - aPose.x * 0.5 + 0.12;
          float inner = min( reach, 0.26 ), outer = max( reach - 0.26, 0.0 );
          vec3 open = vec3( s * ( cos( a ) * inner + cos( b ) * outer ), p.y + sin( a ) * inner + sin( b ) * outer, p.z );
          vec3 shut = vec3( s * ( 0.055 + inner * 0.13 ), 0.055 - reach * 0.05, p.z * 0.55 - reach * 0.62 );
          p = mix( open, shut, aPose.y );
        }
        // pecking tips the whole bird over its feet
        float tip = aPose.w * 0.95;
        p.yz = mat2( cos( tip ), sin( tip ), - sin( tip ), cos( tip ) ) * p.yz;
        vec4 world = modelMatrix * instanceMatrix * vec4( p, 1.0 );
        vWorld = world.xyz;
        vPale = aPose.z;
        vTip = reach * 2.0;
        vec4 mvPosition = viewMatrix * world;
        gl_Position = projectionMatrix * mvPosition;
        #include <fog_vertex>
      }`,
    fragmentShader: `
      #include <fog_pars_fragment>
      varying vec3 vWorld;
      varying float vPale, vTip, vAlong;
      ${CLOUD_GLSL}
      void main() {
        vec3 n = normalize( cross( dFdx( vWorld ), dFdy( vWorld ) ) );
        if ( dot( n, cameraPosition - vWorld ) < 0.0 ) n = - n;
        // doves: pale back, green sheen on the neck, dark wing tips and tail band
        vec3 dove = mix( vec3( 0.74, 0.70, 0.66 ), vec3( 0.26, 0.25, 0.27 ), smoothstep( 0.55, 1.0, vTip ) );
        dove = mix( dove, vec3( 0.20, 0.36, 0.32 ), smoothstep( 0.13, 0.19, vAlong ) * smoothstep( 0.27, 0.22, vAlong ) * step( vTip, 0.01 ) );
        dove = mix( dove, vec3( 0.10 ), smoothstep( -0.34, -0.37, vAlong ) );
        vec3 base = mix( vec3( 0.045, 0.028, 0.02 ), dove, vPale );
        // thin feathers let some light through
        float facing = dot( n, ${vec3(SUN_DIR)} );
        vec3 light = vec3( 1.7, 1.12, 0.62 ) * ( max( facing, 0.0 ) + 0.28 * max( - facing, 0.0 ) * step( 0.01, vTip ) ) * sunlit( vWorld ) + mix( vec3( 0.34, 0.25, 0.17 ), vec3( 0.78, 0.82, 1.0 ), n.y * 0.5 + 0.5 );
        gl_FragColor = vec4( base * light, 1.0 );
        #include <fog_fragment>
      }`,
  })
}

const WINGS = ['#ffb54a', '#f4efe2', '#7fb8ff', '#ff8a5c', '#e7d25a']

function butterflies(count) {
  const p = []
  const side = []
  for (const s of [-1, 1]) {
    for (const [x, z] of [[0, 0.5], [1, 0.5], [0, -0.5], [1, 0.5], [1, -0.5], [0, -0.5]]) {
      p.push(x * s, 0, z)
      side.push(s)
    }
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3))
  g.setAttribute('aSide', new THREE.Float32BufferAttribute(side, 1))
  g.setAttribute('aFlap', new THREE.InstancedBufferAttribute(new Float32Array(count), 1).setUsage(THREE.DynamicDrawUsage))
  const c = new THREE.Color()
  const tint = new THREE.InstancedBufferAttribute(new Float32Array(count * 3), 3)
  for (let i = 0; i < count; i++) tint.setXYZ(i, ...c.set(WINGS[i % WINGS.length]).toArray())
  g.setAttribute('aTint', tint)
  const mesh = new THREE.InstancedMesh(g, new THREE.ShaderMaterial({
    uniforms: { ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog), ...uniformsOf(...CLOUDS) },
    side: THREE.DoubleSide,
    fog: true,
    vertexShader: `
      #include <fog_pars_vertex>
      attribute float aSide, aFlap;
      attribute vec3 aTint;
      varying vec2 vAt;
      varying vec3 vTint, vWorld;
      void main() {
        vAt = vec2( abs( position.x ), position.z );
        vTint = aTint;
        vec3 p = vec3( aSide * cos( aFlap ) * vAt.x, sin( aFlap ) * vAt.x, position.z );
        vec4 world = instanceMatrix * vec4( p, 1.0 );
        vWorld = world.xyz;
        vec4 mvPosition = viewMatrix * world;
        gl_Position = projectionMatrix * mvPosition;
        #include <fog_vertex>
      }`,
    // two rounded wings and a dark rim, cut out of a square
    fragmentShader: `
      #include <fog_pars_fragment>
      varying vec2 vAt;
      varying vec3 vTint, vWorld;
      ${CLOUD_GLSL}
      void main() {
        float fore = length( ( vAt - vec2( 0.46, 0.17 ) ) / vec2( 0.50, 0.31 ) );
        float hind = length( ( vAt - vec2( 0.35, -0.22 ) ) / vec2( 0.38, 0.25 ) );
        float d = min( fore, hind );
        if ( d > 1.0 && vAt.x > 0.05 ) discard;
        vec3 color = mix( vTint, vec3( 0.03, 0.02, 0.02 ), max( smoothstep( 0.74, 0.92, d ), step( vAt.x, 0.05 ) ) );
        color = mix( color, vec3( 0.9 ), 0.7 * ( 1.0 - smoothstep( 0.06, 0.12, length( vAt - vec2( 0.74, 0.2 ) ) ) ) );
        gl_FragColor = vec4( color * ( 0.6 + 1.0 * sunlit( vWorld ) ), 1.0 );
        #include <fog_fragment>
      }`,
  }), count)
  mesh.frustumCulled = false
  return mesh
}

const SOARING = 18
const DOVES = 9
const BUTTERFLIES = 24

export class Wildlife {
  /** `flowers` are [{ x, y, z }]; `roosts` see Doves. `calm` keeps the movement small. */
  constructor({ flowers, roosts, rand, calm = false }) {
    this.calm = calm
    this.rand = rand
    this.flowers = flowers
    this.group = new THREE.Group()
    const count = SOARING + DOVES
    const geo = birdGeometry()
    this.pose = new THREE.InstancedBufferAttribute(new Float32Array(count * 4), 4).setUsage(THREE.DynamicDrawUsage)
    geo.setAttribute('aPose', this.pose)
    this.birds = new THREE.InstancedMesh(geo, birdMaterial(), count)
    this.birds.instanceMatrix.setUsage(THREE.DynamicDrawUsage)
    this.birds.frustumCulled = false
    this.flocks = Array.from({ length: 3 }, () => ({ r: 40 + rand() * 50, h: 34 + rand() * 18, speed: 0.06 + rand() * 0.05, a: rand() * 6 }))
    this.soaring = Array.from({ length: SOARING }, (_, i) => ({ flock: this.flocks[i % 3], x: (rand() - 0.5) * 8, y: (rand() - 0.5) * 3, z: (rand() - 0.5) * 8, seed: rand() * 6.28, phase: rand() * 6 }))
    this.doves = new Doves(DOVES, roosts, rand)
    this.butterflies = butterflies(BUTTERFLIES)
    this.flutter = Array.from({ length: BUTTERFLIES }, () => ({ at: null, x: 0, y: -50, z: 0, seed: rand() * 100, facing: 0, rest: 0 }))
    this.shade = new THREE.InstancedMesh(
      new THREE.CircleGeometry(0.13, 12).rotateX(-Math.PI / 2),
      new THREE.MeshBasicMaterial({ color: '#1c120a', transparent: true, opacity: 0.34, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 }),
      DOVES,
    )
    this.shade.frustumCulled = false
    this.group.add(this.birds, this.butterflies, this.shade)
    this.setAmount(1)
  }

  /** 0..1: how many of the small animals to show. */
  setAmount(k) {
    this.birds.count = SOARING + Math.round(DOVES * Math.min(1, k * 1.4))
    this.shade.count = this.birds.count - SOARING
    this.butterflies.count = Math.round(BUTTERFLIES * k)
  }

  /** Returns the number of doves that just took off (the sound follows it). */
  update(t, dt, hero, speed) {
    this.soaring.forEach((b, i) => {
      const f = b.flock
      const a = f.a + t * f.speed + b.z * 0.008
      const r = f.r + b.x
      // beats come in bursts; between them the bird holds its wings out and sinks a little
      const beating = Math.sin(t * 0.7 + b.seed) > 0.35
      b.phase += dt * (beating ? 11 : 1.2)
      b.flap = (b.flap ?? 0) + ((beating ? 0.75 : 0.1) - (b.flap ?? 0)) * Math.min(1, dt * 3)
      _p.set(Math.cos(a) * r, f.h + b.y + Math.sin(t * 0.5 + b.seed) * 1.6, Math.sin(a) * r)
      _e.set(0, -a, -0.32 + Math.sin(t * 0.4 + b.seed) * 0.15, 'YXZ')
      this.#place(i, 2.2, Math.sin(b.phase) * b.flap + 0.16, 0, 0, 0)
    })
    const left = this.doves.update(dt, t, hero, this.calm ? 0 : speed)
    this.doves.birds.forEach((b, i) => {
      _p.set(b.x, b.y + 0.07 + b.lift, b.z)
      _e.set(-b.pitch, b.facing, b.bank, 'YXZ')
      this.#place(SOARING + i, 0.62, b.flap, b.fold, 1, Math.sin(b.peck * Math.PI))
      const low = b.state === 'fly' ? Math.max(0, 1 - (b.y - this.doves.roosts[this.doves.home].y) / 1.5) : 1
      this.shade.setMatrixAt(i, _m.compose(_p.set(b.x, b.y + 0.012, b.z), _q.setFromEuler(_e.set(0, b.facing, 0)), _s.set(0.75, 1, 1.5).multiplyScalar(low)))
    })
    this.shade.instanceMatrix.needsUpdate = true
    this.birds.instanceMatrix.needsUpdate = true
    this.pose.needsUpdate = true
    this.#butterflies(t, dt, hero)
    return left
  }

  #place(i, scale, flap, fold, pale, peck) {
    this.birds.setMatrixAt(i, _m.compose(_p, _q.setFromEuler(_e), _s.setScalar(scale)))
    this.pose.setXYZW(i, flap, fold, pale, peck)
  }

  #butterflies(t, dt, hero) {
    const flap = this.butterflies.geometry.attributes.aFlap
    for (let i = 0; i < this.butterflies.count; i++) {
      const b = this.flutter[i]
      // each keeps to one flower patch near the visitor, and moves on when left behind
      if (!b.at || Math.hypot(b.at.x - hero.x, b.at.z - hero.z) > 34) {
        b.at = this.#flowerNear(hero)
        if (!b.at) continue
        Object.assign(b, { x: b.at.x, y: b.at.y + 0.6, z: b.at.z })
      }
      b.rest -= dt
      if (b.rest < -9 - (b.seed % 7)) b.rest = 1.5 + (b.seed % 3)
      const resting = b.rest > 0
      const s = t * 0.5 + b.seed
      const wander = this.calm ? 0.5 : 1.7
      const gx = resting ? b.at.x : b.at.x + (Math.sin(s * 1.3) + Math.sin(s * 2.9) * 0.5) * wander
      const gz = resting ? b.at.z : b.at.z + (Math.cos(s * 1.1) + Math.sin(s * 3.3) * 0.5) * wander
      const gy = b.at.y + (resting ? 0.08 : 0.65 + Math.sin(s * 2.2) * 0.35 + Math.abs(Math.sin(t * 7 + b.seed)) * 0.07)
      const dx = gx - b.x
      const dz = gz - b.z
      const k = Math.min(1, dt * 1.8)
      const wind = gustAt(b.x, b.z, t) * dt * 0.3
      b.x += dx * k + wind
      b.y += (gy - b.y) * k
      b.z += dz * k + wind * 0.6
      if (Math.hypot(dx, dz) > 0.08) b.facing = Math.atan2(dx, dz)
      this.butterflies.setMatrixAt(i, _m.compose(_p.set(b.x, b.y, b.z), _q.setFromEuler(_e.set(-0.25, b.facing, 0, 'YXZ')), _s.setScalar(0.085)))
      flap.setX(i, resting ? 1.2 + Math.sin(t * 1.5 + b.seed) * 0.25 : 0.35 + Math.sin(t * 21 + b.seed * 9) * 0.95)
    }
    flap.needsUpdate = true
    this.butterflies.instanceMatrix.needsUpdate = true
  }

  #flowerNear(hero) {
    for (let i = 0; i < 40; i++) {
      const c = this.flowers[Math.floor(this.rand() * this.flowers.length)]
      if (!c) return null
      const d = Math.hypot(c.x - hero.x, c.z - hero.z)
      if (d > 5 && d < 27) return c
    }
    return null
  }
}

const _p = new THREE.Vector3()
const _s = new THREE.Vector3()
const _q = new THREE.Quaternion()
const _e = new THREE.Euler()
const _m = new THREE.Matrix4()
