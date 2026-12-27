// The companion itself: a round camera body with one large eye, hung in a horseshoe that keeps its own balance.
import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { clamp, damp } from '../../shared/motion.js'
import { glow } from '../builders.js'

const CYAN = '#22d3ee'
export const SIZE = 1.25

/** Plain materials on purpose: the island has compiled the same kind already, so none of these needs a new shader. */
const materials = () => ({
  shell: new THREE.MeshStandardMaterial({ color: '#dbe4f3', roughness: 0.38, metalness: 0.45 }),
  dark: new THREE.MeshStandardMaterial({ color: '#26355c', roughness: 0.38, metalness: 0.45 }),
  light: new THREE.MeshBasicMaterial({ color: glow(CYAN, 1.6) }),
  lamp: new THREE.MeshBasicMaterial({ color: glow('#f472b6', 2.4) }),
})

/** One mesh per material: { shell: [geometries], dark: [...] } */
function assemble(parent, parts, mats) {
  for (const [name, geometries] of Object.entries(parts)) {
    const mesh = new THREE.Mesh(mergeGeometries(geometries), mats[name])
    mesh.castShadow = name === 'shell' || name === 'dark'
    parent.add(mesh)
  }
}

const EYE_VERTEX = /* glsl */ `
  varying vec2 vP;
  void main() {
    vP = position.xy / 0.262;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }`

const EYE_FRAGMENT = /* glsl */ `
  varying vec2 vP;
  uniform vec3 uColor;
  uniform vec2 uLook;
  uniform float uOpen, uHappy, uWide, uTime;
  float band(float d, float w, float aa) { return 1.0 - smoothstep(w - aa, w + aa, abs(d)); }
  void main() {
    float r = length(vP);
    float aa = fwidth(r) * 1.2 + 0.001;
    vec3 glass = mix(vec3(0.004, 0.008, 0.022), vec3(0.02, 0.045, 0.1), smoothstep(-1.0, 1.0, vP.y + vP.x * 0.4));
    vec2 q = vP - uLook * 0.3;
    // the lids close from above and below
    float lid = 1.0 - smoothstep(uOpen * 0.62 - 0.03, uOpen * 0.62 + 0.03, abs(q.y));
    float d = length(q);
    float size = 0.42 + uWide * 0.08;
    float iris = band(d - size, 0.085, aa);
    // the blades of a lens, slowly turning
    float a = atan(q.y, q.x) + d * 2.2 + uTime * 0.25;
    float blades = band(fract(a / 6.28318 * 7.0) - 0.5, 0.06, 0.04) * step(d, size - 0.08) * step(0.2, d);
    float pupil = 1.0 - smoothstep(0.17 - aa, 0.17 + aa, d);
    float open = (iris + blades * 0.28 + pupil * 1.15) * lid;
    // pleased: the eye becomes an arc
    vec2 h = q + vec2(0.0, 0.3);
    float arc = band(length(h) - 0.52, 0.095, aa) * smoothstep(0.1, 0.16, h.y);
    float light = mix(open, arc, uHappy);
    float rim = band(r - 0.95, 0.035, aa) * 0.5;
    float shine = (1.0 - smoothstep(0.0, 0.16, length(vP - vec2(-0.42, 0.5)))) * 0.35;
    gl_FragColor = vec4(glass + uColor * (light + rim) + shine, 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }`

export class Body {
  constructor() {
    this.root = new THREE.Group()
    this.root.name = 'companion'
    this.root.userData.dynamic = true
    this.tilt = new THREE.Group() // leaning and rolling happen inside the heading
    this.root.add(this.tilt)

    const mats = materials()
    const at = (g, x, y, z) => g.translate(x, y, z)
    assemble(this.tilt, {
      shell: [new THREE.SphereGeometry(0.34, 28, 20).scale(1, 0.94, 1)],
      dark: [
        at(new THREE.TorusGeometry(0.262, 0.035, 8, 36), 0, 0, 0.215), // seat of the eye
        at(new THREE.CapsuleGeometry(0.05, 0.16, 4, 8).rotateX(Math.PI / 2), 0, 0.31, -0.08), // spine
        at(new THREE.CylinderGeometry(0.018, 0.012, 0.2, 6), 0, 0.42, -0.1), // antenna
        at(new THREE.SphereGeometry(0.12, 12, 8).scale(1.2, 0.5, 1.2), 0, -0.3, 0), // projector below
        at(new THREE.TorusGeometry(0.15, 0.028, 8, 28), 0, 0, -0.295), // hatch at the back
      ],
      light: [at(new THREE.CylinderGeometry(0.07, 0.07, 0.02, 14), 0, -0.36, 0), at(new THREE.TorusGeometry(0.085, 0.014, 6, 24), 0, 0, -0.325)],
      lamp: [at(new THREE.SphereGeometry(0.035, 10, 8), 0, 0.54, -0.1)],
    }, mats)

    // the horseshoe with its two thrusters turns separately; it is open at the front, clear of the eye
    const arc = (tube, sides) => new THREE.TorusGeometry(0.5, tube, sides, 40, Math.PI).rotateX(-Math.PI / 2)
    this.ring = new THREE.Group()
    const both = (make) => [-1, 1].map(make)
    assemble(this.ring, {
      shell: both((s) => at(new THREE.CylinderGeometry(0.1, 0.075, 0.13, 14), s * 0.5, 0, 0)),
      dark: [arc(0.036, 8), ...both((s) => at(new THREE.BoxGeometry(0.16, 0.03, 0.05), s * 0.4, 0, 0))],
      light: [at(arc(0.013, 6), 0, 0.036, 0), ...both((s) => at(new THREE.CylinderGeometry(0.06, 0.03, 0.05, 12), s * 0.5, -0.09, 0))],
    }, mats)
    this.tilt.add(this.ring)

    this.eye = new THREE.ShaderMaterial({
      vertexShader: EYE_VERTEX,
      fragmentShader: EYE_FRAGMENT,
      uniforms: { uColor: { value: glow(CYAN, 1.3) }, uLook: { value: new THREE.Vector2() }, uOpen: { value: 1 }, uHappy: { value: 0 }, uWide: { value: 0 }, uTime: { value: 0 } },
    })
    // a shallow lens over the front of the body
    const lens = new THREE.SphereGeometry(0.36, 32, 10, 0, Math.PI * 2, 0, 0.815).rotateX(Math.PI / 2)
    this.tilt.add(new THREE.Mesh(lens, this.eye))

    // an easy target for clicks and taps
    this.target = new THREE.Mesh(new THREE.SphereGeometry(0.95, 8, 6), new THREE.MeshBasicMaterial({ visible: false }))
    this.target.userData.companion = true
    this.root.add(this.target)

    this.blinkAt = 0
    this.shut = 0 // the eye stays closed until this moment
    this.glance = { x: 0, y: 0, at: 0 }
  }

  /** @param s { mood, wide, look: {x, y} where to look relative to the face, calm } */
  express(dt, t, s) {
    const u = this.eye.uniforms
    u.uTime.value = s.calm ? 0 : t
    if (t > this.glance.at) {
      // small, irregular eye movements
      this.glance.at = t + 0.8 + Math.random() * 2.4
      this.glance.x = (Math.random() - 0.5) * 0.35
      this.glance.y = (Math.random() - 0.5) * 0.2
    }
    const still = s.calm ? 0 : 1
    u.uLook.value.x = damp(u.uLook.value.x, clamp(s.look.x + this.glance.x * still, -1, 1), 11, dt)
    u.uLook.value.y = damp(u.uLook.value.y, clamp(s.look.y + this.glance.y * still, -1, 1), 11, dt)
    if (t > this.blinkAt) {
      this.blinkAt = t + 2.2 + Math.random() * 3.6
      this.shut = t + 0.13
    }
    const blink = !s.calm && t < this.shut
    const open = blink ? 0.05 : s.mood === 'sleepy' ? 0.42 : 1
    u.uOpen.value = damp(u.uOpen.value, open, blink ? 40 : 14, dt)
    u.uHappy.value = damp(u.uHappy.value, s.mood === 'happy' ? 1 : 0, 12, dt)
    u.uWide.value = damp(u.uWide.value, s.wide, 10, dt)
  }
}
