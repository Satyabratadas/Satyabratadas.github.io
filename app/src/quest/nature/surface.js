// What the weather does to everything it touches: passing cloud shadows on every lit surface, warm
// haze toward the sun, and leaves and grass that bend with the gusts.
import * as THREE from 'three'
import { CLOUDS, CLOUD_GLSL, GUSTS, GUST_GLSL, SUN_DIR, uniformsOf } from './weather.js'

const dressed = new WeakSet()
const vec3 = (v) => `vec3(${v.x.toFixed(5)}, ${v.y.toFixed(5)}, ${v.z.toFixed(5)})`

/**
 * Fog that glows toward the sun and settles in the low ground. It replaces the stock chunks, so
 * stone, water, fire and particles all fade into the same air. Call it before any shader is built.
 */
export function installHaze() {
  const c = THREE.ShaderChunk
  if (c.fog_fragment.includes('toSun')) return
  c.fog_pars_vertex = c.fog_pars_vertex.replace('varying float vFogDepth;', 'varying float vFogDepth;\n\tvarying vec3 vFogView;')
  c.fog_vertex = c.fog_vertex.replace('vFogDepth = - mvPosition.z;', 'vFogDepth = - mvPosition.z;\n\tvFogView = mvPosition.xyz;')
  c.fog_pars_fragment = c.fog_pars_fragment.replace('varying float vFogDepth;', 'varying float vFogDepth;\n\tvarying vec3 vFogView;')
  c.fog_fragment = c.fog_fragment.replace(
    'gl_FragColor.rgb = mix( gl_FragColor.rgb, fogColor, fogFactor );',
    `vec3 fogRay = vFogView * mat3( viewMatrix );
     float toSun = clamp( dot( normalize( fogRay ), ${vec3(SUN_DIR)} ), 0.0, 1.0 );
     float low = exp( - max( cameraPosition.y + fogRay.y, 0.0 ) * 0.11 );
     fogFactor = max( fogFactor, low * ( 0.10 + 0.22 * toSun * toSun ) * smoothstep( 14.0, 110.0, vFogDepth ) );
     // gold toward the sun, lilac across the valley from it
     vec3 air = fogColor * mix( vec3( 0.80, 0.86, 1.12 ), vec3( 1.75, 1.2, 0.72 ), toSun * toSun );
     gl_FragColor.rgb = mix( gl_FragColor.rgb, air, fogFactor );`,
  )
}

// The bend is added after projection, in world space. Shadow lookups keep the resting position, so
// swaying leaves never flicker against their own (still) shadow.
const SWAY_GLSL = `
  vec4 swayAt = vec4( transformed, 1.0 );
  float tall = 1.0;
  #ifdef USE_INSTANCING
    swayAt = instanceMatrix * swayAt;
    tall = length( instanceMatrix[1].xyz );
  #endif
  swayAt = modelMatrix * swayAt;
  float gust = gustAt( swayAt.xz );
  float lever = mix( 1.0, position.y * position.y * tall, uSway.z );
  float flutter = sin( uTime * 4.7 + swayAt.x * 2.3 + swayAt.y * 3.1 + swayAt.z * 1.7 ) * ( 0.25 + gust );
  vec3 bend = vec3( WIND.x, -0.22, WIND.y ) * ( gust * uSway.x + flutter * uSway.y ) * lever;
  if ( uSway.w > 0.0 ) {
    vec2 away = swayAt.xz - uHero.xz;
    float close = ( 1.0 - smoothstep( 0.1, 0.85, length( away ) ) ) * ( 1.0 - smoothstep( 0.3, 0.9, abs( swayAt.y - uHero.y ) ) );
    bend += vec3( normalize( away + 1e-4 ) * 0.9, -0.55 ).xzy * close * lever * uSway.w;
  }
  mvPosition.xyz += mat3( viewMatrix ) * bend;
  gl_Position = projectionMatrix * mvPosition;`

// Circuit traces in the stone, drawn from nothing but the position: tiles of straight and slanted
// lines that always meet at the middle of their edges, on whichever plane the surface faces.
const CIRCUIT_GLSL = `
  uniform float uCircuit, uTime;
  vec3 circuitAt( vec3 at ) {
    float wave = uCircuit - length( at.xz );
    if ( wave < 0.0 ) return vec3( 0.0 );
    vec3 facing = abs( cross( dFdx( at ), dFdy( at ) ) );
    vec2 p = 1.15 * ( facing.y > max( facing.x, facing.z ) ? at.xz : facing.x > facing.z ? at.zy : at.xy );
    float wide = max( fwidth( p.x ), fwidth( p.y ) );
    vec2 id = floor( p ), f = fract( p ) - 0.5;
    float h = fract( sin( dot( id, vec2( 127.1, 311.7 ) ) ) * 43758.5453 );
    float d = h < 0.34 ? min( abs( f.x ), abs( f.y ) ) : abs( abs( h < 0.67 ? f.x + f.y : f.x - f.y ) - 0.5 ) * 0.7071;
    if ( h < 0.12 ) d = abs( length( f ) - 0.13 ); // a contact pad
    float line = ( 1.0 - smoothstep( 0.018, 0.022 + wide * 1.4, d ) ) * ( 1.0 - smoothstep( 0.10, 0.34, wide ) );
    float some = smoothstep( 0.46, 0.60, texture2D( uCloudMap, id * 0.021 ).r ); // only here and there
    float run = pow( 0.5 + 0.5 * sin( dot( p, vec2( 0.9, 1.3 ) ) - uTime * 1.7 ), 10.0 );
    float edge = exp( - wave * wave * 0.012 );
    vec3 neon = mix( vec3( 0.10, 0.70, 1.0 ), vec3( 0.55, 0.36, 1.0 ), 0.5 + 0.5 * sin( at.x * 0.13 + at.z * 0.17 ) );
    return neon * line * ( some * ( 0.55 + 1.9 * run ) * smoothstep( 0.0, 6.0, wave ) + edge * 5.0 );
  }`

/**
 * Patch one lit material. `material.userData.sway = [bend, flutter, byHeight, parts]` makes it move
 * in the wind: metres of lean in a full gust, metres of flutter, 1 when only the top moves, and how
 * far it parts around the hero. `userData.stone` lets the circuits of the finale run through it.
 */
export function dress(material) {
  if (dressed.has(material)) return
  dressed.add(material)
  const own = Object.hasOwn(material, 'onBeforeCompile') ? material.onBeforeCompile : null
  const { sway, stone } = material.userData
  material.onBeforeCompile = (shader, renderer) => {
    own?.(shader, renderer)
    Object.assign(shader.uniforms, uniformsOf(...CLOUDS))
    shader.fragmentShader = shader.fragmentShader
      .replace('void main() {', `${CLOUD_GLSL}\nvoid main() {`)
      .replace(
        '#include <lights_fragment_begin>',
        `float sunShare = sunlit( ( ( vec4( - vViewPosition, 1.0 ) - viewMatrix[ 3 ] ) * viewMatrix ).xyz );
        ${THREE.ShaderChunk.lights_fragment_begin.replace('getDirectionalLightInfo( directionalLight, directLight );', 'getDirectionalLightInfo( directionalLight, directLight );\n directLight.color *= sunShare;')}`,
      )
    if (stone) {
      Object.assign(shader.uniforms, uniformsOf('uCircuit', 'uTime'))
      shader.fragmentShader = shader.fragmentShader
        .replace('void main() {', `${CIRCUIT_GLSL}\nvoid main() {`)
        .replace(
          '#include <emissivemap_fragment>',
          `#include <emissivemap_fragment>
          if ( uCircuit > 0.0 ) totalEmissiveRadiance += circuitAt( ( ( vec4( - vViewPosition, 1.0 ) - viewMatrix[ 3 ] ) * viewMatrix ).xyz );`,
        )
    }
    if (!sway) return
    Object.assign(shader.uniforms, uniformsOf(...GUSTS, 'uHero'), { uSway: { value: new THREE.Vector4(...sway) } })
    shader.vertexShader = shader.vertexShader
      .replace('void main() {', `uniform vec4 uSway;\nuniform vec3 uHero;\n${GUST_GLSL}\nvoid main() {`)
      .replace('#include <project_vertex>', `#include <project_vertex>\n${SWAY_GLSL}`)
  }
  // same patch, same program: the engine must not build one shader per material
  const key = `valley:${sway ? 'sway' : ''}${stone ? 'stone' : ''}:${own ?? ''}`
  material.customProgramCacheKey = () => key
}

/** Patch every lit material below `root` once. */
export function dressAll(root) {
  root.traverse((o) => {
    for (const m of [].concat(o.material ?? [])) if (m.isMeshStandardMaterial) dress(m)
  })
}
