import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'

/** Run every updater at two moments and report which objects or materials moved. */
export function findAnimated(root, updaters) {
  const at = (t) => {
    for (const u of updaters) u(t, 0.016)
    root.updateMatrixWorld(true)
  }
  const looks = (m) => `${m.color?.getHex?.() ?? ''}|${m.opacity}|${m.emissiveIntensity ?? ''}`
  at(0)
  const before = new Map()
  root.traverse((o) => {
    if (o.isMesh) before.set(o, { m: o.matrixWorld.clone(), look: [].concat(o.material).map(looks).join() })
  })
  at(3.71)
  const animated = new Set()
  for (const [o, was] of before) {
    const moved = o.matrixWorld.elements.some((v, i) => Math.abs(v - was.m.elements[i]) > 1e-5)
    if (moved || [].concat(o.material).map(looks).join() !== was.look) animated.add(o)
  }
  return animated
}

/**
 * Materials that look identical can share one draw. Anything textured, patched, or marked
 * `userData.live` (recoloured later) only ever matches itself.
 */
function materialKey(m) {
  const plain = !m.userData.live && !Object.hasOwn(m, 'onBeforeCompile') && !Object.values(m).some((v) => v?.isTexture)
  if (!plain || !(m.isMeshBasicMaterial || m.type === 'MeshStandardMaterial')) return m.uuid
  const hex = (c) => (c ? `${c.r.toFixed(4)},${c.g.toFixed(4)},${c.b.toFixed(4)}` : '')
  return [m.type, hex(m.color), hex(m.emissive), m.emissiveIntensity, m.roughness, m.metalness, m.side, m.flatShading, m.fog, m.vertexColors, m.toneMapped].join('~')
}

const isDynamic = (o, root) => {
  for (let p = o; p && p !== root; p = p.parent) if (p.userData.dynamic || !p.visible) return true
  return false
}

function mergeable(o, root, skip) {
  return (
    o.isMesh && !o.isInstancedMesh && !o.isSkinnedMesh && !Array.isArray(o.material) && !skip?.has(o) &&
    !o.material.transparent && o.material.visible && !Object.keys(o.geometry.morphAttributes).length &&
    o.renderOrder === 0 && !isDynamic(o, root)
  )
}

/**
 * Merge meshes that never move and share a material into one draw per material and map cell.
 * Cells keep frustum culling useful. Objects used for picking stay in the graph, hidden:
 * raycasts ignore `visible`.
 *
 * @returns {number} how many meshes were folded away
 */
export function batchStatic(root, { skip, cell = Infinity, keep = () => false } = {}) {
  root.updateMatrixWorld(true)
  const toLocal = root.matrixWorld.clone().invert()
  const groups = new Map()
  const centre = new THREE.Vector3()
  root.traverse((o) => {
    if (o === root || !mergeable(o, root, skip) || o.matrixWorld.determinant() < 0) return
    if (!o.geometry.boundingSphere) o.geometry.computeBoundingSphere()
    centre.copy(o.geometry.boundingSphere.center).applyMatrix4(o.matrixWorld)
    const where = Number.isFinite(cell) ? `${Math.floor(centre.x / cell)},${Math.floor(centre.z / cell)}` : ''
    const attrs = Object.entries(o.geometry.attributes).map(([k, a]) => `${k}${a.itemSize}${a.normalized}${a.array.constructor.name}`).sort().join()
    const key = [materialKey(o.material), o.castShadow, o.receiveShadow, !!o.geometry.index, attrs, where].join('|')
    if (!groups.has(key)) groups.set(key, [])
    groups.get(key).push(o)
  })

  let folded = 0
  const m = new THREE.Matrix4()
  for (const list of groups.values()) {
    if (list.length < 2) continue
    const merged = mergeGeometries(list.map((o) => o.geometry.clone().applyMatrix4(m.multiplyMatrices(toLocal, o.matrixWorld))))
    if (!merged) continue
    const mesh = new THREE.Mesh(merged, list[0].material)
    mesh.castShadow = list[0].castShadow
    mesh.receiveShadow = list[0].receiveShadow
    mesh.name = `batch:${list.length}`
    root.add(mesh)
    if (root.isScene) freeze(mesh)
    for (const o of list) retire(o, keep(o))
    folded += list.length
  }
  return folded
}

/** Take a mesh out of rendering without disturbing its children or its use for picking. */
function retire(o, keepForPicking) {
  if (o.children.length) {
    const stand = new THREE.Group()
    stand.position.copy(o.position)
    stand.quaternion.copy(o.quaternion)
    stand.scale.copy(o.scale)
    stand.name = o.name
    stand.userData = o.userData
    stand.add(...o.children)
    o.parent.add(stand)
    o.parent.remove(o)
  } else if (keepForPicking) o.visible = false
  else o.parent.remove(o)
}

export function freeze(o) {
  o.updateMatrix()
  o.matrixAutoUpdate = false
}

/**
 * Split one map-wide InstancedMesh into square cells so off-screen ones are culled.
 * `thin(distance)` returns the share of instances to draw at that distance.
 */
export function chunkInstances(mesh, cell, thin = null) {
  const cells = new Map()
  const m = new THREE.Matrix4()
  for (let i = 0; i < mesh.count; i++) {
    mesh.getMatrixAt(i, m)
    const key = `${Math.floor(m.elements[12] / cell)},${Math.floor(m.elements[14] / cell)}`
    if (!cells.has(key)) cells.set(key, [])
    cells.get(key).push(i)
  }
  const c = new THREE.Color()
  const chunks = [...cells.values()].map((ids) => {
    const part = new THREE.InstancedMesh(mesh.geometry, mesh.material, ids.length)
    ids.forEach((id, i) => {
      mesh.getMatrixAt(id, m)
      part.setMatrixAt(i, m)
      if (mesh.instanceColor) {
        mesh.getColorAt(id, c)
        part.setColorAt(i, c)
      }
    })
    part.castShadow = mesh.castShadow
    part.receiveShadow = mesh.receiveShadow
    part.computeBoundingSphere()
    part.userData = { ...mesh.userData, full: ids.length }
    freeze(part)
    mesh.parent.add(part)
    return part
  })
  mesh.parent.remove(mesh)
  mesh.dispose()
  const field = {
    chunks,
    density: 1,
    update(eye) {
      if (!thin) return
      for (const part of chunks) {
        const s = part.boundingSphere
        const d = Math.max(0, Math.hypot(s.center.x - eye.x, s.center.z - eye.z) - s.radius)
        part.count = Math.round(part.userData.full * thin(d) * field.density)
      }
    },
  }
  return field
}
