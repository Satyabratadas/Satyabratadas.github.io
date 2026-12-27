// Real light shafts: a short march through the air that asks the sun's own shadow map, step by step,
// whether that bit of dust is lit. Columns, trees and the hero cut the light because they cast the
// shadows, not because someone placed a beam there.
import * as THREE from 'three'
import { FullScreenQuad, Pass } from 'three/examples/jsm/postprocessing/Pass.js'
import { CLOUDS, CLOUD_GLSL, SUN_DIR, uniformsOf } from './weather.js'

const MAX_STEPS = 16
const REACH = 46 // metres; the shadow map covers about 40 around the hero

const vertexShader = 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4( position.xy, 1.0, 1.0 ); }'

export class SunShafts extends Pass {
  /** `depth` returns the depth texture of the opaque scene for the current frame. */
  constructor({ camera, sun, depth }) {
    super()
    this.needsSwap = false
    this.camera = camera
    this.sun = sun
    this.depth = depth
    this.scale = 0.5
    this.target = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, depthBuffer: false })
    this.march = new THREE.ShaderMaterial({
      uniforms: {
        ...uniformsOf(...CLOUDS, 'uDrift'),
        tDepth: { value: null },
        tShadow: { value: null },
        uShadowMatrix: { value: new THREE.Matrix4() },
        uUnproject: { value: new THREE.Matrix4() },
        uEye: { value: new THREE.Vector3() },
        uColor: { value: new THREE.Color('#ffb066') },
        uStrength: { value: 1 },
        uSteps: { value: MAX_STEPS },
      },
      vertexShader,
      fragmentShader: `
        varying vec2 vUv;
        uniform sampler2D tDepth;
        uniform sampler2DShadow tShadow;
        uniform mat4 uShadowMatrix, uUnproject;
        uniform vec3 uEye, uColor;
        uniform vec2 uDrift;
        uniform float uStrength;
        uniform int uSteps;
        ${CLOUD_GLSL}
        void main() {
          vec4 end = uUnproject * vec4( vUv * 2.0 - 1.0, texture2D( tDepth, vUv ).x * 2.0 - 1.0, 1.0 );
          vec3 ray = end.xyz / end.w - uEye;
          float len = length( ray );
          ray /= len;
          float reach = min( len, ${REACH.toFixed(1)} );
          float facing = dot( ray, vec3( ${SUN_DIR.x.toFixed(5)}, ${SUN_DIR.y.toFixed(5)}, ${SUN_DIR.z.toFixed(5)} ) );
          // dust throws most light onward: strong toward the sun, faint across it, nothing behind
          float phase = 0.10 + 0.90 * pow( max( facing * 0.5 + 0.5, 0.0 ), 7.0 );
          float dither = fract( 52.9829189 * fract( dot( gl_FragCoord.xy, vec2( 0.06711056, 0.00583715 ) ) ) );
          float lit = 0.0;
          for ( int i = 0; i < ${MAX_STEPS}; i ++ ) {
            if ( i >= uSteps ) break;
            float s = ( float( i ) + dither ) / float( uSteps );
            vec3 p = uEye + ray * reach * s;
            vec3 at = ( uShadowMatrix * vec4( p, 1.0 ) ).xyz;
            bool known = all( greaterThan( at, vec3( 0.0 ) ) ) && all( lessThan( at, vec3( 1.0 ) ) );
            float open = known ? texture( tShadow, vec3( at.xy, at.z - 0.0006 ) ) : 1.0;
            float dust = texture2D( uCloudMap, ( p.xz + p.y * vec2( 0.7, 0.4 ) - uDrift ) / 34.0 ).g;
            lit += open * sunlit( p ) * exp( - max( p.y, 0.0 ) * 0.07 ) * ( 0.35 + dust * 1.3 );
          }
          gl_FragColor = vec4( uColor * lit / float( uSteps ) * ( reach / ${REACH.toFixed(1)} ) * phase * uStrength, 1.0 );
        }`,
      depthTest: false,
      depthWrite: false,
    })
    // a small tent filter hides the dithering when the picture is scaled back up
    this.blend = new THREE.ShaderMaterial({
      uniforms: { tLight: { value: this.target.texture }, uTexel: { value: new THREE.Vector2() } },
      vertexShader,
      fragmentShader: `
        varying vec2 vUv;
        uniform sampler2D tLight;
        uniform vec2 uTexel;
        void main() {
          vec3 c = vec3( 0.0 );
          for ( int y = -1; y <= 1; y ++ ) for ( int x = -1; x <= 1; x ++ ) {
            c += texture2D( tLight, vUv + vec2( x, y ) * uTexel * 1.35 ).rgb * ( x == 0 ? 2.0 : 1.0 ) * ( y == 0 ? 2.0 : 1.0 );
          }
          gl_FragColor = vec4( c / 16.0, 1.0 );
        }`,
      blending: THREE.AdditiveBlending,
      transparent: true,
      depthTest: false,
      depthWrite: false,
    })
    this.marchQuad = new FullScreenQuad(this.march)
    this.blendQuad = new FullScreenQuad(this.blend)
  }

  /** Samples along each ray, up to 16; 0 switches the shafts off. */
  setSteps(steps) {
    this.enabled = steps > 0
    this.march.uniforms.uSteps.value = Math.max(1, Math.min(MAX_STEPS, steps))
  }

  setSize(width, height) {
    const w = Math.max(1, Math.round(width * this.scale))
    const h = Math.max(1, Math.round(height * this.scale))
    this.target.setSize(w, h)
    this.blend.uniforms.uTexel.value.set(1 / w, 1 / h)
  }

  render(renderer, writeBuffer, readBuffer) {
    const map = this.sun.shadow.map?.depthTexture
    const depth = this.depth()
    if (!map || !depth) return
    const u = this.march.uniforms
    u.tDepth.value = depth
    u.tShadow.value = map
    u.uShadowMatrix.value.copy(this.sun.shadow.matrix)
    u.uUnproject.value.multiplyMatrices(this.camera.matrixWorld, this.camera.projectionMatrixInverse)
    u.uEye.value.setFromMatrixPosition(this.camera.matrixWorld)
    renderer.setRenderTarget(this.target)
    this.marchQuad.render(renderer)
    renderer.setRenderTarget(readBuffer)
    const { autoClear } = renderer
    renderer.autoClear = false
    this.blendQuad.render(renderer)
    renderer.autoClear = autoClear
  }

  dispose() {
    this.target.dispose()
    this.march.dispose()
    this.blend.dispose()
    this.marchQuad.dispose()
    this.blendQuad.dispose()
  }
}
