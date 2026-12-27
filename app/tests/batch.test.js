import test from 'node:test'
import assert from 'node:assert/strict'
import * as THREE from 'three'
import { batchStatic, chunkInstances, findAnimated } from '../src/shared/batch.js'

const box = (mat, x = 0, z = 0) => {
  const m = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), mat)
  m.position.set(x, 0, z)
  return m
}
const count = (root) => {
  let n = 0
  root.traverseVisible((o) => (n += o.isMesh ? 1 : 0))
  return n
}
const bounds = (root) => new THREE.Box3().setFromObject(root)

test('meshes sharing a material merge without moving', () => {
  const scene = new THREE.Scene()
  const mat = new THREE.MeshStandardMaterial()
  const site = new THREE.Group()
  site.position.set(5, 0, 2)
  site.rotation.y = 0.7
  site.add(box(mat, 1), box(mat, 4), box(mat, 8))
  scene.add(site)
  scene.updateMatrixWorld(true)
  const before = bounds(scene)
  assert.equal(batchStatic(scene), 3)
  scene.updateMatrixWorld(true)
  assert.equal(count(scene), 1)
  const after = bounds(scene)
  assert.ok(after.min.distanceTo(before.min) < 0.5 && after.max.distanceTo(before.max) < 0.5)
})

test('identical plain materials share a draw; live and textured ones do not', () => {
  const scene = new THREE.Scene()
  const make = () => new THREE.MeshBasicMaterial({ color: '#22d3ee' })
  const live = make()
  live.userData.live = true
  const textured = new THREE.MeshBasicMaterial({ color: '#22d3ee', map: new THREE.Texture() })
  scene.add(box(make()), box(make(), 2), box(live, 4), box(textured, 6))
  assert.equal(batchStatic(scene), 2)
  assert.equal(count(scene), 3)
})

test('animated, dynamic, hidden and transparent meshes are left alone', () => {
  const scene = new THREE.Scene()
  const mat = new THREE.MeshStandardMaterial()
  const spinner = box(mat)
  const dyn = new THREE.Group()
  dyn.userData.dynamic = true
  dyn.add(box(mat, 3))
  const hidden = box(mat, 5)
  hidden.visible = false
  const glass = box(new THREE.MeshStandardMaterial({ transparent: true }), 7)
  scene.add(spinner, dyn, hidden, glass)
  const skip = findAnimated(scene, [(t) => (spinner.rotation.y = t)])
  assert.ok(skip.has(spinner))
  assert.equal(batchStatic(scene, { skip }), 0)
})

test('children of a merged mesh survive in place, and picking still works', () => {
  const scene = new THREE.Scene()
  const mat = new THREE.MeshStandardMaterial()
  const parent = box(mat, 3)
  const label = box(new THREE.MeshBasicMaterial({ map: new THREE.Texture() }), 1)
  parent.add(label)
  const target = box(mat, 10)
  target.userData.zone = 'projects'
  scene.add(parent, target)
  scene.updateMatrixWorld(true)
  batchStatic(scene, { keep: (o) => !!o.userData.zone })
  scene.updateMatrixWorld(true)
  assert.ok(Math.abs(label.getWorldPosition(new THREE.Vector3()).x - 4) < 1e-6)
  const ray = new THREE.Raycaster(new THREE.Vector3(10, 0, 10), new THREE.Vector3(0, 0, -1))
  assert.equal(ray.intersectObjects([target], false)[0].object.userData.zone, 'projects')
})

test('chunking keeps every instance and thins with distance', () => {
  const scene = new THREE.Scene()
  const mesh = new THREE.InstancedMesh(new THREE.BoxGeometry(), new THREE.MeshBasicMaterial(), 400)
  for (let i = 0; i < 400; i++) mesh.setMatrixAt(i, new THREE.Matrix4().setPosition((i % 20) * 5, 0, Math.floor(i / 20) * 5))
  scene.add(mesh)
  const field = chunkInstances(mesh, 25, (d) => (d > 40 ? 0.25 : 1))
  assert.equal(field.chunks.reduce((a, c) => a + c.userData.full, 0), 400)
  field.update({ x: 0, z: 0 })
  assert.ok(field.chunks.some((c) => c.count === c.userData.full) && field.chunks.some((c) => c.count < c.userData.full))
  field.density = 0.5
  field.update({ x: 0, z: 0 })
  assert.ok(field.chunks.every((c) => c.count <= c.userData.full / 2 + 1))
})
