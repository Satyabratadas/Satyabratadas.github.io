import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { WIND, gustAt, weather } from './nature/weather.js'

const HALF_WIDTH = 0.9
const HEIGHT = 2.35
const volumeShape = new THREE.BoxGeometry(HALF_WIDTH * 2, HEIGHT, HALF_WIDTH * 2).translate(0, HEIGHT * 0.5, 0)

function fireMaterial(lowPower, phase) {
  return new THREE.ShaderMaterial({
    defines: { FIRE_STEPS: lowPower ? 10 : 16 },
    uniforms: {
      ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog),
      time: { value: phase },
      strength: { value: 1 },
      lean: { value: new THREE.Vector2() },
    },
    transparent: true,
    depthWrite: false,
    fog: true,
    vertexShader: `
      #include <fog_pars_vertex>
      varying vec3 vPoint;
      varying vec3 vEye;
      void main() {
        vPoint = position;
        vEye = (inverse(modelMatrix) * vec4(cameraPosition, 1.0)).xyz;
        vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
        gl_Position = projectionMatrix * mvPosition;
        #include <fog_vertex>
      }
    `,
    fragmentShader: `
      #include <fog_pars_fragment>
      uniform float time;
      uniform float strength;
      uniform vec2 lean;
      varying vec3 vPoint;
      varying vec3 vEye;

      float hash(vec3 p) {
        p = fract(p * 0.3183099 + vec3(0.13, 0.35, 0.73)) * 17.0;
        return fract(p.x * p.y * p.z * (p.x + p.y + p.z));
      }

      float noise(vec3 p) {
        vec3 i = floor(p), f = fract(p);
        f = f * f * (3.0 - 2.0 * f);
        return mix(
          mix(mix(hash(i), hash(i + vec3(1, 0, 0)), f.x),
              mix(hash(i + vec3(0, 1, 0)), hash(i + vec3(1, 1, 0)), f.x), f.y),
          mix(mix(hash(i + vec3(0, 0, 1)), hash(i + vec3(1, 0, 1)), f.x),
              mix(hash(i + vec3(0, 1, 1)), hash(i + vec3(1, 1, 1)), f.x), f.y), f.z);
      }

      vec4 sampleFire(vec3 p) {
        float y = p.y / max(strength, 0.25);
        vec2 bend = lean + vec2(sin(time * 2.3 - y * 4.1), cos(time * 1.9 - y * 3.7)) * 0.15;
        vec2 across = p.xz - bend * y;
        float radius = length(across);
        vec3 flow = vec3(across.x * 3.9, y * 2.7 - time * 4.7, across.y * 3.9);
        float turbulence = noise(flow) * 0.72 + noise(flow * 2.15 + 8.0) * 0.28;
        float envelope = 0.52 * pow(1.0 - clamp(y / 1.96, 0.0, 1.0), 1.35);
        float split = abs(dot(across, vec2(0.82, 0.57)) + sin(time * 4.0 - y * 5.3) * 0.11);
        float gap = (1.0 - smoothstep(0.02, 0.16, split)) * smoothstep(0.38, 0.90, y);
        float body = envelope - radius + (turbulence - 0.50) * (0.32 + y * 0.31) - gap * 0.18;
        float fire = smoothstep(-0.044, 0.047, body) * smoothstep(0.0, 0.095, y) *
          (1.0 - smoothstep(1.35, 1.96, y));
        fire *= mix(0.37, 1.0, smoothstep(0.25, 0.73, turbulence));
        float core = smoothstep(0.015, 0.32, body) * (1.0 - smoothstep(0.32, 1.32, y));
        vec3 hot = mix(vec3(1.40, 0.22, 0.017), vec3(3.30, 1.81, 0.42), core);
        hot += vec3(0.48, 0.27, 0.055) * turbulence;

        float smoke = (1.0 - smoothstep(0.08, 0.54, radius)) * smoothstep(0.72, 1.30, y) *
          (1.0 - smoothstep(1.62, 2.32, y)) * smoothstep(0.37, 0.8, turbulence);
        float density = fire * 5.6 + smoke * 0.82;
        vec3 color = mix(vec3(0.09, 0.071, 0.054), hot, fire * 5.6 / max(density, 0.001));
        return vec4(color, density * strength);
      }

      void main() {
        // The front face supplies the ray entry; the far planes bound the integration.
        vec3 ray = normalize(vPoint - vEye);
        vec3 invRay = sign(ray + vec3(1e-7)) / max(abs(ray), vec3(1e-6));
        vec3 lo = (vec3(-${HALF_WIDTH}, 0.0, -${HALF_WIDTH}) - vPoint) * invRay;
        vec3 hi = (vec3(${HALF_WIDTH}, ${HEIGHT}, ${HALF_WIDTH}) - vPoint) * invRay;
        vec3 far = max(lo, hi);
        float stepSize = min(min(far.x, far.y), far.z) / float(FIRE_STEPS);
        vec4 sum = vec4(0.0);
        for (int i = 0; i < FIRE_STEPS; i++) {
          vec4 s = sampleFire(vPoint + ray * stepSize * (float(i) + 0.5));
          float alpha = (1.0 - exp(-s.a * stepSize)) * (1.0 - sum.a);
          sum += vec4(s.rgb * alpha, alpha);
          if (sum.a > 0.99) break;
        }
        if (sum.a < 0.008) discard;
        gl_FragColor = vec4(sum.rgb / sum.a, sum.a);
        #include <fog_fragment>
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
  })
}

function makeFuel() {
  const logs = []
  for (let i = 0; i < 5; i++) {
    const a = i * 2.4
    logs.push(new THREE.CylinderGeometry(0.10, 0.14, 0.91 - i * 0.045, 6)
      .rotateZ(Math.PI * 0.45).rotateY(a).translate(Math.cos(a) * 0.17, i * 0.034 - 0.08, Math.sin(a) * 0.17))
  }
  const coals = []
  for (let i = 0; i < 19; i++) {
    const a = i * 2.4
    const r = 0.15 * Math.sqrt(i)
    const size = 0.07 + 0.014 * (i % 4)
    coals.push(new THREE.IcosahedronGeometry(size, 0).scale(1.3, 0.55, 1)
      .rotateY(a).translate(Math.cos(a) * r, -0.09 + 0.025 * (i % 3), Math.sin(a) * r))
  }
  return {
    wood: mergeGeometries(logs),
    coals: mergeGeometries(coals),
    woodMaterial: new THREE.MeshStandardMaterial({ color: '#2d201a', roughness: 1, flatShading: true }),
  }
}

export function flame(ctx, parent, x, y, z, scale, lit = true) {
  const group = new THREE.Group()
  group.position.set(x, y, z)
  group.scale.setScalar(scale)
  parent.add(group)

  const phase = Math.random() * 10
  const fuel = ctx.fireFuel ??= makeFuel()
  const wood = new THREE.Mesh(fuel.wood, fuel.woodMaterial)
  wood.rotation.y = phase
  wood.receiveShadow = true
  group.add(wood)
  const coalMaterial = new THREE.MeshStandardMaterial({ color: '#302622', emissive: '#ff3d06', roughness: 0.95, flatShading: true })
  const coals = new THREE.Mesh(fuel.coals, coalMaterial)
  coals.rotation.y = phase
  coals.receiveShadow = true
  group.add(coals)

  const material = fireMaterial(ctx.lowPower, phase)
  const volume = new THREE.Mesh(volumeShape, material)
  group.add(volume)

  let strength = lit ? 1 : 0
  let flare = 0
  const f = { group, volume, lit, world: new THREE.Vector3(), flicker: strength }
  f.setLit = (value) => {
    f.lit = value
    volume.visible = value
    if (!value) {
      strength = 0
      f.flicker = 0
    }
  }
  /** Burn brighter for a moment, as when it catches. */
  f.flare = (k = 1) => (flare = k)
  f.setLit(lit)
  coalMaterial.emissiveIntensity = strength * 0.6
  let blown = null // which way the wind blows, seen from inside this (turned) flame
  ctx.updaters.push((t, dt) => {
    if (f.lit) strength = Math.min(1, strength + dt * 1.8)
    if (!blown) {
      group.updateWorldMatrix(true, false)
      const e = group.matrixWorld.elements
      f.world.setFromMatrixPosition(group.matrixWorld)
      blown = new THREE.Vector2(WIND.x * e[0] + WIND.z * e[2], WIND.x * e[8] + WIND.z * e[10]).normalize()
    }
    if (!f.lit) return
    const gust = gustAt(f.world.x, f.world.z, t) * weather.uWind.value
    material.uniforms.lean.value.copy(blown).multiplyScalar(0.05 + 0.19 * gust)
    flare *= Math.exp(-2.4 * dt)
    f.flicker = strength * (0.86 + 2.2 * flare - 0.12 * gust + (0.09 + 0.08 * gust) * Math.sin(t * 7.7 + phase) + 0.05 * Math.sin(t * 15.1 + phase * 2))
    coalMaterial.emissiveIntensity = f.flicker * 0.66
    material.uniforms.time.value = t + phase
    material.uniforms.strength.value = strength * (1 + 0.16 * flare)
  })
  ctx.flames.push(f)
  return f
}
