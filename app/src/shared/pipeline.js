import * as THREE from 'three'
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js'

/**
 * EffectComposer with three fixes that matter at high resolution:
 *  - buffers follow the pixel ratio from the start. Handing the stock composer a render target
 *    sized in CSS pixels leaves it at 1x on a Retina screen until the first window resize;
 *  - only the buffer the scene is drawn into is multisampled. The stock composer allocates
 *    both, which at 2880×1800 wastes roughly 250 MB of GPU memory;
 *  - the scene always lands in that buffer, however many passes swapped during the last frame.
 */
export class Pipeline extends EffectComposer {
  constructor(renderer, samples) {
    const size = renderer.getSize(new THREE.Vector2()) // CSS pixels; setPixelRatio scales them
    super(renderer, new THREE.WebGLRenderTarget(size.x, size.y, { type: THREE.HalfFloatType, samples }))
    this.renderTarget1.samples = 0
    this.setPixelRatio(renderer.getPixelRatio())
  }

  get sceneTarget() {
    return this.renderTarget2
  }

  setSamples(samples) {
    if (this.sceneTarget.samples === samples) return
    this.sceneTarget.samples = samples
    this.sceneTarget.dispose()
  }

  render(dt) {
    this.readBuffer = this.renderTarget2
    this.writeBuffer = this.renderTarget1
    super.render(dt)
  }
}

/** Resize a directional light's shadow map in place. */
export function setShadowSize(light, size) {
  if (light.shadow.mapSize.x === size) return
  light.shadow.mapSize.set(size, size)
  light.shadow.map?.dispose()
  light.shadow.map = null
}

const _right = new THREE.Vector3()
const _up = new THREE.Vector3()
const _dir = new THREE.Vector3()

/**
 * Aim a directional light at `focus`, moving only in whole shadow texels. Without the snap,
 * every shadow edge crawls while the player moves.
 */
export function followShadow(light, focus, offset) {
  const cam = light.shadow.camera
  const texel = (cam.right - cam.left) / light.shadow.mapSize.x
  _dir.copy(offset).normalize()
  _right.crossVectors(THREE.Object3D.DEFAULT_UP, _dir).normalize()
  _up.crossVectors(_dir, _right)
  const x = Math.round(focus.dot(_right) / texel) * texel
  const y = Math.round(focus.dot(_up) / texel) * texel
  light.target.position.copy(_right).multiplyScalar(x).addScaledVector(_up, y).addScaledVector(_dir, focus.dot(_dir))
  light.position.copy(light.target.position).add(offset)
}
