// A coarse 3D map of what is solid on the island, so the companion never flies through scenery.
// It is built from the real geometry: the physics shapes are only rough cylinders.
import * as THREE from 'three'

const CELL = 0.5
const HALF = 66 // metres covered on each side of the centre
const FLOOR = 0.5
const N = (HALF * 2) / CELL
const LAYERS = 26 // up to 13.5 m

export class Space {
  constructor() {
    this.bits = new Uint8Array(Math.ceil((N * N * LAYERS) / 8))
    this.count = 0
  }

  #index(ix, iy, iz) {
    return ix < 0 || iz < 0 || iy < 0 || ix >= N || iz >= N || iy >= LAYERS ? -1 : (iy * N + iz) * N + ix
  }

  fill(x, y, z) {
    const i = this.#index(Math.floor((x + HALF) / CELL), Math.floor((y - FLOOR) / CELL), Math.floor((z + HALF) / CELL))
    if (i < 0 || this.bits[i >> 3] & (1 << (i & 7))) return
    this.bits[i >> 3] |= 1 << (i & 7)
    this.count++
  }

  solid(x, y, z) {
    const i = this.#index(Math.floor((x + HALF) / CELL), Math.floor((y - FLOOR) / CELL), Math.floor((z + HALF) / CELL))
    return i >= 0 && (this.bits[i >> 3] & (1 << (i & 7))) !== 0
  }

  /** Marks every cell a triangle passes through. */
  triangle(a, b, c) {
    if (Math.max(a.y, b.y, c.y) < FLOOR || Math.min(a.y, b.y, c.y) > FLOOR + LAYERS * CELL) return
    const n = Math.min(260, Math.ceil(Math.max(a.distanceTo(b), b.distanceTo(c), c.distanceTo(a)) / (CELL * 0.6)) || 1)
    for (let i = 0; i <= n; i++) {
      for (let j = 0; j <= n - i; j++) {
        const u = i / n
        const v = j / n
        const w = 1 - u - v
        this.fill(a.x * u + b.x * v + c.x * w, a.y * u + b.y * v + c.y * w, a.z * u + b.z * v + c.z * w)
      }
    }
  }

  /**
   * Adds everything opaque that stands still. `pause` lets the browser draw in between.
   * @param {(o: THREE.Object3D) => boolean} skip leaves out an object and what is inside it
   */
  addScene(root, skip, pause) {
    const meshes = []
    const collect = (o) => {
      if (skip(o) || !o.visible) return
      if (o.isMesh) meshes.push(o)
      for (const c of o.children) collect(c)
    }
    collect(root)
    return this.addMeshes(meshes, pause)
  }

  /** Adds meshes where they are right now; call it again later to cover what a moving one sweeps. */
  async addMeshes(meshes, pause) {
    const m = new THREE.Matrix4()
    const v = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()]
    let work = 0
    for (const o of meshes) {
      if ([].concat(o.material).every((x) => x.transparent || !x.visible)) continue
      const pos = o.geometry.attributes.position
      const index = o.geometry.index
      const corners = index ? index.count : pos.count
      if (!o.geometry.boundingSphere) o.geometry.computeBoundingSphere()
      if (o.geometry.boundingSphere.radius * o.matrixWorld.getMaxScaleOnAxis() > 200) continue // the sky
      for (let k = 0; k < (o.isInstancedMesh ? o.count : 1); k++) {
        if (o.isInstancedMesh) {
          o.getMatrixAt(k, m)
          m.premultiply(o.matrixWorld)
        } else m.copy(o.matrixWorld)
        for (let i = 0; i < corners; i += 3) {
          for (let j = 0; j < 3; j++) v[j].fromBufferAttribute(pos, index ? index.getX(i + j) : i + j).applyMatrix4(m)
          this.triangle(...v)
          if (++work % 400 === 0) await pause()
        }
      }
    }
    return this
  }

  /**
   * Is a ball of radius r at p touching anything?
   * @returns depth of the deepest contact, 0 when free; `out` is the unit direction that leads away
   */
  touch(p, r, out) {
    let deepest = 0
    let [x, y, z] = [0, 0, 0]
    const lo = (v, o) => Math.floor((v - r + o) / CELL)
    const hi = (v, o) => Math.floor((v + r + o) / CELL)
    for (let iy = lo(p.y, -FLOOR); iy <= hi(p.y, -FLOOR); iy++) {
      for (let iz = lo(p.z, HALF); iz <= hi(p.z, HALF); iz++) {
        for (let ix = lo(p.x, HALF); ix <= hi(p.x, HALF); ix++) {
          const i = this.#index(ix, iy, iz)
          if (i < 0 || !(this.bits[i >> 3] & (1 << (i & 7)))) continue
          const dx = p.x - (ix * CELL - HALF + CELL / 2)
          const dy = p.y - (iy * CELL + FLOOR + CELL / 2)
          const dz = p.z - (iz * CELL - HALF + CELL / 2)
          const h = CELL / 2
          // nearest point of the cell to the ball's centre
          const nx = dx - Math.max(-h, Math.min(h, dx))
          const ny = dy - Math.max(-h, Math.min(h, dy))
          const nz = dz - Math.max(-h, Math.min(h, dz))
          const d = Math.hypot(nx, ny, nz)
          if (d >= r) continue
          const depth = r - d
          deepest = Math.max(deepest, depth)
          const l = Math.hypot(dx, dy, dz) || 1
          x += (dx / l) * depth
          y += (dy / l) * depth
          z += (dz / l) * depth
        }
      }
    }
    if (!deepest) return 0
    const l = Math.hypot(x, y, z)
    if (l < 1e-6) out.set(0, 1, 0) // surrounded: up is always free in the end
    else out.set(x / l, y / l, z / l)
    return deepest
  }

  /** Is the straight way from a to b clear for a ball of radius r? */
  clear(a, b, r) {
    const d = Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z)
    const n = Math.ceil(d / CELL)
    for (let i = 1; i <= n; i++) {
      const k = i / n
      const [x, y, z] = [a.x + (b.x - a.x) * k, a.y + (b.y - a.y) * k, a.z + (b.z - a.z) * k]
      if (this.solid(x, y, z) || this.solid(x + r, y, z) || this.solid(x - r, y, z) || this.solid(x, y, z + r) || this.solid(x, y, z - r) || this.solid(x, y - r, z) || this.solid(x, y + r, z)) return false
    }
    return true
  }
}
