// One pooled, instanced particle system for everything that flies: dust, bursts, sparks.
import * as THREE from 'three'

const _m = new THREE.Matrix4()
const _q = new THREE.Quaternion()
const _s = new THREE.Vector3()
const _e = new THREE.Euler()
const _d = new THREE.Vector3()
const _c = new THREE.Color()
const _white = new THREE.Color(1, 1, 1)
const X = new THREE.Vector3(1, 0, 0)

export class Particles {
  constructor(scene, max = 600) {
    this.max = max
    this.budget = max // how many may be alive; lowered on weaker presets
    this.mesh = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial({ color: '#ffffff' }), max)
    this.mesh.frustumCulled = false
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage)
    this.mesh.setColorAt(0, _white) // creates the colour buffer before shaders are compiled
    this.mesh.instanceColor.setUsage(THREE.DynamicDrawUsage)
    this.mesh.count = 0
    this.mesh.userData.dynamic = true
    scene.add(this.mesh)
    this.pool = Array.from({ length: max }, () => ({ life: 0, max: 1, p: new THREE.Vector3(), v: new THREE.Vector3(), c: new THREE.Color(), size: 0.2, grav: 0, drag: 0.8, stretch: 0, floor: -Infinity }))
    this.cursor = 0
    this.alive = 0
  }

  /**
   * The oldest particle is recycled when the pool is full, so this can never grow.
   * `stretch` draws it as a streak along its path; `floor` makes it bounce at that height.
   */
  emit(x, y, z, vx, vy, vz, color, { life = 1, size = 0.2, grav = 0, drag = 0.8, stretch = 0, floor = -Infinity } = {}) {
    const p = this.pool[this.cursor]
    this.cursor = (this.cursor + 1) % this.budget
    p.p.set(x, y, z)
    p.v.set(vx, vy, vz)
    p.c.copy(color)
    p.life = p.max = life
    Object.assign(p, { size, grav, drag, stretch, floor })
  }

  burst(pos, color, n = 28, speed = 7, size = 0.22, grav = 12, life = 1.1) {
    _c.set(color).multiplyScalar(3)
    for (let i = 0; i < n; i++) {
      _d.set(Math.random() - 0.5, Math.random() * 0.9 + 0.1, Math.random() - 0.5).normalize().multiplyScalar(speed * (0.4 + Math.random() * 0.6))
      this.emit(pos.x, pos.y, pos.z, _d.x, _d.y, _d.z, _c, { life: life * (0.6 + Math.random() * 0.6), size, grav })
    }
  }

  update(dt) {
    let n = 0
    for (const p of this.pool) {
      if (p.life <= 0) continue
      p.life -= dt
      if (p.life <= 0) continue
      p.v.y -= p.grav * dt
      p.v.multiplyScalar(Math.exp(-p.drag * dt))
      p.p.addScaledVector(p.v, dt)
      if (p.p.y < p.floor && p.v.y < 0) {
        p.p.y = p.floor
        p.v.y *= -0.42
        p.v.x *= 0.75
        p.v.z *= 0.75
      }
      const k = (p.life / p.max) * p.size
      if (p.stretch) {
        const speed = p.v.length()
        _q.setFromUnitVectors(X, _d.copy(p.v).divideScalar(Math.max(speed, 1e-4)))
        _s.set(k + speed * p.stretch, k, k)
      } else {
        _q.setFromEuler(_e.set(p.life * 5, p.life * 3, 0))
        _s.set(k, k, k)
      }
      this.mesh.setMatrixAt(n, _m.compose(p.p, _q, _s))
      this.mesh.setColorAt(n, p.stretch ? _c.copy(p.c).multiplyScalar(p.life / p.max) : p.c) // sparks cool down
      n++
    }
    this.alive = n
    this.mesh.count = n
    if (!n) return
    this.mesh.instanceMatrix.needsUpdate = true
    this.mesh.instanceColor.needsUpdate = true
  }
}
