// The pond: ripples from wind, falling water and wading feet, and a true mirror image of its shore.
import * as THREE from 'three'
import { CLOUDS, CLOUD_GLSL, GUSTS, GUST_GLSL, SUN_DIR, uniformsOf } from './weather.js'

const RINGS = 10
export const MIRROR_LAYER = 1

export class Pond {
  /** `depthAt(x, z)` is the depth of water there, negative on dry land. */
  constructor({ x, z, radius, y, depthAt, falls = null }) {
    this.centre = new THREE.Vector3(x, y, z)
    this.radius = radius
    const size = 2 * radius
    const geo = new THREE.PlaneGeometry(size, size, 64, 64).rotateX(-Math.PI / 2)
    const pos = geo.attributes.position
    const depths = new Float32Array(pos.count)
    for (let i = 0; i < pos.count; i++) depths[i] = depthAt(x + pos.getX(i), z + pos.getZ(i))
    geo.setAttribute('pondDepth', new THREE.BufferAttribute(depths, 1))

    this.rings = Array.from({ length: RINGS }, () => new THREE.Vector4(0, 0, -99, 0))
    this.next = 0
    this.target = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType })
    this.eye = new THREE.PerspectiveCamera()
    this.eye.layers.set(MIRROR_LAYER)
    this.scale = 0
    this.age = 0
    this.uniforms = {
      ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog),
      ...uniformsOf(...GUSTS, ...CLOUDS),
      sunDir: { value: SUN_DIR },
      shallow: { value: new THREE.Color('#62d6c8') },
      deep: { value: new THREE.Color('#1f8fae') },
      skyTint: { value: new THREE.Color('#b4def3') },
      uRings: { value: this.rings },
      uFalls: { value: falls ? new THREE.Vector3(falls.x, falls.z, 1) : new THREE.Vector3(0, 0, 0) },
      uMirror: { value: this.target.texture },
      uMirrorMatrix: { value: new THREE.Matrix4() },
      uMirrored: { value: 0 },
    }
    const mat = new THREE.ShaderMaterial({
      uniforms: this.uniforms,
      transparent: true,
      depthWrite: false,
      fog: true,
      vertexShader: `
        #include <fog_pars_vertex>
        attribute float pondDepth;
        uniform mat4 uMirrorMatrix;
        varying float vDepth;
        varying vec3 vWorld;
        varying vec4 vMirror;
        void main() {
          vec4 world = modelMatrix * vec4( position, 1.0 );
          vWorld = world.xyz;
          vDepth = pondDepth;
          vMirror = uMirrorMatrix * world;
          vec4 mvPosition = viewMatrix * world;
          gl_Position = projectionMatrix * mvPosition;
          #include <fog_vertex>
        }`,
      fragmentShader: `
        #include <fog_pars_fragment>
        uniform vec3 sunDir, shallow, deep, skyTint, uFalls;
        uniform vec4 uRings[ ${RINGS} ];
        uniform sampler2D uMirror;
        uniform float uMirrored;
        varying float vDepth;
        varying vec3 vWorld;
        varying vec4 vMirror;
        ${GUST_GLSL}
        ${CLOUD_GLSL}
        // slope of one travelling wave
        vec2 wave( vec2 p, vec2 k, float speed, float height ) { return k * height * cos( dot( p, k ) + uTime * speed ); }
        // slope of a ring spreading from q
        vec2 ring( vec2 p, vec2 q, float age, float height ) {
          vec2 d = p - q;
          float r = length( d ) + 1e-3, w = r - age * 1.5;
          return d / r * cos( w * 9.0 ) * exp( - w * w * 2.6 ) * height;
        }
        void main() {
          if ( vDepth <= 0.0 ) discard;
          vec2 p = vWorld.xz;
          float gust = gustAt( p );
          // a gust roughens the patch of water it is crossing
          float chop = 0.45 + 1.5 * gust;
          vec2 slope = wave( p, vec2( 2.1, 1.25 ), 1.5, 0.020 ) + wave( p, vec2( -1.8, 2.7 ), - 1.2, 0.014 )
            + wave( p, vec2( 4.6, 3.4 ), - 2.3, 0.0065 * chop ) + wave( p, vec2( -5.9, 4.3 ), 2.7, 0.0050 * chop ) + wave( p, vec2( 8.7, 6.9 ), - 3.9, 0.0040 * chop );
          for ( int i = 0; i < ${RINGS}; i ++ ) {
            float age = uTime - uRings[ i ].z;
            if ( age < 3.6 ) slope += ring( p, uRings[ i ].xy, age, uRings[ i ].w * exp( - age * 1.1 ) );
          }
          float foam = 0.0;
          if ( uFalls.z > 0.0 ) {
            float r = distance( p, uFalls.xy );
            slope += ( p - uFalls.xy ) / ( r + 0.2 ) * cos( r * 5.0 - uTime * 7.5 ) * 0.22 * exp( - r * 0.42 );
            float churn = texture2D( uCloudMap, p * 0.23 + vec2( uTime * 0.05, - uTime * 0.04 ) ).g;
            foam = smoothstep( 2.6, 0.4, r + churn * 1.6 );
          }
          float edge = texture2D( uCloudMap, p * 0.11 + uTime * 0.006 ).g;
          foam = max( foam, 0.35 * smoothstep( 0.16, 0.05, vDepth + edge * 0.12 ) );
          vec3 n = normalize( vec3( - slope.x, 1.0, - slope.y ) );
          vec3 view = normalize( cameraPosition - vWorld );
          float fresnel = 0.03 + 0.97 * pow( 1.0 - clamp( dot( view, n ), 0.0, 1.0 ), 4.0 );
          float sun = sunlit( vWorld );
          float glint = pow( max( dot( reflect( - sunDir, n ), view ), 0.0 ), 240.0 ) * sun;
          float depthTint = smoothstep( 0.0, 1.8, vDepth );
          vec3 color = mix( shallow, deep, depthTint ) * ( 0.62 + 0.38 * sun );
          vec3 sky = skyTint;
          if ( uMirrored > 0.0 ) {
            vec2 at = vMirror.xy / vMirror.w + n.xz * vec2( 0.55, 0.30 ) / ( 1.0 + vMirror.w * 0.04 );
            sky = mix( sky, texture2D( uMirror, clamp( at, 0.002, 0.998 ) ).rgb, uMirrored );
          }
          color = mix( color, sky, clamp( 0.10 + fresnel * 0.95, 0.0, 1.0 ) );
          color += vec3( 1.0, 0.78, 0.48 ) * glint * 5.0;
          color = mix( color, vec3( 1.5, 1.42, 1.28 ) * ( 0.45 + 0.55 * sun ), foam * 0.75 );
          float alpha = smoothstep( 0.0, 0.18, vDepth ) * clamp( 0.30 + depthTint * 0.42 + fresnel * 0.6 + foam * 0.5, 0.0, 1.0 );
          gl_FragColor = vec4( color, alpha );
          #include <fog_fragment>
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    })
    this.mesh = new THREE.Mesh(geo, mat)
    this.mesh.position.set(x, y, z)
  }

  /** A ring spreads from here: a step, a stroke, a splash. `height` around 0.1 to 0.5. */
  ripple(x, z, height, t) {
    this.rings[this.next].set(x, z, t, height)
    this.next = (this.next + 1) % RINGS
  }

  /** Mirror size as a share of the screen; 0 turns the mirror image off. */
  setMirror(scale, width, height) {
    this.scale = scale
    if (scale) this.target.setSize(Math.max(16, Math.round(width * scale)), Math.max(16, Math.round(height * scale)))
    else this.uniforms.uMirrored.value = 0
  }

  /**
   * Draw the mirror image when the pond is on screen and near enough to matter. Only objects on
   * MIRROR_LAYER take part. Every second frame is enough for a rippled picture.
   */
  reflect(renderer, scene, camera, frustum) {
    if (!this.scale) return
    const away = Math.hypot(camera.position.x - this.centre.x, camera.position.z - this.centre.z) - this.radius
    const near = 1 - THREE.MathUtils.smoothstep(away, 34, 48)
    const show = near > 0 && camera.position.y > this.centre.y + 0.05 && frustum.intersectsObject(this.mesh)
    this.uniforms.uMirrored.value = show ? near * 0.96 : 0
    if (!show || this.age++ % 2) return
    const { eye } = this
    const y = this.centre.y
    // the camera's twin below the surface
    _flip.makeScale(1, -1, 1).setPosition(0, 2 * y, 0)
    eye.matrixAutoUpdate = false
    eye.matrixWorld.multiplyMatrices(_flip, camera.matrixWorld).multiply(_unflip)
    eye.matrixWorldInverse.copy(eye.matrixWorld).invert()
    eye.matrix.copy(eye.matrixWorld)
    eye.matrixWorldAutoUpdate = false
    eye.projectionMatrix.copy(camera.projectionMatrix)
    // a point on the surface is its own reflection, so the twin's view of it is where to look
    this.uniforms.uMirrorMatrix.value.set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1).multiply(eye.projectionMatrix).multiply(eye.matrixWorldInverse)
    // tilt the near plane onto the surface, so nothing below it shows up in the mirror
    // (Eric Lengyel, "Oblique View Frustum Depth Projection and Clipping")
    _plane.set(_up, 0.03 - y).applyMatrix4(eye.matrixWorldInverse)
    const e = eye.projectionMatrix.elements
    const qx = (Math.sign(_plane.normal.x) + e[8]) / e[0]
    const qy = (Math.sign(_plane.normal.y) + e[9]) / e[5]
    const qw = (1 + e[10]) / e[14]
    const k = 2 / (_plane.normal.x * qx + _plane.normal.y * qy - _plane.normal.z + _plane.constant * qw)
    e[2] = _plane.normal.x * k
    e[6] = _plane.normal.y * k
    e[10] = _plane.normal.z * k + 1
    e[14] = _plane.constant * k
    eye.projectionMatrixInverse.copy(eye.projectionMatrix).invert()

    const { autoUpdate } = renderer.shadowMap
    const before = renderer.getRenderTarget()
    renderer.shadowMap.autoUpdate = false
    renderer.setRenderTarget(this.target)
    renderer.clear()
    renderer.render(scene, eye)
    renderer.setRenderTarget(before)
    renderer.shadowMap.autoUpdate = autoUpdate
  }

  dispose() {
    this.target.dispose()
    this.mesh.geometry.dispose()
    this.mesh.material.dispose()
  }
}

const _up = new THREE.Vector3(0, 1, 0)
const _plane = new THREE.Plane()
const _flip = new THREE.Matrix4()
// keep the twin right-handed, or every triangle would face the wrong way
const _unflip = new THREE.Matrix4().makeScale(1, -1, 1)
