// The old aqueduct: it still carries water from the mountain, but it broke off above the pond.
import * as THREE from 'three'
import { CLOUDS, CLOUD_GLSL, uniformsOf } from './weather.js'

const TOP = 6.6 // channel floor, metres above the pond
const LIP = 14.2 // where it breaks off, metres from the pond's centre
const PIERS = [17.2, 22.2, 27.2]
const THROW = 1.5 // how far the water jumps before it lands

const waterMaterial = (fall) => new THREE.ShaderMaterial({
  uniforms: { ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog), ...uniformsOf('uTime', ...CLOUDS) },
  transparent: true,
  depthWrite: false,
  side: THREE.DoubleSide,
  fog: true,
  vertexShader: `
    #include <fog_pars_vertex>
    varying vec2 vUv;
    varying vec3 vWorld;
    void main() {
      vUv = uv;
      vWorld = ( modelMatrix * vec4( position, 1.0 ) ).xyz;
      vec4 mvPosition = viewMatrix * vec4( vWorld, 1.0 );
      gl_Position = projectionMatrix * mvPosition;
      #include <fog_vertex>
    }`,
  // vUv.y runs with the stream in metres, vUv.x across it
  fragmentShader: `
    #include <fog_pars_fragment>
    uniform float uTime;
    varying vec2 vUv;
    varying vec3 vWorld;
    ${CLOUD_GLSL}
    void main() {
      ${fall
        ? `float drop = vUv.y;
           float t = sqrt( drop ) * 1.9 - uTime * 2.1; // stretches as it speeds up
           float strands = texture2D( uCloudMap, vec2( vUv.x * 0.42, t * 0.11 ) ).g;
           float veil = texture2D( uCloudMap, vec2( vUv.x * 0.9 + 0.3, t * 0.23 + 0.4 ) ).g;
           float body = strands * 0.65 + veil * 0.5;
           float edge = smoothstep( 0.0, 0.16, vUv.x ) * smoothstep( 1.0, 0.84, vUv.x );
           float tear = smoothstep( 0.0, 1.0, drop / ${TOP.toFixed(1)} ) * 0.32;
           float alpha = smoothstep( 0.30 + tear, 0.62 + tear, body + edge * 0.14 ) * edge * 0.88;
           vec3 color = mix( vec3( 0.42, 0.74, 0.80 ), vec3( 1.75, 1.7, 1.6 ), smoothstep( 0.45, 0.8, body ) );`
        : `float strands = texture2D( uCloudMap, vec2( vUv.x * 0.5, vUv.y * 0.12 - uTime * 0.16 ) ).g;
           float alpha = 0.72;
           vec3 color = mix( vec3( 0.16, 0.42, 0.46 ), vec3( 1.2, 1.25, 1.2 ), smoothstep( 0.5, 0.85, strands ) );`}
      color *= 0.45 + 0.65 * sunlit( vWorld );
      if ( alpha < 0.01 ) discard;
      gl_FragColor = vec4( color, alpha );
      #include <fog_fragment>
    }`,
})

/**
 * `kitAt(x, z, rot)` returns a building kit and its group, +z pointing along the stream, `ground(x, z)` the
 * terrain height. Returns where the water lands and what to keep out of ambient occlusion.
 */
export function buildAqueduct({ kitAt, mat, lake, waterY, ground, bearing }) {
  const dir = { x: Math.cos(bearing), z: Math.sin(bearing) } // from the pond toward the mountain
  const at = (d) => ({ x: lake.x + dir.x * d, z: lake.z + dir.z * d })
  const rot = Math.atan2(-dir.x, -dir.z)
  const y = waterY + TOP
  const lip = at(LIP)
  const { k, group } = kitAt(lip.x, lip.z, rot) // local -z runs up the channel, +z out over the water
  // the channel ends where the slope has risen to meet it
  let end = LIP
  while (end < 40 && ground(at(end).x, at(end).z) < y - 0.1) end += 0.25
  const length = end - LIP + 0.6

  for (const d of PIERS) {
    if (d > end - 0.8) break
    const p = at(d)
    const foot = ground(p.x, p.z) - 0.4
    k.box(0, foot, LIP - d, 1.9, y - 1.35 - foot, 1.25, mat.stone)
    k.box(0, foot, LIP - d, 2.5, 0.9, 1.8, mat.stoneDark)
    k.box(0, y - 1.35, LIP - d, 2.2, 0.35, 1.6, mat.smooth, { solid: false })
  }
  // an arch between each pair of piers
  const arch = (from, to) => {
    const span = to - from
    const s = new THREE.Shape()
    const r = span / 2 - 0.45
    s.moveTo(0, 0)
    s.lineTo(span, 0)
    s.lineTo(span, -2.4)
    s.absarc(span / 2, -2.4, r, 0, Math.PI, false)
    s.lineTo(0, -2.4)
    s.closePath()
    const geo = new THREE.ExtrudeGeometry(s, { depth: 1.5, bevelEnabled: false, curveSegments: 14 })
    for (let i = 0; i < geo.attributes.uv.array.length; i++) geo.attributes.uv.array[i] /= 2.6 // same block size as the walls
    const m = k.mesh(new THREE.Mesh(geo, mat.stone))
    // the shape is drawn along the stream: turn it so that its length runs up the channel
    m.rotation.y = Math.PI / 2
    m.position.set(-0.75, y - 0.42, LIP - from)
  }
  for (let i = 0; i < PIERS.length - 1; i++) if (PIERS[i + 1] < end + 1) arch(PIERS[i], PIERS[i + 1])

  // the channel: a floor and two walls, chipped short on one side at the break. It is solid: whoever
  // climbs the slope can walk out along it and dive into the pond.
  k.box(0, y - 0.42, -length / 2 + 0.1, 2.1, 0.42, length, mat.stoneDark)
  k.box(-0.9, y, -length / 2 - 0.25, 0.32, 0.5, length - 0.7, mat.stone)
  k.box(0.9, y, -length / 2 + 0.05, 0.32, 0.5, length - 0.1, mat.stone)
  // blocks that came down with the last arch
  for (const [x, z, s, ry] of [[-2.3, 0.3, 1.1, 0.5], [2.1, -0.9, 0.8, 1.2], [-1.4, -1.7, 0.7, 2.1]]) {
    const w = k.W(x, z)
    k.box(x, Math.min(ground(w.x, w.z), waterY) - 0.35, z, s * 1.5, s, s, mat.stoneDark, { ry })
  }

  const stream = new THREE.PlaneGeometry(1.5, length, 1, 1).rotateX(-Math.PI / 2)
  stream.attributes.uv.array.set([0, 0, 1, 0, 0, length, 1, length]) // metres along the flow
  const run = new THREE.Mesh(stream, waterMaterial(false))
  run.position.set(0, y + 0.2, -length / 2 + 0.15)

  // the falling sheet follows the path a thrown thing takes
  const ROWS = 18
  const sheet = new THREE.PlaneGeometry(1, 1, 6, ROWS)
  const p = sheet.attributes.position
  const uv = sheet.attributes.uv
  const drop = TOP + 0.2
  for (let i = 0; i < p.count; i++) {
    const across = uv.getX(i)
    const u = 1 - uv.getY(i)
    const fall = u * drop
    const out = Math.sqrt(u) * THROW + Math.sin(across * Math.PI) * 0.16 * u
    p.setXYZ(i, (across - 0.5) * (1.45 + u * 0.35), -fall, out)
    uv.setXY(i, across, fall)
  }
  sheet.computeVertexNormals()
  const falling = new THREE.Mesh(sheet, waterMaterial(true))
  falling.position.set(0, y + 0.2, 0.2)
  const splash = k.W(0, THROW + 0.2)
  group.add(run, falling)
  return { run, falling, splash: { x: splash.x, z: splash.z }, top: { ...k.W(0, 0.3), y } }
}
