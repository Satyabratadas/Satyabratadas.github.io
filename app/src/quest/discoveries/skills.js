// Garden of Runes: five fields, five tools without a home. Give each tool to the field it belongs to.
import * as THREE from 'three'
import { SKILLS } from '../../world/data.js'
import { Matching, toolsToPlace } from './rules.js'
import { easeBoth } from './kit.js'

const WAITING = new THREE.Vector3(0, 0.62, 0.95)

export function skills(table, ui) {
  const pairs = toolsToPlace(SKILLS)
  const game = new Matching(pairs)
  const fields = SKILLS.map((s, i) => {
    const a = (i - (SKILLS.length - 1) / 2) * 0.62
    const group = new THREE.Group()
    group.position.set(Math.sin(a) * 1.5, 0, 0.35 - Math.cos(a) * 1.35)
    group.rotation.y = -a * 0.55
    table.group.add(group)
    table.box(0.66, 1.02, 0.18, table.mat.smooth, group).position.y = 0.51
    const parts = s.title.split(/,? & | & |, /)
    const words = parts.length > 1 ? parts : s.title.split(' ')
    const name = table.plaque(words.slice(0, 2).map((text) => ({ text: text.toUpperCase(), size: 36 })), 0.6, 0.3, group, { px: 330 })
    name.position.set(0, 0.42, 0.093)
    const rune = table.glow(new THREE.RingGeometry(0.1, 0.14, 6), s.color, 1.1, group)
    rune.mesh.position.set(0, 0.8, 0.094)
    return { i, s, group, rune }
  })
  const tools = pairs.map(([name, field]) => {
    const group = new THREE.Group()
    table.group.add(group)
    table.box(0.6, 0.26, 0.12, table.mat.marble, group)
    const face = table.plaque(name, 0.56, 0.22, group, { px: 330, bg: '#eadfc8' })
    face.position.z = 0.062
    const f = fields[field].group
    return { name, field, group, home: new THREE.Vector3(0, 0.13, 0.3).applyEuler(f.rotation).add(f.position), turn: f.rotation.y }
  })
  const total = SKILLS.reduce((n, s) => n + s.items.length, 0)
  let moving = false

  const ask = () => ui.say(`Where does <b>${game.item}</b> belong?`)
  const refresh = () => ui.offer(game.done ? [] : fields.map((f) => ({ label: f.s.title, act: () => give(f), object: f.group, used: f.taken })))

  async function give(f) {
    if (moving || game.done) return
    const tool = tools[game.at]
    if (!game.offer(f.i)) {
      ui.say(`<b>${tool.name}</b> does not belong to ${f.s.title}. Try another stone.`, 'bad')
      return table.refuse(f.group)
    }
    moving = true
    f.taken = true
    f.rune.to(1)
    table.sound.play('turn')
    refresh()
    const from = tool.group.position.clone()
    await table.move(0.45, (k) => {
      const e = easeBoth(k)
      tool.group.position.lerpVectors(from, tool.home, e)
      tool.group.position.y += Math.sin(k * Math.PI) * 0.3
      tool.group.rotation.y = tool.turn * e
    })
    table.sound.play('fits')
    table.sparks(tool.home.x, 0.3, tool.home.z, f.s.color, 12)
    moving = false
    if (!game.done) return ask()
    ui.say('Every tool has its place.', 'good')
    await table.wait(0.8)
    table.sound.play('solved')
    ui.won()
  }

  return {
    title: 'A place for every tool',
    task: null,
    view: { w: 4, h: 2.3, centre: [0, 0.5, 0.1], eye: [0, 0.42, 1] },
    stand: [2.9, 0.8],
    reward: {
      text: `<b>${pairs.length} of the ${total} tools carved in this garden.</b> Each field has its own menhir around the tree.`,
      read: 'See every rune',
    },
    begin() {
      game.at = 0
      moving = false
      for (const f of fields) {
        f.taken = false
        f.rune.to(0.25)
      }
      for (const tool of tools) {
        tool.group.rotation.y = 0
        tool.group.position.copy(WAITING)
        tool.group.scale.setScalar(0.001)
      }
      ask()
      refresh()
    },
    async solve() {
      while (!game.done) {
        await give(fields[game.answer])
        await table.wait(0.1)
      }
    },
    update(t, dt) {
      tools.forEach((tool, i) => {
        const shown = i <= game.at ? 1 : 0.001
        const s = tool.group.scale.x
        tool.group.scale.setScalar(s + (shown - s) * (1 - Math.exp(-10 * dt)))
        tool.group.visible = s > 0.01
        if (i === game.at && !moving) tool.group.position.y = WAITING.y + (table.calm ? 0 : Math.sin(t * 2.2) * 0.04)
      })
    },
  }
}
