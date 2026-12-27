// One weather for the whole valley. Grass, leaves, flames, dust, ripples, cloud shadows and the
// sound of it all read the same gusts, so a gust can be seen crossing the meadow before it arrives.
import * as THREE from 'three'

export const SUN_DIR = new THREE.Vector3(-1, 0.22, -0.42).normalize()

const ANGLE = 0.6
/** Where the wind blows to: out of the sunset, across the plaza. */
export const WIND = { x: Math.cos(ANGLE), z: Math.sin(ANGLE) }

/** Wind strength, 0 to 1, at a place and time. `GUST_GLSL` is the same formula. */
export function gustAt(x, z, t) {
  const along = x * WIND.x + z * WIND.z
  const across = z * WIND.x - x * WIND.z
  const front = Math.sin(along * 0.055 - t * 0.6 + Math.sin(across * 0.045 + t * 0.11) * 1.4) * 0.5 + 0.5
  const lull = Math.sin(t * 0.13 + 1) * 0.5 + 0.5
  return front * front * (0.4 + 0.6 * lull)
}

const f = (n) => n.toFixed(5)
const WIND_GLSL = `vec2(${f(WIND.x)}, ${f(WIND.z)})`
export const GUST_GLSL = `
  uniform float uTime, uWind;
  const vec2 WIND = ${WIND_GLSL};
  float gustAt(vec2 p) {
    float along = dot(p, WIND), across = dot(p, vec2(-WIND.y, WIND.x));
    float front = sin(along * 0.055 - uTime * 0.6 + sin(across * 0.045 + uTime * 0.11) * 1.4) * 0.5 + 0.5;
    float lull = sin(uTime * 0.13 + 1.0) * 0.5 + 0.5;
    return front * front * (0.4 + 0.6 * lull) * uWind;
  }`

// Clouds sit far overhead and the sun is low, so their shadows slide up walls as well as along the
// ground: a point `y` metres up is shaded by the same cloud as one `y * slant` metres downwind.
const slant = { x: -SUN_DIR.x / SUN_DIR.y, z: -SUN_DIR.z / SUN_DIR.y }
const TILE = 150
export const CLOUD_GLSL = `
  uniform sampler2D uCloudMap;
  uniform vec2 uCloudShift;
  uniform float uClouds;
  float sunlit(vec3 p) {
    float c = texture2D(uCloudMap, (p.xz + vec2(${f(slant.x)}, ${f(slant.z)}) * p.y) / ${f(TILE)} - uCloudShift).r;
    return 1.0 - uClouds * smoothstep(0.47, 0.66, c);
  }`

/** Uniforms shared, by reference, with every shader in the valley. */
export const weather = {
  uTime: { value: 0 },
  uWind: { value: 1 },
  uHero: { value: new THREE.Vector3(0, -99, 0) },
  uDrift: { value: new THREE.Vector2() },
  uCloudMap: { value: null },
  uCloudShift: { value: new THREE.Vector2() },
  uClouds: { value: 0.6 },
  /** The end of the quest: how far circuits have spread from the obelisk (metres), and how dusky it is. */
  uCircuit: { value: 0 },
  uMood: { value: 0 },
}
export const uniformsOf = (...names) => Object.fromEntries(names.map((n) => [n, weather[n]]))
export const GUSTS = ['uTime', 'uWind']
export const CLOUDS = ['uCloudMap', 'uCloudShift', 'uClouds']

/** Tiling noise: red holds soft cloud shapes, green a finer grain for dust and haze. */
export function cloudMap(size = 256) {
  const lattice = new Float32Array(64 * 64)
  let s = 77
  for (let i = 0; i < lattice.length; i++) lattice[i] = (s = (s * 16807) % 2147483647) / 2147483647
  const at = (x, y, wrap) => lattice[(((y % wrap) + wrap) % wrap) * 64 + (((x % wrap) + wrap) % wrap)]
  const noise = (x, y, wrap) => {
    const ix = Math.floor(x)
    const iy = Math.floor(y)
    const fx = x - ix
    const fy = y - iy
    const u = fx * fx * (3 - 2 * fx)
    const v = fy * fy * (3 - 2 * fy)
    const a = at(ix, iy, wrap) * (1 - u) + at(ix + 1, iy, wrap) * u
    const b = at(ix, iy + 1, wrap) * (1 - u) + at(ix + 1, iy + 1, wrap) * u
    return a * (1 - v) + b * v
  }
  const sum = (x, y, first, octaves) => {
    let total = 0
    let amp = 0.5
    let wrap = first
    for (let o = 0; o < octaves; o++) {
      total += noise((x / size) * wrap, (y / size) * wrap, wrap) * amp
      wrap *= 2
      amp *= 0.5
    }
    return total / (1 - 0.5 ** octaves)
  }
  const data = new Uint8Array(size * size * 2)
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      data[(y * size + x) * 2] = sum(x, y, 4, 4) * 255
      data[(y * size + x) * 2 + 1] = sum(x, y, 16, 3) * 255
    }
  }
  const t = new THREE.DataTexture(data, size, size, THREE.RGFormat)
  t.wrapS = t.wrapT = THREE.RepeatWrapping
  t.minFilter = THREE.LinearMipmapLinearFilter
  t.magFilter = THREE.LinearFilter
  t.generateMipmaps = true
  t.needsUpdate = true
  return t
}

/** Move the weather on. Drift is added up step by step, so dust never jumps when the wind changes. */
export function updateWeather(t, dt, hero) {
  weather.uTime.value = t
  weather.uHero.value.copy(hero)
  const speed = (0.35 + 1.9 * gustAt(hero.x, hero.z, t)) * weather.uWind.value * dt
  weather.uDrift.value.x += WIND.x * speed
  weather.uDrift.value.y += WIND.z * speed
  weather.uCloudShift.value.set(WIND.x, WIND.z).multiplyScalar((t * 2.4) / TILE)
}
