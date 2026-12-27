import * as THREE from 'three'
import { TONE } from './kit.js'
import { BOWL, PAPERS, STATUS_TEXT, STEPS, descend, largestGap, loss, stepText } from './summariq.data.js'

const V = (x, y, z) => new THREE.Vector3(x, y, z)
const REPO = 'https://github.com/Satyabratadas/SummarIQ'
const SERIF = '"STIX Two Math", "Cambria Math", "Times New Roman", serif'
const ADDED = '#4ade80'
const MARK = { same: '#94a3b8', added: ADDED, changed: ADDED }

/** Draws the small token notation of summariq.data.js. Returns the width; pass measure to only measure. */
export function drawMath(g, tokens, x, y, size, ink, measure = false) {
  const from = x
  for (const k of tokens) {
    const color = k.add ? ADDED : ink
    const font = `${/^[A-Za-zθβηλε]$/.test(k.text) ? 'italic ' : ''}${size}px ${SERIF}`
    g.font = font
    const w = g.measureText(k.text).width
    g.font = `${size * 0.62}px ${SERIF}`
    const low = Math.max(k.sub ? g.measureText(k.sub).width : 0, k.sup ? g.measureText(k.sup).width : 0)
    const lead = k.root ? size * 0.5 : 0
    if (!measure) {
      g.fillStyle = g.strokeStyle = color
      g.lineWidth = Math.max(1.2, size * 0.045)
      g.fillText(k.sub ?? '', x + lead + w, y + size * 0.22)
      g.fillText(k.sup ?? '', x + lead + w, y - size * 0.4)
      g.font = font
      g.fillText(k.text, x + lead, y)
      if (k.hat) {
        const mid = x + lead + w * 0.54
        const top = y - size * 0.56
        g.beginPath()
        g.moveTo(mid - size * 0.15, top)
        g.lineTo(mid, top - size * 0.13)
        g.lineTo(mid + size * 0.15, top)
        g.stroke()
      }
      if (k.root) {
        g.beginPath()
        g.moveTo(x + size * 0.04, y - size * 0.18)
        g.lineTo(x + size * 0.16, y - size * 0.24)
        g.lineTo(x + size * 0.29, y + size * 0.16)
        g.lineTo(x + size * 0.44, y - size * 0.82)
        g.lineTo(x + lead + w + low + size * 0.05, y - size * 0.82)
        g.stroke()
      }
      if (k.add) g.fillRect(x, y + size * 0.42, lead + w + low, Math.max(2, size * 0.06)) // underlined, so colour is not the only sign
    }
    x += lead + w + low
  }
  return x - from
}

export default function summariq(kit) {
  return {
    accent: '#2dd4bf',
    links: [['Video of the first version', 'https://youtu.be/uZSs3ksrZ98'], ...PAPERS.map((p) => [`${p.short} paper`, p.url])],
    fit: { r: 6.7, depth: 1.7, h: 8.1, yaw: 0, pitch: 0.05, maxYaw: 0.8 },
    base: 6.6,
    steps: [papers(kit), race(kit)],
  }
}

/* ------------------------------------------------------------ the two papers, line by line */

function papers(kit) {
  const group = kit.stage()
  const W = 5.6
  const H = 5.5
  const Y = 5.25
  const PX = 150
  let line = 6
  const rowY = (i) => 1.42 + i * 0.57 // distance from the top of a sheet

  const sheet = (side) => {
    const p = PAPERS[side]
    const draw = (g, w) => {
      g.fillStyle = 'rgba(236, 242, 250, 0.96)'
      g.beginPath()
      g.roundRect(0, 0, w, H * PX, 14)
      g.fill()
      g.fillStyle = '#0f172a'
      g.font = `700 ${0.27 * PX}px "Bricolage Grotesque", system-ui, sans-serif`
      g.fillText(p.short, 0.32 * PX, 0.5 * PX)
      g.font = `400 ${0.17 * PX}px Inter, system-ui, sans-serif`
      g.fillStyle = '#475569'
      g.fillText(p.title, 0.32 * PX, 0.78 * PX)
      g.fillText(`arXiv ${p.id}`, 0.32 * PX, 1.02 * PX)
      STEPS.forEach((s, i) => {
        const y = rowY(i) * PX
        const tokens = side ? s.b : s.a
        const on = i === line
        if (on) {
          g.fillStyle = s.status === 'same' ? '#cbd5e1' : '#bbf7d0'
          g.beginPath()
          g.roundRect(0.16 * PX, y - 0.27 * PX, w - 0.32 * PX, 0.5 * PX, 8)
          g.fill()
        }
        g.font = `600 ${0.15 * PX}px Inter, system-ui, sans-serif`
        g.fillStyle = '#64748b'
        g.fillText(String(i + 1), 0.28 * PX, y + 0.05 * PX)
        if (tokens) paint(g, tokens, 0.56 * PX, y + 0.05 * PX, w - 0.8 * PX)
        else {
          g.fillStyle = '#64748b'
          g.fillText('No such line', 0.56 * PX, y + 0.05 * PX)
        }
      })
    }
    const mesh = kit.board(W, H, PX, draw, group)
    mesh.material.color.setScalar(0.76) // white paper would set off the glow
    mesh.position.set(side ? 3.72 : -3.72, Y, 0)
    mesh.rotation.y = side ? -0.32 : 0.32
    return mesh
  }
  // dark ink on paper; the green used on the dark strip is too light here
  const paint = (g, tokens, x, y, room) => {
    let size = 0.32 * PX
    const need = drawMath(g, tokens, x, y, size, '#0f172a', true)
    if (need > room) size *= room / need
    drawMath(g, tokens.map((k) => ({ ...k, add: false })), x, y, size, '#0f172a')
  }
  const sheets = [sheet(0), sheet(1)]

  // the chosen line, large, one above the other
  const strip = kit.board(10.6, 2.1, 130, (g, w, h) => {
    const s = STEPS[line]
    g.fillStyle = 'rgba(6, 12, 28, 0.92)'
    g.strokeStyle = MARK[s.status]
    g.lineWidth = 3
    g.beginPath()
    g.roundRect(2, 2, w - 4, h - 4, 18)
    g.fill()
    g.stroke()
    const rows = [s.a, s.b]
    let size = 62
    for (const r of rows) if (r) size = Math.min(size, (62 * (w - 210)) / drawMath(g, r, 0, 0, 62, '#fff', true))
    rows.forEach((r, i) => {
      const y = h * (i ? 0.76 : 0.34)
      g.font = '700 27px "Bricolage Grotesque", system-ui, sans-serif'
      g.fillStyle = '#94a3b8'
      g.fillText(PAPERS[i].short, 30, y)
      if (r) drawMath(g, r, 165, y, size, '#f1f5f9')
      else {
        g.font = '400 32px Inter, system-ui, sans-serif'
        g.fillText('No such line', 165, y)
      }
    })
  }, group)
  strip.position.set(0, 1.12, 1.6)

  // a beam from the line in one paper to the same line in the other
  const beam = kit.mesh(new THREE.CylinderGeometry(0.035, 0.035, 1, 8).rotateZ(Math.PI / 2), kit.flat('#ffffff', { k: 1.6 }), group)
  const badge = kit.label('', { size: 0.3, plate: true }, group)
  const pulse = kit.mesh(new THREE.SphereGeometry(0.1, 12, 10), kit.flat('#ffffff', { k: 2 }), group)
  const ends = [V(0, 0, 0), V(0, 0, 0)]
  const choose = (i) => {
    line = i
    const s = STEPS[i]
    sheets.forEach((m, side) => {
      m.redraw()
      const edge = side ? -W / 2 : W / 2
      ends[side].set(m.position.x + edge * Math.cos(m.rotation.y), Y + H / 2 - rowY(i), -edge * Math.sin(m.rotation.y))
    })
    strip.redraw()
    const color = MARK[s.status]
    beam.material.color.set(color).multiplyScalar(1.4)
    beam.position.lerpVectors(ends[0], ends[1], 0.5)
    beam.scale.x = ends[0].distanceTo(ends[1])
    badge.set({ same: '=', added: '+ new', changed: '≠ changed' }[s.status], color)
    badge.position.copy(beam.position).setZ(beam.position.z + 0.3)
  }
  choose(line)
  return {
    name: 'Line by line',
    group,
    basis: 'Saved result.',
    source: ['SummarIQ’s own comparison, from', ['its repository', `${REPO}/blob/main/src/examples.json`], '. The equations belong to the two papers linked above.'],
    caption: () => stepText(line),
    controls: [
      { type: 'range', label: 'Line', min: 1, max: STEPS.length, get: () => line + 1, set: (v) => choose(v - 1), text: (v) => STATUS_TEXT[STEPS[v - 1].status] },
      { type: 'button', label: () => 'Next line', press: () => choose((line + 1) % STEPS.length) },
    ],
    picks: sheets.map((object, side) => {
      const row = (hit) => {
        const i = Math.round(((1 - hit.uv.y) * H - rowY(0)) / 0.57)
        return i >= 0 && i < STEPS.length ? i : null
      }
      return { object, text: (hit) => (row(hit) === null ? PAPERS[side].title : STEPS[row(hit)].what), press: (hit) => row(hit) !== null && choose(row(hit)) }
    }),
    update(dt, t) {
      pulse.visible = !kit.reduced
      if (kit.reduced) return
      pulse.position.lerpVectors(ends[0], ends[1], (t * 0.6) % 1)
    },
  }
}

/* ------------------------------------------------------------ run both rules */

function race(kit) {
  const group = kit.stage()
  group.position.set(-BOWL.cx, 0, -BOWL.cy)
  const lift = (x, y) => 0.5 + loss(x, y) * 0.2
  const RIM = 15.4 // just above the loss at the starting point
  // a round sheet stretched so that its edge has the same loss all the way round
  const dish = new THREE.RingGeometry(0, Math.sqrt(2 * RIM), 72, 16)
  const pos = dish.attributes.position
  for (let i = 0; i < pos.count; i++) {
    const x = BOWL.cx + pos.getX(i) / Math.sqrt(BOWL.kx)
    const y = BOWL.cy + pos.getY(i) / Math.sqrt(BOWL.ky)
    pos.setXYZ(i, x, lift(x, y), y)
  }
  dish.computeVertexNormals()
  kit.mesh(dish, kit.holo('#1d4ed8', { opacity: 0.22, side: THREE.DoubleSide }), group)
  // contour lines at equal loss, so the slope can be read
  const rings = []
  for (const level of [0.6, 2.4, 5.4, 9.6, RIM]) {
    for (let k = 0; k < 96; k++) {
      const pt = (a) => V(BOWL.cx + Math.sqrt((2 * level) / BOWL.kx) * Math.cos(a), 0, BOWL.cy + Math.sqrt((2 * level) / BOWL.ky) * Math.sin(a))
      const [a, b] = [pt((k / 96) * Math.PI * 2), pt(((k + 1) / 96) * Math.PI * 2)]
      rings.push(a.setY(lift(a.x, a.z) + 0.02), b.setY(lift(b.x, b.z) + 0.02))
    }
  }
  kit.lines(rings, '#60a5fa', { opacity: 0.6, k: 1.2 }, group)
  const zero = kit.label('zero', { size: 0.42, color: TONE.dim }, group)
  zero.position.set(0, lift(0, 0) - 0.5, 0)
  kit.mesh(new THREE.SphereGeometry(0.09, 12, 10), kit.flat('#cbd5e1'), group).position.set(0, lift(0, 0), 0)
  const goal = kit.label('lowest loss', { size: 0.42, color: TONE.dim }, group)
  goal.position.set(BOWL.cx, lift(BOWL.cx, BOWL.cy) - 0.75, BOWL.cy)

  const adam = descend()
  let decay = 0.03
  let eta = 1
  let other = null
  let walked = 0
  const make = (hex, r, side) => ({ balls: kit.instances(new THREE.SphereGeometry(r, 10, 8), kit.flat(hex, { k: 1.6 }), adam.length, group), name: kit.label('', { size: 0.5, align: side }, group) })
  const runs = [make(TONE.a, 0.13, 'left'), make(TONE.b, 0.1, 'right')]
  const m = new THREE.Matrix4()
  const draw = () => {
    const n = Math.min(adam.length, Math.ceil(walked))
    runs.forEach(({ balls, name }, i) => {
      const path = i ? other : adam
      balls.count = n
      path.slice(0, n).forEach(([x, y], k) => balls.setMatrixAt(k, m.makeTranslation(x, lift(x, y) + 0.08 + i * 0.05, y)))
      balls.instanceMatrix.needsUpdate = true
      const [x, y] = path[Math.max(0, n - 1)]
      name.set(i ? 'AdamW' : 'Adam', i ? '#f9a8d4' : '#67e8f9')
      name.position.set(x + (i ? -0.3 : 0.4), lift(x, y) + (i ? 0.7 : 0.35), y)
    })
  }
  const rerun = (now = false) => {
    other = descend({ lambda: decay, eta })
    walked = now || kit.reduced ? adam.length : 1
    draw()
  }
  rerun(true)
  const same = () => decay === 0 && eta === 1
  return {
    name: 'Run both rules',
    group,
    basis: 'Computed here, live.',
    source: ['Both update rules run in your browser on a made-up two-number problem. SummarIQ’s own check on the papers’ equations found the same: equal when η = 1 and λ = 0.'],
    fit: { r: 9.4, depth: 5.4, h: 3.6, yaw: 0.3, pitch: 0.5 },
    base: 8,
    enter: () => rerun(),
    caption: () =>
      same()
        ? 'With λ = 0 and η = 1 the two paths are identical at every step: AdamW is Adam plus two extra parts, and both are switched off.'
        : `Both start at the same point. ${decay ? 'Weight decay λ pulls AdamW towards zero, so it settles short of the lowest loss. ' : ''}${eta !== 1 ? 'A smaller η makes each AdamW step shorter. ' : ''}Largest gap between the paths: ${largestGap(adam, other).toFixed(2)}.`,
    controls: [
      { type: 'range', label: 'Weight decay λ', min: 0, max: 0.1, step: 0.01, get: () => decay, set: (v) => ((decay = v), rerun(true)), text: (v) => v.toFixed(2) },
      { type: 'range', label: 'Schedule η', min: 0.2, max: 1, step: 0.1, get: () => eta, set: (v) => ((eta = v), rerun(true)), text: (v) => v.toFixed(1) },
      { type: 'button', label: () => 'Run again', press: () => rerun() },
    ],
    picks: [],
    update(dt) {
      if (walked >= adam.length) return
      walked = Math.min(adam.length, walked + dt * 24)
      draw()
    },
  }
}
