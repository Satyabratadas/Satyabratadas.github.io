// Shrine of Origins: the globe seen from above the shortest route between two cities. Turn both
// needles until they point at each other, and the route lights up.
import * as THREE from 'three'
import { EDUCATION } from '../../world/data.js'
import { CITIES, routeView } from './rules.js'
import { easeBoth, settle } from './kit.js'

const R = 1.45
const TURN = Math.PI / 4

/** Meridians, parallels and the outline of the globe, as carved lines on a clear ground. */
function globeLines(view) {
  const size = 768
  const c = document.createElement('canvas')
  c.width = c.height = size
  const g = c.getContext('2d')
  const px = (size / 2) * 0.97
  const draw = (points, width, alpha) => {
    for (const [offset, color] of [[2, `rgba(255, 246, 224, ${alpha * 0.6})`], [0, `rgba(58, 38, 20, ${alpha})`]]) {
      g.lineWidth = width
      g.strokeStyle = color
      g.beginPath()
      let down = false
      for (const p of points) {
        if (p) g[down ? 'lineTo' : 'moveTo'](size / 2 + p[0] * px, size / 2 - p[1] * px + offset)
        down = Boolean(p)
      }
      g.stroke()
    }
  }
  const range = (from, to, step) => Array.from({ length: Math.round((to - from) / step) + 1 }, (_, i) => from + i * step)
  for (const lon of range(-180, 150, 30)) draw(range(-90, 90, 3).map((lat) => view.project({ lat, lon })), 2, 0.5)
  for (const lat of range(-60, 75, 15)) draw(range(-180, 180, 4).map((lon) => view.project({ lat, lon })), lat ? 2 : 4, lat ? 0.45 : 0.75)
  draw(range(0, 360, 4).map((a) => [Math.cos((a * Math.PI) / 180), Math.sin((a * Math.PI) / 180)]), 5, 0.85)
  const t = new THREE.CanvasTexture(c)
  t.colorSpace = THREE.SRGBColorSpace
  t.anisotropy = 8
  return t
}

function needle() {
  const s = new THREE.Shape([[0.36, 0], [0.12, 0.13], [0.12, 0.05], [-0.22, 0.05], [-0.28, 0.11], [-0.28, -0.11], [-0.22, -0.05], [0.12, -0.05], [0.12, -0.13]].map((p) => new THREE.Vector2(...p)))
  return new THREE.ExtrudeGeometry(s, { depth: 0.05, bevelEnabled: true, bevelSize: 0.012, bevelThickness: 0.012, bevelSegments: 1 }).rotateX(-Math.PI / 2)
}

export function origins(table, ui) {
  const view = routeView(CITIES.kolkata, CITIES.gainesville)
  const map = new THREE.Mesh(new THREE.CircleGeometry(R / 0.97, 48), new THREE.MeshStandardMaterial({ map: globeLines(view), transparent: true, roughness: 0.95, polygonOffset: true, polygonOffsetFactor: -2 }))
  map.rotation.x = -Math.PI / 2
  map.position.y = 0.006
  map.receiveShadow = true
  table.group.add(map)

  const shape = needle()
  const dull = table.mat.gold.clone() // polished gold would only show the sun's glare
  dull.roughness = 0.62
  const stones = [
    { key: 'kolkata', x: -view.reach * R, home: 0, from: 3 },
    { key: 'gainesville', x: view.reach * R, home: Math.PI, from: 2 },
  ].map((s) => {
    const group = new THREE.Group()
    group.position.set(s.x, 0, 0)
    table.group.add(group)
    table.drum(0.27, 0.3, 0.3, table.mat.stoneDark, group, 10).position.y = 0.15
    const ring = table.glow(new THREE.TorusGeometry(0.275, 0.018, 6, 30).rotateX(Math.PI / 2), '#ffb347', 1.1, group)
    ring.mesh.position.y = 0.305
    const head = table.mesh(shape, dull, group)
    head.position.y = 0.33
    const name = table.plaque(CITIES[s.key].name.toUpperCase(), 0.98, 0.26, table.group)
    name.position.set(s.x * 0.86, 0.1, 1.05)
    name.rotation.x = -0.75
    return { ...s, group, ring, head, step: s.from }
  })

  // the route, drawn from both ends toward the middle
  const height = 1.05
  const curve = new THREE.QuadraticBezierCurve3(new THREE.Vector3(stones[0].x, 0.36, 0), new THREE.Vector3(0, height * 2 - 0.36, 0), new THREE.Vector3(stones[1].x, 0.36, 0))
  const halves = [0, 1].map((side) => {
    const points = Array.from({ length: 25 }, (_, i) => curve.getPointAt(side ? 1 - i / 48 : i / 48))
    const g = table.glow(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points), 40, 0.017, 6), '#ffb347', 1.5)
    g.count = g.mesh.geometry.index.count
    g.shown = 0
    return g
  })
  const traveller = table.glow(new THREE.SphereGeometry(0.05, 12, 8), '#fff0c8', 2.2)
  traveller.mesh.visible = false
  let solved = false
  let flight = 0

  const aligned = (s) => s.step === 0
  const place = (s) => (s.head.rotation.y = s.home - s.step * TURN)

  async function turn(s) {
    if (solved || s.busy) return
    s.busy = true
    const from = s.home - s.step * TURN
    s.step = (s.step + 7) % 8
    table.sound.play('turn')
    refresh()
    await table.move(0.34, (k) => (s.head.rotation.y = from + TURN * settle(k)))
    place(s)
    s.busy = false
    s.ring.to(aligned(s) ? 1 : 0)
    if (aligned(s)) {
      table.sound.play('fits')
      table.sparks(s.x, 0.35, 0, '#ffc266', 14)
      ui.say(stones.every(aligned) ? 'The two needles meet.' : `<b>${CITIES[s.key].name}</b> points the right way. Now the other one.`, 'good')
    }
    if (!stones.every(aligned)) return
    solved = true
    ui.offer([])
    await table.wait(1)
    table.sound.play('solved')
    ui.won()
  }

  const refresh = () => ui.offer(stones.map((s) => ({ label: `Turn ${CITIES[s.key].name}`, act: () => turn(s), object: s.group, used: solved })))

  const [masters, bachelors] = EDUCATION
  return {
    title: 'Two cities, one line',
    task: 'Seen from above the pole, the way from Kolkata to Gainesville is a straight line. Turn both needles until they point at each other.',
    view: { w: 3.7, h: 2.6, centre: [0, 0.35, 0.1], eye: [0, 0.85, 1] },
    stand: [2.75, 0.5],
    reward: {
      text: `<b>Kolkata to Gainesville: ${(Math.round(view.km / 10) * 10).toLocaleString('en-US')} km.</b> Along the way: a ${bachelors.degree.replace('B.Tech', 'B.Tech degree')} (${bachelors.period}) and an ${masters.degree} at the ${masters.school} (${masters.period}).`,
      read: 'Read the full story',
    },
    begin() {
      solved = false
      traveller.mesh.visible = false
      for (const s of stones) {
        s.step = s.from
        s.busy = false
        s.ring.to(0)
        place(s)
      }
      refresh()
    },
    async solve() {
      while (!solved) {
        const s = stones.find((o) => !aligned(o))
        if (!s) break
        await turn(s)
        await table.wait(0.12)
      }
    },
    update(t, dt) {
      halves.forEach((g, i) => {
        const on = aligned(stones[i]) && !stones[i].busy
        g.shown = Math.max(0, Math.min(1, g.shown + (on ? dt * 2.2 : -dt * 4)))
        g.mesh.geometry.setDrawRange(0, Math.floor((g.count / 6) * easeBoth(g.shown)) * 6)
        g.to(solved ? 1 : 0.55)
      })
      if (!solved || halves.some((g) => g.shown < 1)) return
      traveller.mesh.visible = true
      traveller.to(1)
      flight = (flight + dt * 0.3) % 1
      curve.getPointAt(easeBoth(flight), traveller.mesh.position)
    },
  }
}
