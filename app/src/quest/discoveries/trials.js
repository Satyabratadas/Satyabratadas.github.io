// Ziggurat of Trials: the trophies have always stood on the summit. Wake each one, from the card,
// by touching it, or simply by walking up to it.
import * as THREE from 'three'
import { HACKATHONS } from '../../world/data.js'
import { glowColor } from '../world.js'
import { damp } from '../../shared/motion.js'

const COLOR = { gold: '#ffbf4d', silver: '#bcd8ff' }

/** A column of light that fades toward its top. */
function lightColumn() {
  const g = new THREE.CylinderGeometry(0.5, 0.32, 2.6, 20, 1, true).translate(0, 1.3, 0)
  const color = new Float32Array(g.attributes.position.count * 3)
  for (let i = 0; i < color.length / 3; i++) color.fill((1 - g.attributes.uv.getY(i)) ** 2, i * 3, i * 3 + 3)
  g.setAttribute('color', new THREE.BufferAttribute(color, 3))
  return g
}

export function trials(table, ui, { trophies, emitWorld }) {
  const column = lightColumn()
  const ring = new THREE.RingGeometry(0.44, 0.54, 32).rotateX(-Math.PI / 2)
  const items = HACKATHONS.map((h, i) => {
    const at = table.group.worldToLocal(new THREE.Vector3(trophies[i].x, table.group.position.y, trophies[i].z))
    const color = glowColor(COLOR[h.tier], 0.8)
    const light = new THREE.Mesh(column, new THREE.MeshBasicMaterial({ color, vertexColors: true, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide }))
    light.position.copy(at).setY(0.55)
    light.visible = false
    const halo = table.glow(ring, COLOR[h.tier], 1.4)
    halo.mesh.position.copy(at).setY(0.02)
    // a clear box around the trophy, so it can be pointed at
    const touch = new THREE.Mesh(new THREE.BoxGeometry(1, 1.9, 1), new THREE.MeshBasicMaterial({ visible: false }))
    touch.position.copy(at).setY(0.95)
    table.group.add(light, touch)
    return { h, i, at, light, halo, object: touch, level: 0, awake: false }
  })
  const short = (h) => h.name.split(' — ')
  const count = () => items.filter((o) => o.awake).length

  function wake(o, quiet = false) {
    if (o.awake) return
    o.awake = true
    o.light.visible = true
    o.halo.to(1)
    if (quiet) return
    table.sound.play(count() === items.length ? 'solved' : 'fits')
    table.sparks(o.at.x, 1.5, o.at.z, COLOR[o.h.tier], 22, 2.2)
  }

  function choose(o) {
    if (o.awake) return
    wake(o)
    ui.say(`<b>${o.h.name}</b> · ${o.h.result}`, 'good')
    refresh()
    if (count() === items.length) table.wait(1.4).then(ui.won)
  }
  const refresh = () => ui.offer(items.map((o) => ({ label: short(o.h).at(-1), act: () => choose(o), object: o.object, used: o.awake })))
  const wins = HACKATHONS.filter((h) => h.tier === 'gold').length

  return {
    title: 'Six sleeping trophies',
    task: 'Each trophy on this summit stands for a hackathon. Wake them, in any order.',
    view: { w: 7, h: 3.6, centre: [0, 1, 0.4], eye: [0.1, 0.42, 1] },
    stand: null,
    reward: {
      text: `<b>${HACKATHONS.length} hackathons, ${wins} wins.</b> Among them, first place overall at Gator Hack V, for Albie.`,
      read: 'Read about the trials',
    },
    /** Trophies stay awake between visits to the card, and after the visitor has woken them all. */
    restore: () => items.forEach((o) => wake(o, true)),
    begin() {
      if (count() === items.length) {
        for (const o of items) {
          o.awake = false
          o.halo.to(0)
        }
      }
      refresh()
    },
    async solve() {
      for (const o of items) {
        choose(o)
        await table.wait(0.45)
      }
    },
    /** Walking up to a trophy wakes it too. */
    approach(hero, tell) {
      if (hero.y < table.group.position.y - 0.5) return
      table.group.worldToLocal(_h.copy(hero))
      for (const o of items) {
        if (o.awake || Math.hypot(_h.x - o.at.x, _h.z - o.at.z) > 1.15) continue
        wake(o)
        tell(`<b>${o.h.name}</b><br>${o.h.result}`, count() === items.length)
      }
    },
    update(t, dt) {
      items.forEach((o, i) => {
        o.level = damp(o.level, o.awake ? 1 : 0, 3, dt)
        o.light.material.opacity = o.level * (0.17 + 0.05 * Math.sin(t * 2 + i))
        o.light.visible = o.level > 0.01
        o.light.rotation.y = t * 0.4 + i
        if (o.awake && Math.random() < dt * 1.6) emitWorld(o.at, COLOR[o.h.tier])
      })
    },
  }
}
const _h = new THREE.Vector3()
