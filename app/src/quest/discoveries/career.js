// Hall of Chronicles: one stone per employer, out of order. Pick them from first to latest and
// each takes its step on a stair that rises toward today.
import * as THREE from 'three'
import { EXPERIENCE } from '../../world/data.js'
import { chapters, shuffled } from './rules.js'
import { easeBoth } from './kit.js'

const W = 0.7

export function career(table, ui) {
  const list = chapters(EXPERIENCE)
  const n = list.length
  const pitch = 4.6 / n
  const column = (i) => (i - (n - 1) / 2) * pitch
  const rise = (i) => 0.12 + i * 0.1
  const order = shuffled(n)

  const steps = list.map((c, i) => {
    const h = rise(i)
    const block = table.box(pitch * 0.97, h, 0.62, table.mat.stoneDark)
    block.position.set(column(i), h / 2, -0.55)
    const line = table.glow(new THREE.BoxGeometry(pitch * 0.9, 0.025, 0.02), '#ffb347', 1.3)
    line.mesh.position.set(column(i), h - 0.03, -0.235)
    return { block, line }
  })
  const stones = list.map((c, i) => {
    const group = new THREE.Group()
    table.group.add(group)
    table.box(W, 0.52, 0.13, i === n - 1 ? table.mat.marble : table.mat.smooth, group).position.y = 0.26
    const name = table.plaque(c.company.split(', ').pop().replace(' Software Pvt Ltd', '').replace(' Document Solutions', '').replace('University of Florida', 'U. of Florida').split(' ').reduce((lines, w) => {
      // two short lines read better than one long one
      if (lines.length && (lines.at(-1) + w).length < 9) lines[lines.length - 1] += ` ${w}`
      else lines.push(w)
      return lines
    }, []).slice(0, 2).map((text) => ({ text, size: 34 })), W * 0.94, 0.4, group, { px: 300 })
    name.position.set(0, 0.28, 0.067)
    const year = table.plaque(c.year, W * 0.6, 0.17, group, { px: 260, bg: '#e8d8b4' })
    year.position.set(0, 0.6, 0.05)
    return { c, i, group, year, home: [column(order.indexOf(i)), 0, 0.42] }
  })
  let next = 0

  async function pick(s) {
    if (s.placed || s.busy || next >= n) return
    if (s.i !== next) {
      ui.say(next ? `<b>${s.c.company}</b> came later than that. What followed ${list[next - 1].company}?` : `<b>${s.c.company}</b> was not the first. Where did it begin?`, 'bad')
      s.busy = true
      await table.refuse(s.group)
      s.busy = false
      return
    }
    s.placed = true
    next++
    ui.say(`<b>${s.c.start} – ${s.c.end}</b> · ${s.c.company}`, 'good')
    refresh()
    table.sound.play('turn')
    const from = s.group.position.clone()
    const to = new THREE.Vector3(column(s.i), rise(s.i), -0.52)
    await table.move(0.5, (k) => {
      const e = easeBoth(k)
      s.group.position.lerpVectors(from, to, e)
      s.group.position.y += Math.sin(k * Math.PI) * 0.75
    })
    s.group.position.copy(to)
    table.sound.play('fits')
    table.sparks(to.x, to.y, -0.2, '#ffc266', 8, 1)
    steps[s.i].line.to(1)
    s.year.visible = true
    await table.move(0.25, (k) => s.year.scale.setScalar(Math.max(0.01, easeBoth(k))))
    if (s.i !== n - 1) return
    table.sound.play('solved')
    ui.won()
  }

  const refresh = () => ui.offer(order.map((i) => ({ label: stones[i].c.company, act: () => pick(stones[i]), object: stones[i].group, used: stones[i].placed })))

  return {
    title: 'The order of chapters',
    task: 'The steles have been mixed up. Choose them from the first chapter to the latest.',
    view: { w: 5.1, h: 2.4, centre: [0, 0.45, 0], eye: [0, 0.5, 1] },
    stand: [3.6, 0.9],
    reward: {
      text: `<b>${n} chapters, ${list[0].start} to today.</b> From ${EXPERIENCE[0].role} at ${EXPERIENCE[0].company} to ${EXPERIENCE.at(-1).role} at the ${EXPERIENCE.at(-1).company}.`,
      read: 'Read every stele',
    },
    begin() {
      next = 0
      for (const s of stones) {
        s.placed = s.busy = false
        s.group.position.set(...s.home)
        s.year.visible = false
      }
      for (const s of steps) s.line.to(0)
      refresh()
    },
    async solve() {
      while (next < n) {
        pick(stones[next])
        await table.wait(0.42)
      }
    },
  }
}
