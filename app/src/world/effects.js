// Everything the rover leaves behind or stirs up. All pools are fixed-size and allocated once;
// amounts are per second or per metre, never per frame.
import * as THREE from 'three'
import { Rate, smoothstep } from '../shared/motion.js'

/**
 * Strips on the ground behind the wheels (light trails, skid marks). A ring buffer of quads:
 * each remembers when it was laid and the shader fades it by age, so nothing is moved or freed.
 */
class Strips {
  constructor(scene, { quads, lanes, life, step, fragment, additive, order }) {
    this.quads = quads
    this.step = step
    this.life = life
    this.cursor = 0
    this.lastAt = -Infinity
    this.lanes = Array.from({ length: lanes }, () => ({ on: false, x: 0, z: 0, edge: new Float32Array(6), k: 0, t: 0, heat: 0 }))
    this.pos = new THREE.BufferAttribute(new Float32Array(quads * 12), 3).setUsage(THREE.DynamicDrawUsage)
    this.info = new THREE.BufferAttribute(new Float32Array(quads * 16).fill(-1e3), 4).setUsage(THREE.DynamicDrawUsage) // laid at, strength, side, heat
    const index = new Uint16Array(quads * 6)
    for (let i = 0; i < quads; i++) index.set([0, 1, 2, 1, 3, 2].map((k) => i * 4 + k), i * 6)
    const geo = new THREE.BufferGeometry()
    geo.setAttribute('position', this.pos)
    geo.setAttribute('info', this.info)
    geo.setIndex(new THREE.BufferAttribute(index, 1))
    this.uniforms = { uTime: { value: 0 }, uLife: { value: life } }
    this.mesh = new THREE.Mesh(
      geo,
      new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        side: THREE.DoubleSide,
        blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending,
        uniforms: this.uniforms,
        vertexShader: /* glsl */ `
          attribute vec4 info;
          uniform float uTime, uLife;
          varying vec3 vI;
          varying float vAge;
          void main() {
            vI = info.yzw;
            vAge = (uTime - info.x) / uLife;
            gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
            if (vAge > 1.02) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
          }`,
        fragmentShader: `varying vec3 vI;\nvarying float vAge;\nvoid main() {\n  float strength = vI.x, side = abs(vI.y), heat = vI.z, age = clamp(vAge, 0.0, 1.0);\n${fragment}\n}`,
      }),
    )
    this.mesh.frustumCulled = false
    this.mesh.renderOrder = order
    this.mesh.userData.dynamic = true
    scene.add(this.mesh)
  }

  /** Extend a lane to this wheel position. (rx, rz) points to the wheel's right. */
  lay(lane, x, y, z, rx, rz, half, strength, heat, t) {
    const l = this.lanes[lane]
    if (l.on && Math.hypot(x - l.x, z - l.z) < this.step) return
    const e = [x - rx * half, y, z - rz * half, x + rx * half, y, z + rz * half]
    // a jump in position is a teleport or respawn, not driving
    if (l.on && Math.hypot(x - l.x, z - l.z) < 4) {
      const q = this.cursor
      this.cursor = (q + 1) % this.quads
      this.pos.array.set(l.edge, q * 12)
      this.pos.array.set(e, q * 12 + 6)
      this.info.array.set([l.t, l.k, -1, l.heat, l.t, l.k, 1, l.heat, t, strength, -1, heat, t, strength, 1, heat], q * 16)
      this.pos.addUpdateRange(q * 12, 12)
      this.info.addUpdateRange(q * 16, 16)
      this.pos.needsUpdate = this.info.needsUpdate = true
      this.lastAt = t
    }
    l.edge.set(e)
    Object.assign(l, { on: true, x, z, k: strength, t, heat })
  }

  lift(lane) {
    this.lanes[lane].on = false
  }

  update(t) {
    this.uniforms.uTime.value = t
    this.mesh.visible = t - this.lastAt < this.life
  }
}

const TRAIL = /* glsl */ `
  float core = smoothstep(1.0, 0.1, side);
  vec3 c = mix(vec3(0.10, 0.85, 1.10), vec3(1.35, 0.32, 0.85), heat);
  float fade = pow(1.0 - age, 1.7);
  gl_FragColor = vec4(c * (core * core * 1.5 + 0.25), core * strength * fade);`

const SKID = /* glsl */ `
  float edge = smoothstep(1.0, 0.7, side);
  float grain = 0.8 + 0.2 * sin(vI.y * 9.0);
  vec3 c = mix(vec3(0.004, 0.006, 0.014), vec3(1.3, 0.42, 0.10), exp(-age * 34.0) * 0.8);
  gl_FragColor = vec4(c, edge * grain * strength * 0.78 * (1.0 - smoothstep(0.55, 1.0, age)));`

/** Boost streaks: a tunnel of light lines around the view, flowing past at the car's real speed. */
class SpeedLines {
  constructor(scene, count) {
    this.full = count
    const geo = new THREE.InstancedBufferGeometry()
    geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-0.5, 0, 0, 0.5, 0, 0, -0.5, 0, 1, 0.5, 0, 1]), 3))
    geo.setIndex([0, 1, 2, 1, 3, 2])
    const seed = new Float32Array(count * 4)
    for (let i = 0; i < count; i++) seed.set([(i * 0.618034) % 1, Math.random(), Math.random(), Math.random()], i * 4)
    geo.setAttribute('seed', new THREE.InstancedBufferAttribute(seed, 4))
    geo.instanceCount = count
    this.geo = geo
    this.uniforms = { uTravel: { value: 0 }, uK: { value: 0 } }
    this.mesh = new THREE.Mesh(
      geo,
      new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
        uniforms: this.uniforms,
        vertexShader: /* glsl */ `
          attribute vec4 seed;
          uniform float uTravel, uK;
          varying vec4 vC;
          varying vec2 vP;
          void main() {
            float a = seed.x * 6.2831853;
            float radius = mix(5.5, 13.0, seed.y);
            float along = 62.0 - mod(seed.z * 80.0 + uTravel * mix(0.9, 1.5, seed.w), 80.0);
            float len = mix(2.5, 7.0, seed.w) * uK;
            vec3 p = vec3(cos(a) * radius, sin(a) * radius, along + position.z * len);
            p += vec3(-sin(a), cos(a), 0.0) * position.x * mix(0.035, 0.07, seed.y);
            gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
            // nothing pops: lines fade in far ahead and out as they pass the camera
            float fade = smoothstep(58.0, 34.0, along) * smoothstep(-16.0, -4.0, along);
            vec3 c = seed.w < 0.45 ? vec3(0.25, 1.1, 1.35) : seed.w < 0.8 ? vec3(1.3, 0.45, 1.0) : vec3(1.2);
            vC = vec4(c, fade * uK * 0.5);
            vP = vec2(position.x * 2.0, position.z);
          }`,
        fragmentShader: /* glsl */ `
          varying vec4 vC;
          varying vec2 vP;
          void main() { gl_FragColor = vec4(vC.rgb, vC.a * (1.0 - abs(vP.x)) * smoothstep(0.0, 0.25, vP.y) * smoothstep(1.0, 0.5, vP.y)); }`,
      }),
    )
    this.mesh.frustumCulled = false
    this.mesh.renderOrder = 6
    this.mesh.visible = false
    this.mesh.userData.dynamic = true
    scene.add(this.mesh)
  }

  update(dt, eye, heading, speed, k) {
    this.mesh.visible = k > 0.01
    this.uniforms.uK.value = k
    if (!this.mesh.visible) return
    this.uniforms.uTravel.value = (this.uniforms.uTravel.value + Math.max(speed, 8) * 2 * dt) % 48000
    this.mesh.position.copy(eye)
    this.mesh.rotation.y = heading
  }
}

/** Expanding ring where the car touches down. */
class Shockwaves {
  constructor(scene, count = 3) {
    const geo = new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2)
    this.items = Array.from({ length: count }, () => {
      const uniforms = { uAge: { value: 1 }, uPower: { value: 0 } }
      const mesh = new THREE.Mesh(
        geo,
        new THREE.ShaderMaterial({
          transparent: true,
          depthWrite: false,
          blending: THREE.AdditiveBlending,
          uniforms,
          vertexShader: 'varying vec2 vP; void main() { vP = position.xz; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
          fragmentShader: /* glsl */ `
            varying vec2 vP;
            uniform float uAge, uPower;
            void main() {
              float d = length(vP), r = 0.25 + 0.7 * (1.0 - pow(1.0 - uAge, 3.0));
              float ring = smoothstep(0.16, 0.0, abs(d - r)) * step(d, 1.0);
              gl_FragColor = vec4(vec3(0.35, 1.0, 1.2), ring * pow(1.0 - uAge, 1.6) * uPower);
            }`,
        }),
      )
      mesh.visible = false
      mesh.renderOrder = 4
      mesh.userData.dynamic = true
      scene.add(mesh)
      return { mesh, uniforms }
    })
    this.next = 0
  }

  fire(x, y, z, power) {
    const s = this.items[this.next]
    this.next = (this.next + 1) % this.items.length
    s.mesh.position.set(x, y + 0.13, z)
    s.mesh.scale.setScalar(2.4 + power * 3.2)
    s.mesh.visible = true
    s.uniforms.uAge.value = 0
    s.uniforms.uPower.value = 0.35 + power * 0.55
  }

  update(dt) {
    for (const s of this.items) {
      if (!s.mesh.visible) continue
      s.uniforms.uAge.value += dt / 0.55
      if (s.uniforms.uAge.value >= 1) s.mesh.visible = false
    }
  }
}

const CYAN = new THREE.Color('#67e8f9').multiplyScalar(0.9)
const PINK = new THREE.Color('#f472b6').multiplyScalar(3)
const DUST = new THREE.Color('#a5f3fc').multiplyScalar(0.75)
const SMOKE = new THREE.Color('#7f93bd').multiplyScalar(0.3)
const SPARK = new THREE.Color(7, 3.1, 0.9)

const LEVELS = {
  high: { lines: 1, particles: 600, density: 1 },
  medium: { lines: 0.65, particles: 400, density: 0.75 },
  low: { lines: 0.35, particles: 220, density: 0.5 },
}

export class VehicleEffects {
  constructor(scene, particles, { reducedMotion = false } = {}) {
    this.particles = particles
    this.calm = reducedMotion
    this.trails = new Strips(scene, { quads: 220, lanes: 2, life: 1.25, step: 0.32, additive: true, order: 3, fragment: TRAIL })
    this.skids = new Strips(scene, { quads: 420, lanes: 4, life: 7, step: 0.3, additive: false, order: 2, fragment: SKID })
    this.lines = new SpeedLines(scene, 120)
    this.shock = new Shockwaves(scene)
    this.rates = { dust: new Rate(), smoke: new Rate(), scrape: new Rate() }
    this.side = 1
    this.setLevel('high')
  }

  setLevel(level) {
    const l = LEVELS[level]
    this.density = l.density
    this.lines.geo.instanceCount = Math.round(this.lines.full * l.lines)
    this.particles.budget = l.particles
    this.particles.cursor %= l.particles
  }

  /**
   * @param contacts four { x, y, z, touching } wheel contact points, order: front -x, front +x, rear -x, rear +x
   * @param s { speed, heading, yaw, boost, grounded } and @param d the Dynamics state
   */
  update(dt, t, eye, contacts, s, d) {
    const v = Math.abs(s.speed)
    const rx = Math.cos(s.yaw)
    const rz = -Math.sin(s.yaw)
    // trails brighten with speed and turn pink as boost builds
    const glow = s.grounded ? smoothstep(6, 20, v) * (0.5 + 0.5 * d.boost) : 0
    for (let i = 0; i < 2; i++) {
      const c = contacts[2 + i]
      if (glow > 0.02 && c.touching) this.trails.lay(i, c.x, c.y + 0.11, c.z, rx, rz, 0.13 + 0.07 * d.boost, glow, d.boost, t)
      else this.trails.lift(i)
    }
    for (let i = 0; i < 4; i++) {
      const c = contacts[i]
      const k = i < 2 ? (d.skid === d.slip ? 0 : d.skid) * 0.6 : d.skid // cornering slides the rear only
      if (s.grounded && k > 0.2 && c.touching && v > 1.5) this.skids.lay(i, c.x, c.y + 0.1, c.z, rx, rz, 0.16, Math.min(1, k), 0, t)
      else this.skids.lift(i)
    }
    this.trails.update(t)
    this.skids.update(t)

    const fx = Math.sin(s.heading)
    const fz = Math.cos(s.heading)
    const { particles: P, density } = this
    if (s.grounded && v > 6) {
      for (let n = this.rates.dust.take((s.boost ? 60 : 30) * density, dt); n > 0; n--) {
        const c = contacts[(this.side = -this.side) > 0 ? 3 : 2]
        P.emit(c.x - fx * 0.4, c.y + 0.25, c.z - fz * 0.4, (Math.random() - 0.5) * 2, 1 + Math.random() * 1.5, (Math.random() - 0.5) * 2, s.boost ? PINK : CYAN, { life: 0.7, size: s.boost ? 0.3 : 0.2, grav: 2 })
      }
      if (d.skid > 0.3) {
        for (let n = this.rates.smoke.take(70 * d.skid * density, dt); n > 0; n--) {
          const c = contacts[(this.side = -this.side) > 0 ? 3 : 2]
          P.emit(c.x + (Math.random() - 0.5) * 0.4, c.y + 0.15, c.z + (Math.random() - 0.5) * 0.4, fx * s.speed * 0.25 + (Math.random() - 0.5) * 2.4, 0.8 + Math.random() * 1.4, fz * s.speed * 0.25 + (Math.random() - 0.5) * 2.4, SMOKE, { life: 0.6 + Math.random() * 0.5, size: 0.1 + Math.random() * 0.12, grav: -0.8, drag: 2.2 })
        }
      }
    }
    this.lines.update(dt, eye, s.heading, s.speed, this.calm ? 0 : d.boost * smoothstep(12, 26, v))
    this.shock.update(dt)
  }

  /** Touchdown: a ring on the ground and dust thrown outwards. impact is 0..1. */
  land(pos, impact) {
    if (impact > 0.12) this.shock.fire(pos.x, pos.y, pos.z, impact)
    const n = Math.round((10 + impact * 26) * this.density)
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + Math.random() * 0.3
      const out = 3.5 + impact * 6 * (0.6 + Math.random() * 0.4)
      this.particles.emit(pos.x + Math.cos(a) * 1.1, pos.y + 0.12, pos.z + Math.sin(a) * 1.1, Math.cos(a) * out, 0.8 + Math.random() * (1 + impact * 2.4), Math.sin(a) * out, DUST, { life: 0.45 + Math.random() * 0.35, size: 0.12 + impact * 0.12, grav: 5, drag: 3.4 })
    }
  }

  /** Metal on something solid. (nx, nz) points away from the surface; strength is 0..1. */
  sparks(x, y, z, nx, nz, strength, vx, vz, count = 14 + strength * 34) {
    const n = Math.round(count * this.density)
    const along = vx * nx + vz * nz // what is left after the wall takes the head-on part
    const sx = (vx - along * nx) * 0.45
    const sz = (vz - along * nz) * 0.45
    for (let i = 0; i < n; i++) {
      const k = 3 + Math.random() * 7 * (0.4 + strength)
      this.particles.emit(x, y, z, nx * k * 0.7 + sx + (Math.random() - 0.5) * 11, 1.5 + Math.random() * (4 + strength * 6), nz * k * 0.7 + sz + (Math.random() - 0.5) * 11, SPARK, { life: 0.35 + Math.random() * 0.6, size: 0.06, grav: 20, drag: 0.6, stretch: 0.035, floor: 0.06 })
    }
  }

  /** Continuous contact while sliding along a surface. */
  scrape(dt, x, y, z, nx, nz, vx, vz) {
    const n = this.rates.scrape.take(70, dt, 6)
    if (n) this.sparks(x, y, z, nx, nz, 0.15, vx, vz, n)
  }
}
