// Where the carvings run: ribbons on the temples' stones, and one down each road to the obelisk.
// Every point of a ribbon knows its temple and how far along the ritual it is, so the shader can
// light a whole temple stone by stone from a single number.
import * as THREE from 'three'
import { PLAZA_R, SITES, SITE_R } from '../world.js'

const X = new THREE.Vector3(1, 0, 0)
const Y = new THREE.Vector3(0, 1, 0)
const LIFT = 0.014 // just clear of the stone it is carved into

/** Radius of a cylinder built from `seg` flat faces, in direction `a`. */
export function facet(r, seg, a) {
  const step = (Math.PI * 2) / seg
  const inFace = (((a % step) + step) % step) - step / 2
  return (r * Math.cos(step / 2)) / Math.cos(inFace)
}

/** Collects ribbons into one geometry. `mark` is [temple index, 0..1 along the ritual, 1 on a road]. */
export class Ribbons {
  constructor() {
    this.lengths = [] // of the last ribbon added: how far along each of its points is, 0 to 1
    this.position = []
    this.uv = []
    this.mark = []
    this.index = []
  }

  /** `line` is a list of [centre, across]; `across` is a unit vector over the width. */
  add(line, width, { matrix, site, from = 0, to = 1, road = 0 }) {
    const base = this.position.length / 3
    const at = new THREE.Vector3()
    const lengths = [0]
    for (let i = 1; i < line.length; i++) lengths.push(lengths[i - 1] + line[i][0].distanceTo(line[i - 1][0]))
    const total = lengths.at(-1) || 1
    this.lengths = lengths.map((l) => l / total)
    line.forEach(([centre, across], i) => {
      for (const side of [-0.5, 0.5]) {
        at.copy(centre).addScaledVector(across, side * width)
        if (matrix) at.applyMatrix4(matrix)
        this.position.push(at.x, at.y, at.z)
        this.uv.push(lengths[i] / width / 16, side + 0.5)
        this.mark.push(site, from + ((to - from) * lengths[i]) / total, road)
      }
      if (i) {
        const a = base + i * 2
        this.index.push(a - 2, a, a - 1, a - 1, a, a + 1)
      }
    })
  }

  geometry() {
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.position, 3))
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2))
    g.setAttribute('aMark', new THREE.Float32BufferAttribute(this.mark, 3))
    g.setIndex(this.index)
    return g
  }
}

const V = (x, y, z) => new THREE.Vector3(x, y, z)

/** Around a wall of `seg` faces, from angle a to angle b (0 faces the plaza). */
function round(y, r, seg, a, b) {
  const n = Math.ceil((Math.abs(b - a) * seg) / (Math.PI * 2)) * 2
  const line = []
  for (let i = 0; i <= n; i++) {
    const t = a + ((b - a) * i) / n
    const d = facet(typeof r === 'function' ? r(i / n) : r, seg, t) + LIFT
    line.push([V(Math.sin(t) * d, typeof y === 'function' ? y(i / n) : y, Math.cos(t) * d), Y])
  }
  return line
}

/** A ring lying on the floor. */
function floorRing(y, r, a, b) {
  const n = Math.ceil(Math.abs(b - a) * 9)
  return Array.from({ length: n + 1 }, (_, i) => {
    const t = a + ((b - a) * i) / n
    const out = V(Math.sin(t), 0, Math.cos(t))
    return [out.clone().multiplyScalar(r).setY(y + LIFT), out]
  })
}

/** Straight along local x on a wall that faces the plaza. */
const alongWall = (x0, x1, y, z) => [[V(x0, y, z + LIFT), Y], [V(x1, y, z + LIFT), Y]]
/** Straight along local z on the floor. */
const alongFloor = (x, y, z0, z1) => [[V(x, y + LIFT, z0), X], [V(x, y + LIFT, z1), X]]

/** Per temple: [line, width, from, to]. The ritual always runs toward the temple's flame. */
function carvings(id, ctx) {
  const both = (make) => [make(1), make(-1)]
  switch (id) {
    case 'about':
      return [
        ...both((s) => [floorRing(1.2, 2.55, s * Math.PI, 0), 0.62, 0, 0.35]),
        ...both((s) => [round(1, 8.1, 40, s * Math.PI, 0), 0.32, 0.3, 0.85]),
        [alongWall(-1.7, 1.7, 0.23, 13.05), 0.32, 0.8, 1],
      ]
    case 'experience':
      return [
        ...both((s) => [alongFloor(s * 2.75, 0.14, -16.6, 11.2), 0.46, 0, 0.7]),
        ...both((s) => [[[V(s * 4.6, 0.5, 13.35 + LIFT), X], [V(s * 4.6, 7.5, 13.35 + LIFT), X]], 0.9, 0.65, 1]),
      ]
    case 'projects':
      return [
        ...both((s) => [alongFloor(s * 2.9, 1.2, -7.2, 10.2), 0.5, 0, 0.6]),
        ...both((s) => [alongWall(s * 8, 0, 1, 12.25), 0.3, 0.55, 0.85]),
        [alongWall(8.6, -8.6, 0.6, 12.75), 0.3, 0.75, 1],
      ]
    case 'hackathons':
      return [
        ...[22, 17, 12].flatMap((w, i) => both((s) => [alongWall(s * (w / 2 - 0.5), s * 2.9, i * 2 + 1.05, w / 2), 0.7, i * 0.25, i * 0.25 + 0.3])),
        [alongWall(-1.45, 1.45, 8.5, -0.3), 0.5, 0.8, 1],
      ]
    case 'skills':
      return [
        ...both((s) => [floorRing(0.16, 2.5, s * Math.PI, 0), 0.6, 0, 0.35]),
        ...ctx.menhirs.map((matrix, i) => [
          alongWall(-1.05, 1.05, -1.35, 0.55).map(([p, across]) => [p.applyMatrix4(matrix), across]),
          0.6, 0.3 + i * 0.12, 0.42 + i * 0.12, true,
        ]),
      ]
    case 'contact': {
      // up the wall beside the stair, at eye level
      const [a0, turn, rise] = [0.9, 0.27, 0.36]
      const steps = 38
      const y = (k) => k * steps * rise + 1.9
      return [[round(y, (k) => 4.05 - (0.25 * y(k)) / 16, 20, a0, a0 + steps * turn), 0.5, 0, 1]]
    }
  }
  return []
}

/** How far out each temple's road begins, clear of its tablet or stair. */
const ROAD_START = { about: 13.7, experience: 13.8, projects: 16.8, hackathons: 15, skills: 15, contact: 10.4 }

/** The road of temple `s`, from its flame's side to the obelisk, in world space. */
export function roadLine(s, heightAt) {
  const across = V(-s.dir.z, 0, s.dir.x)
  const line = []
  const put = (d, y) => line.push([V(s.dir.x * d, y + LIFT, s.dir.z * d), across])
  if (s.id === 'hackathons') {
    // from the altar, over the summit and down the great stair
    const steps = 20
    const top = 3.75
    for (const z of [0, top]) put(SITE_R - z, 8)
    for (let i = 0; i < steps; i++) {
      const z = top + i * 0.56
      const y = 8 - i * 0.4
      put(SITE_R - z - LIFT, y)
      put(SITE_R - z - 0.56 - LIFT, y)
    }
  }
  for (let d = SITE_R - ROAD_START[s.id]; d > PLAZA_R + 0.2; d -= 1) put(d, heightAt(s.dir.x * d, s.dir.z * d) + 0.085)
  put(PLAZA_R + 0.1, 0.09)
  put(PLAZA_R - 0.05, 0.2)
  for (let d = PLAZA_R - 1; d > 2.2; d -= 1) put(d, 0.2)
  return line
}

/** Everything carved in the valley, as one geometry, plus each road's points for the energy to follow. */
export function buildBands(ctx) {
  const ribbons = new Ribbons()
  const roads = {}
  SITES.forEach((s, site) => {
    const matrix = new THREE.Matrix4().makeRotationY(s.rot).setPosition(s.x, 0, s.z)
    for (const [line, width, from, to, inWorld] of carvings(s.id, ctx)) ribbons.add(line, width, { matrix: inWorld ? null : matrix, site, from, to })
    const road = roadLine(s, ctx.terrainHeight)
    ribbons.add(road, 0.9, { site, road: 1 })
    roads[s.id] = { points: road.map(([p]) => p), at: ribbons.lengths }
  })
  // the ring around the obelisk: one arc per temple, reached at the very end of its road
  SITES.forEach((s, site) => {
    const a = Math.atan2(s.dir.x, s.dir.z)
    for (const side of [1, -1]) ribbons.add(floorRing(0.2, 4.6, a, a + side * 0.46), 0.75, { site, from: 0.93, to: 1, road: 1 })
  })
  return { geometry: ribbons.geometry(), roads }
}
