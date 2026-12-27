// Arrows of light on the ground that lead to the next place. Quiet on purpose: thin, see-through, close to the rover.
import * as THREE from 'three'
import { clamp, damp, smoothstep } from '../../shared/motion.js'
import { planRoute } from './route.js'

const COUNT = 9
const SPACING = 2.6
const NEAR = 5.5 // metres in front of the rover where the arrows begin
const FAR = 27

const _m = new THREE.Matrix4()
const _q = new THREE.Quaternion()
const _p = new THREE.Vector3()
const _s = new THREE.Vector3(1, 1, 1)
const UP = new THREE.Vector3(0, 1, 0)

/** The plaza in the middle is one step higher than the rest of the island. */
const ground = (x, z) => (Math.hypot(x, z) < 7.3 ? 0.42 : 0.07)

export class Guide {
  constructor({ colliders, calm }) {
    this.colliders = colliders
    this.calm = calm
    const shape = new THREE.Shape()
    for (const [i, p] of [[0, 0.55], [1.05, -0.28], [1.05, -0.56], [0, 0.27], [-1.05, -0.56], [-1.05, -0.28]].entries()) shape[i ? 'lineTo' : 'moveTo'](...p)
    const geometry = new THREE.ShapeGeometry(shape).rotateX(Math.PI / 2) // points along +z
    this.alpha = new THREE.InstancedBufferAttribute(new Float32Array(COUNT), 1).setUsage(THREE.DynamicDrawUsage)
    geometry.setAttribute('aAlpha', this.alpha)
    this.material = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      uniforms: { uColor: { value: new THREE.Color('#22d3ee') } },
      vertexShader: 'attribute float aAlpha; varying float vA; void main() { vA = aAlpha; gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.0); }',
      fragmentShader: 'varying float vA; uniform vec3 uColor; void main() { gl_FragColor = vec4(uColor, vA); }',
    })
    this.mesh = new THREE.InstancedMesh(geometry, this.material, COUNT)
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage)
    this.mesh.frustumCulled = false
    this.mesh.renderOrder = 2
    this.mesh.visible = false
    this.strength = 0
    this.route = []
    this.lengths = []
    this.planAt = 0
    this.color = new THREE.Color('#22d3ee')
    this.first = new THREE.Vector3() // where the nearest arrow lies, for the companion to look at
  }

  #plan(from, goal) {
    this.route = planRoute(from, goal, this.colliders)
    this.lengths = [0]
    for (let i = 1; i < this.route.length; i++) this.lengths.push(this.lengths[i - 1] + Math.hypot(this.route[i].x - this.route[i - 1].x, this.route[i].z - this.route[i - 1].z))
  }

  /** Point and direction at a distance along the route. */
  #at(s) {
    let i = 1
    while (i < this.lengths.length - 1 && this.lengths[i] < s) i++
    const a = this.route[i - 1]
    const b = this.route[i]
    const k = clamp((s - this.lengths[i - 1]) / (this.lengths[i] - this.lengths[i - 1] || 1), 0, 1)
    return [a.x + (b.x - a.x) * k, a.z + (b.z - a.z) * k, Math.atan2(b.x - a.x, b.z - a.z)]
  }

  update(dt, t, from, goal, show) {
    if (goal && t > this.planAt) {
      this.planAt = t + 0.25
      this.#plan(from, goal)
      this.color.set(goal.zone?.color ?? '#f0abfc')
    }
    const total = this.lengths.at(-1) ?? 0
    this.strength = damp(this.strength, show && goal && total > 9 ? 1 : 0, 3, dt)
    this.mesh.visible = this.strength > 0.01 && this.route.length > 1
    if (!this.mesh.visible) return
    this.material.uniforms.uColor.value.lerp(this.color, 1 - Math.exp(-4 * dt))
    // arrows are counted back from the goal, so they stay put on the ground while the rover passes
    let k = Math.floor((total - NEAR) / SPACING)
    for (let i = 0; i < COUNT; i++, k--) {
      const s = total - k * SPACING
      const visible = k > 0 && s < total - 3
      if (visible) {
        const [x, z, yaw] = this.#at(s)
        _m.compose(_p.set(x, ground(x, z), z), _q.setFromAxisAngle(UP, yaw), _s)
        this.mesh.setMatrixAt(i, _m)
        if (!i) this.first.copy(_p)
      }
      const pulse = this.calm ? 0.8 : 0.62 + 0.38 * Math.cos((s * 0.42 - t * 2.4))
      this.alpha.setX(i, visible ? this.strength * pulse * 0.5 * smoothstep(NEAR - 1, NEAR + 2, s) * (1 - smoothstep(FAR * 0.6, FAR, s)) : 0)
    }
    this.mesh.instanceMatrix.needsUpdate = this.alpha.needsUpdate = true
  }
}
