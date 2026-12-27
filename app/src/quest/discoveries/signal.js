// Signal Tower: a beam of light, three bronze mirrors and a small copy of the tower. The light
// really reflects, so every turn shows where it would go.
import * as THREE from 'three'
import { PROFILE } from '../../world/data.js'
import { BEAM, MIRROR_STEPS, traceBeam } from './rules.js'
import { glowColor } from '../world.js'
import { settle } from './kit.js'

const LEVEL = 0.42 // height of the beam above the table
const TURN = Math.PI / MIRROR_STEPS
const X = new THREE.Vector3(1, 0, 0)
const _d = new THREE.Vector3()

export function signal(table, ui, { beacon }) {
  // where the light comes from
  table.drum(0.17, 0.22, LEVEL - 0.14, table.mat.stoneDark, table.group, 8).position.set(BEAM.from[0], (LEVEL - 0.14) / 2, BEAM.from[1])
  const source = table.glow(new THREE.OctahedronGeometry(0.15), '#ffc266', 1.8)
  source.mesh.position.set(BEAM.from[0], LEVEL, BEAM.from[1])
  // where it should arrive
  const tower = new THREE.Group()
  tower.position.set(BEAM.target.x, 0, BEAM.target.z)
  table.group.add(tower)
  table.drum(0.15, 0.2, 0.86, table.mat.stone, tower, 12).position.y = 0.43
  table.drum(0.22, 0.18, 0.08, table.mat.stoneDark, tower, 12).position.y = 0.9
  const eye = table.glow(new THREE.TorusGeometry(0.085, 0.022, 8, 24), '#ffc266', 1.6, tower)
  eye.mesh.position.set(0, LEVEL, 0.185)
  const flame = table.glow(new THREE.ConeGeometry(0.1, 0.26, 10), '#ff9a3d', 2, tower)
  flame.mesh.position.y = 1.07

  const mirrors = BEAM.mirrors.map((m) => {
    const group = new THREE.Group()
    group.position.set(m.x, 0, m.z)
    table.group.add(group)
    table.drum(0.2, 0.24, 0.12, table.mat.stoneDark, group, 16).position.y = 0.06
    const head = new THREE.Group()
    group.add(head)
    table.box(0.6, 0.5, 0.05, table.mat.bronze, head).position.y = LEVEL
    for (const side of [1, -1]) {
      const glass = table.mesh(new THREE.PlaneGeometry(0.52, 0.42), table.mat.silver, head)
      glass.position.set(0, LEVEL, side * 0.027)
      if (side < 0) glass.rotation.y = Math.PI
    }
    return { ...m, group, head, shown: m.step }
  })

  // the beam: one stretched box per stretch of light
  const rays = Array.from({ length: 9 }, () => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(1, 0.03, 0.03), new THREE.MeshBasicMaterial({ color: glowColor('#ffb347', 1.9) }))
    m.visible = false
    table.group.add(m)
    return m
  })
  const spot = table.glow(new THREE.SphereGeometry(0.05, 10, 8), '#fff0c8', 2)
  let solved = false
  let arrived = false

  function shine() {
    const { points, hit } = traceBeam({ ...BEAM, mirrors: mirrors.map((m) => ({ x: m.x, z: m.z, step: m.shown })) })
    rays.forEach((ray, i) => {
      ray.visible = i < points.length - 1
      if (!ray.visible) return
      const [a, b] = [points[i], points[i + 1]]
      _d.set(b[0] - a[0], 0, b[1] - a[1])
      ray.position.set((a[0] + b[0]) / 2, LEVEL, (a[1] + b[1]) / 2)
      ray.scale.x = _d.length()
      ray.quaternion.setFromUnitVectors(X, _d.normalize())
    })
    const end = points.at(-1)
    spot.mesh.position.set(end[0], LEVEL, end[1])
    arrived = hit
  }

  async function turn(m) {
    if (solved || m.busy) return
    m.busy = true
    const from = m.step
    m.step = (m.step + 1) % MIRROR_STEPS
    table.sound.play('turn')
    await table.move(0.26, (k) => {
      m.shown = from + settle(k)
      m.head.rotation.y = -m.shown * TURN
      shine()
    })
    m.shown = m.step
    shine()
    m.busy = false
    if (!arrived || solved) return
    solved = true
    ui.offer([])
    eye.to(1)
    flame.to(1)
    table.sound.play('fits')
    table.sparks(tower.position.x, 1.1, tower.position.z, '#ffc266', 26, 2.2)
    ui.say('The tower has the light.', 'good')
    beacon()
    await table.wait(1.3)
    table.sound.play('solved')
    ui.won()
  }

  const names = ['first', 'second', 'third']
  const refresh = () => ui.offer(mirrors.map((m, i) => ({ label: `Turn the ${names[i]} mirror`, act: () => turn(m), object: m.group })))

  return {
    title: 'Carry the light',
    task: 'Turn the three mirrors until the beam reaches the small tower.',
    view: { w: 4.4, h: 2.7, centre: [0, 0.3, 0], eye: [0, 0.95, 1] },
    stand: [3.2, 0.9],
    reward: {
      text: `<b>The signal is through.</b><br>${PROFILE.name} · ${PROFILE.location}`,
      links: [['Email', `mailto:${PROFILE.email}`], ['LinkedIn', PROFILE.linkedin], ['GitHub', PROFILE.github], ['Resume', PROFILE.resume]],
      read: 'All contact details',
    },
    begin() {
      solved = false
      BEAM.mirrors.forEach((m, i) => {
        mirrors[i].step = mirrors[i].shown = m.step
        mirrors[i].busy = false
        mirrors[i].head.rotation.y = -m.step * TURN
      })
      source.to(1)
      spot.to(1)
      eye.to(0)
      flame.to(0)
      shine()
      refresh()
    },
    async solve() {
      for (const [i, m] of mirrors.entries()) {
        while (!solved && m.step !== BEAM.mirrors[i].solved) {
          await turn(m)
          await table.wait(0.05)
        }
      }
    },
    update(t) {
      source.mesh.rotation.y = t
      spot.mesh.scale.setScalar(1 + 0.25 * Math.sin(t * 9))
    },
  }
}
