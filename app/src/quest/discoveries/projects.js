// Artisan's Gallery: a neural network carved into a wall, with its outer links broken. Join each
// signal to the project that listens to it, and the current flows again.
import * as THREE from 'three'
import { Matching, SIGNALS } from './rules.js'
import { glowColor } from '../world.js'
import { damp } from '../../shared/motion.js'

const LAYERS = [[-1.12, 4, 0.58], [-0.38, 3, 0.66], [0.38, 3, 0.66], [1.12, 4, 0.58]]
const FACE = -0.235 // the wall's front

const _m = new THREE.Matrix4()
const _q = new THREE.Quaternion()
const _s = new THREE.Vector3()
const _p = new THREE.Vector3()
const _d = new THREE.Vector3()
const _c = new THREE.Color()
const X = new THREE.Vector3(1, 0, 0)

export function projects(table, ui) {
  const game = new Matching(SIGNALS)
  /** Outputs stand in another order than the signals, so the links cross. */
  const outputs = [2, 0, 3, 1].map((i) => SIGNALS[i][1])
  const nodes = LAYERS.map(([x, count, gap]) => Array.from({ length: count }, (_, i) => new THREE.Vector3(x, 1.36 + ((count - 1) / 2 - i) * gap, FACE + 0.05)))
  const links = []
  for (let l = 0; l < 3; l++) nodes[l].forEach((a, i) => nodes[l + 1].forEach((b, j) => links.push({ l, i, j, a, b, level: 0, want: 0 })))
  const balls = nodes.flatMap((column, l) => column.map((p, i) => ({ l, i, p, level: 0, want: 0 })))

  const basic = () => new THREE.MeshBasicMaterial({ color: '#ffffff' })
  const linkMesh = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 0.02, 0.02), basic(), links.length)
  links.forEach(({ a, b }, i) => {
    _d.subVectors(b, a)
    _m.compose(_p.addVectors(a, b).multiplyScalar(0.5).setZ(FACE + 0.02), _q.setFromUnitVectors(X, _d.clone().normalize()), _s.set(_d.length(), 1, 1))
    linkMesh.setMatrixAt(i, _m)
  })
  const ballMesh = new THREE.InstancedMesh(new THREE.SphereGeometry(0.085, 16, 12), basic(), balls.length)
  balls.forEach(({ p }, i) => ballMesh.setMatrixAt(i, _m.makeTranslation(p.x, p.y, p.z)))
  // what runs through the finished links
  const pulses = Array.from({ length: 14 }, (_, i) => ({ k: i / 14, route: null }))
  const pulseMesh = new THREE.InstancedMesh(new THREE.SphereGeometry(0.034, 8, 6), new THREE.MeshBasicMaterial({ color: glowColor('#fff2cf', 2.2) }), pulses.length)
  for (const m of [linkMesh, ballMesh, pulseMesh]) {
    m.frustumCulled = false
    table.group.add(m)
  }

  const label = (text, x, y, side) => {
    const words = text.split(' ')
    const lines = words.length > 1 ? [words.slice(0, -1).join(' '), words.at(-1)] : words
    const m = table.plaque(lines.map((t) => ({ text: t, size: 29 })), 0.92, 0.44, table.group, { px: 240 })
    m.position.set(x + side * 0.63, y, FACE + 0.006)
    return m
  }
  SIGNALS.forEach(([name], i) => label(name, nodes[0][i].x, nodes[0][i].y, -1))
  const ends = outputs.map((name, i) => ({ name, i, object: label(name, nodes[3][i].x, nodes[3][i].y, 1) }))
  let joined = []

  const showNow = () => {
    for (const b of balls) if (b.l === 0) b.want = b.i < game.at ? 1 : b.i === game.at ? 0.8 : 0.1
  }

  async function join(end) {
    if (game.done) return
    const input = game.at
    if (!game.offer(end.name)) {
      ui.say(`Not that one. Which project works with <b>${game.item.toLowerCase()}</b>?`, 'bad')
      return table.refuse(end.object)
    }
    joined.push([input, end.i])
    for (const link of links) {
      if ((link.l === 0 && link.i === input) || (link.l === 2 && link.j === end.i)) link.want = 1
      if (link.l === 1) link.want = 0.35 + 0.16 * joined.length
    }
    for (const b of balls) {
      if (b.l === 3 && b.i === end.i) b.want = 1
      if (b.l === 1 || b.l === 2) b.want = 0.3 + 0.17 * joined.length
    }
    showNow()
    table.sound.play('fits')
    const p = nodes[3][end.i]
    table.sparks(p.x, p.y, p.z + 0.1, '#ffc266', 12)
    refresh()
    if (!game.done) return ask()
    ui.say('Every link holds. The network is awake.', 'good')
    await table.wait(1.1)
    table.sound.play('solved')
    ui.won()
  }

  const ask = () => ui.say(`Signal ${game.at + 1} of ${SIGNALS.length}: <b>${game.item.toLowerCase()}</b>. Which project listens to it?`)
  const refresh = () => ui.offer(game.done ? [] : ends.map((e) => ({ label: e.name, act: () => join(e), object: e.object, used: joined.some(([, o]) => o === e.i) })))

  return {
    title: 'The broken network',
    task: null, // the first question says it all
    view: { w: 4.7, h: 2.7, centre: [0, 1.36, -0.2], eye: [0, 0.12, 1] },
    stand: [3.3, 1.2],
    reward: {
      text: '<b>The network runs again.</b> Speech, satellite images, research papers and live shortage data: four very different signals, four projects in this gallery.',
      read: 'See all the works',
    },
    begin() {
      game.at = 0
      joined = []
      for (const link of links) link.want = link.l === 1 ? 0.3 : 0
      for (const b of balls) b.want = b.l === 1 || b.l === 2 ? 0.3 : 0.1
      for (const p of pulses) p.route = null
      showNow()
      ask()
      refresh()
    },
    async solve() {
      while (!game.done) {
        join(ends.find((e) => e.name === game.answer))
        await table.wait(0.6)
      }
    },
    update(t, dt) {
      links.forEach((l, i) => {
        l.level = damp(l.level, l.want, 6, dt)
        linkMesh.setColorAt(i, _c.set('#3a2818').lerp(glowColor('#ffab3d', 0.62), l.level * (l.want === 1 ? 0.8 + 0.2 * Math.sin(t * 5 + i) : 1)))
      })
      balls.forEach((b, i) => {
        b.level = damp(b.level, b.want, 6, dt)
        const beat = b.l === 0 && b.i === game.at && !game.done ? 0.75 + 0.25 * Math.sin(t * 6) : 1
        ballMesh.setColorAt(i, _c.set('#5a4028').lerp(glowColor('#ffbe55', 1.1), b.level * beat))
      })
      linkMesh.instanceColor.needsUpdate = ballMesh.instanceColor.needsUpdate = true
      pulses.forEach((p, i) => {
        p.k += dt * 0.62
        if (!p.route || p.k >= 1) {
          p.k %= 1
          p.route = joined.length ? [joined[i % joined.length][0], Math.floor(Math.random() * 3), Math.floor(Math.random() * 3), joined[i % joined.length][1]] : null
        }
        if (!p.route) return pulseMesh.setMatrixAt(i, _m.makeScale(0, 0, 0))
        const at = p.k * 3
        const l = Math.min(2, Math.floor(at))
        _p.lerpVectors(nodes[l][p.route[l]], nodes[l + 1][p.route[l + 1]], at - l)
        pulseMesh.setMatrixAt(i, _m.makeTranslation(_p.x, _p.y, FACE + 0.05))
      })
      pulseMesh.instanceMatrix.needsUpdate = true
    },
  }
}
