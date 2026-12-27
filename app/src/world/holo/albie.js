import * as THREE from 'three'
import { rng } from '../../shared/rng.js'
import { TONE } from './kit.js'
import { ALERTS, CLASSES, CONFUSION, EPOCHS, LAYERS, TOTAL_PARAMS, best, classSummary, epochText } from './albie.data.js'

const V = (x, y, z) => new THREE.Vector3(x, y, z)
const RUN = ['the recorded CIFAR-10 run', 'https://github.com/builtbyd3v/Albie/tree/main/demo/fallback/cifar10-9fc1dd22']
const _m = new THREE.Matrix4()
const _c = new THREE.Color()
const _q = new THREE.Quaternion()
const _s = new THREE.Vector3()
const _p = new THREE.Vector3()

export default function albie(kit) {
  const network = buildNetwork(kit)
  const training = buildTraining(kit)
  const mistakes = buildMistakes(kit)
  return {
    accent: '#a78bfa',
    links: [['Demo video', 'https://youtu.be/28D1QIcsdzI']],
    fit: { r: 9, depth: 2.4, y0: -0.4, h: 6.9, yaw: -0.3, pitch: 0.16 },
    base: 7.6,
    steps: [network, training, mistakes],
  }
}

/* ------------------------------------------------------------ the network itself */

function buildNetwork(kit) {
  const group = kit.stage()
  group.position.x = -0.6 // leaves room for the class names
  let chosen = 3
  const X = [-7.6, -4.9, -2.2, 0.8, 4.1, 7.2]
  const MID = 2.9
  const parts = []
  const anchors = [] // where signals enter and leave each layer

  LAYERS.forEach((layer, i) => {
    const [channels, side] = layer.shape
    if (side) {
      // one slab per 8 channels (the 3-channel input keeps its 3); height and width are to scale
      const n = i ? channels / 8 : channels
      const size = (side / 32) * 4.2
      const gap = i ? 0.17 : 0.4
      const slabs = kit.instances(new THREE.BoxGeometry(0.07, size, size), kit.holo(i ? '#a78bfa' : '#22d3ee', { opacity: 0.55 }), n, group)
      for (let k = 0; k < n; k++) slabs.setMatrixAt(k, _m.makeTranslation(X[i] + (k - (n - 1) / 2) * gap, MID, 0))
      parts.push(slabs)
      const corner = size / 2
      anchors.push([[1, 1], [1, -1], [-1, 1], [-1, -1], [0, 0]].map(([y, z]) => V(X[i], MID + y * corner * 0.8, z * corner * 0.8)))
    } else {
      const out = i === LAYERS.length - 1
      const count = out ? 10 : 32 // the dense layer shows one dot per 4 units
      const dots = kit.instances(new THREE.IcosahedronGeometry(out ? 0.2 : 0.13, 1), kit.holo(out ? '#22d3ee' : '#c4b5fd', { k: 1.5 }), count, group)
      const at = []
      for (let k = 0; k < count; k++) {
        const p = out ? V(X[i], MID + (4.5 - k) * 0.56, 0) : V(X[i], MID + (3.5 - Math.floor(k / 4)) * 0.62, ((k % 4) - 1.5) * 0.62)
        dots.setMatrixAt(k, _m.makeTranslation(p.x, p.y, p.z))
        at.push(p)
      }
      parts.push(dots)
      anchors.push(at)
      if (out) at.forEach((p, k) => kit.label(CLASSES[k], { size: 0.34, align: 'left', weight: 600 }, group).position.set(p.x + 0.35, p.y, 0))
    }
    kit.label(layer.name, { size: 0.36, color: TONE.dim }, group).position.set(X[i], MID - 3.05, 0)
  })

  const wires = []
  for (let i = 1; i < anchors.length; i++) for (const a of anchors[i - 1]) for (const b of anchors[i]) wires.push(a, b)
  kit.lines(wires, '#8b7cf6', { opacity: 0.13 }, group)

  const card = kit.label('', { size: 0.42, plate: true }, group)
  const choose = (i) => {
    chosen = i
    const l = LAYERS[i]
    card.set(`${l.shape.join(' × ')}${l.shape[1] ? '' : l.type === 'input' ? '' : ' values'}\n${l.params ? `${l.params.toLocaleString('en-US')} parameters` : 'colour channels × pixels'}`, '#a78bfa')
    card.position.set(X[i], MID + 3.0, 0)
    parts.forEach((p, k) => p.material.uniforms.uColor.value.set(k === i ? '#f0abfc' : k === 0 || k === 5 ? '#22d3ee' : '#a78bfa').multiplyScalar(k === i ? 1.7 : k > 3 ? 1.5 : 1))
  }
  choose(chosen)

  // signals: dots that run the whole way through, picking a random wire at every layer
  const rand = rng(11)
  const N = kit.reduced ? 0 : Math.round(46 * kit.detail)
  const flow = N && kit.instances(new THREE.IcosahedronGeometry(0.075, 0), kit.flat('#a5f3fc', { k: 2.4 }), N, group)
  const signals = Array.from({ length: N }, () => ({ at: rand() * (anchors.length - 1), path: anchors.map((a) => a[Math.floor(rand() * a.length)]) }))

  return {
    name: 'The network',
    group,
    basis: 'Real architecture.',
    source: ['Layer sizes from', RUN, '. The moving signals are decoration.'],
    caption: () => {
      const l = LAYERS[chosen]
      const what = {
        input: 'A 32 × 32 colour photo.',
        conv: 'Finds patterns, then halves the picture. One slab stands for 8 channels.',
        linear: chosen === 5 ? 'One score for each of the 10 classes.' : 'Combines everything found so far. It holds most of the parameters.',
      }[l.type]
      return `${l.name}: ${what} This is the small network Albie trained and improved, ${TOTAL_PARAMS.toLocaleString('en-US')} parameters in total.`
    },
    picks: parts.map((object, i) => ({ object, text: () => LAYERS[i].name, press: () => choose(i) })),
    controls: [{ type: 'select', label: 'Layer', options: LAYERS.map((l) => l.name), get: () => chosen, set: choose }],
    update(dt) {
      if (!flow) return
      signals.forEach((s, i) => {
        s.at += dt * 0.9
        if (s.at >= anchors.length - 1) {
          s.at = 0
          s.path = anchors.map((a) => a[Math.floor(rand() * a.length)])
        }
        const k = Math.floor(s.at)
        _p.lerpVectors(s.path[k], s.path[k + 1], s.at - k)
        flow.setMatrixAt(i, _m.makeTranslation(_p.x, _p.y, _p.z))
      })
      flow.instanceMatrix.needsUpdate = true
    },
  }
}

/* ------------------------------------------------------------ accuracy over the recorded run */

function buildTraining(kit) {
  const group = kit.stage()
  const inside = kit.narrow // names at the line ends need width; on a phone they go above the lines
  group.position.x = inside ? 0.4 : -1.4
  const W = 12.4
  const H = 5
  const Y0 = 0.7
  const x = (epoch) => ((epoch - 1) / (EPOCHS.length - 1) - 0.5) * W
  const y = (v) => Y0 + v * H
  const grid = []
  for (const v of [0, 0.25, 0.5, 0.75, 1]) {
    grid.push(V(-W / 2, y(v), 0), V(W / 2, y(v), 0))
    kit.label(`${v * 100}%`, { size: 0.32, color: TONE.dim, align: 'right', weight: 500 }, group).position.set(-W / 2 - 0.25, y(v), 0)
  }
  kit.lines(grid, '#64748b', { opacity: 0.38 }, group)
  for (const e of [1, 5, 10, 15, 20]) kit.label(e === 1 ? 'epoch 1' : String(e), { size: 0.32, color: TONE.dim, weight: 500 }, group).position.set(x(e), Y0 - 0.38, 0)

  const PER = 6
  const curve = (key, hex) => {
    const tube = kit.tube(EPOCHS.map((e) => V(x(e.epoch), y(e[key]), 0)), 0.055, kit.flat(hex, { k: 1.5 }), group, PER)
    const dot = kit.mesh(new THREE.SphereGeometry(0.16, 20, 14), kit.flat(hex, { k: 1.7 }), group)
    return { key, tube, dot, perEpoch: PER * 6 * 6 } // tubular steps × sides × indices
  }
  const curves = [curve('train', TONE.b), curve('val', TONE.a)]
  const names = curves.map(() => kit.label('', { size: 0.38, align: inside ? 'right' : 'left' }, group))
  const cursor = kit.lines([V(0, Y0, 0), V(0, Y0 + H, 0)], '#cbd5e1', { opacity: 0.4 }, group)
  const flags = [
    { epoch: best.epoch, label: kit.label(`Best on new images: ${(best.val * 100).toFixed(1)}%`, { size: 0.33, plate: true }, group), at: best.val + 0.24, x: -0.6 },
    ...ALERTS.map((e, i) => ({ epoch: e, label: i ? null : kit.label('Overfitting alerts', { size: 0.33, plate: true }, group), at: EPOCHS[e - 1].val - 0.18, x: 1.3, mark: kit.mesh(new THREE.OctahedronGeometry(0.17), kit.flat(TONE.warn, { k: 1.6 }), group) })),
  ]
  flags.forEach((f) => {
    const e = EPOCHS[f.epoch - 1]
    f.label?.position.set(x(f.epoch) + f.x, y(f.at), 0.1)
    f.mark?.position.set(x(f.epoch), y(e.val), 0.05)
  })

  let epoch = EPOCHS.length
  let playing = false
  let clock = 0
  const show = (value) => {
    epoch = value
    const e = EPOCHS[Math.round(value) - 1]
    curves.forEach((c, i) => {
      c.tube.geometry.setDrawRange(0, Math.max(0, Math.round((value - 1) * c.perEpoch)))
      const lo = EPOCHS[Math.floor(value) - 1]
      const hi = EPOCHS[Math.min(EPOCHS.length, Math.ceil(value)) - 1]
      const v = lo[c.key] + (hi[c.key] - lo[c.key]) * (value % 1)
      c.dot.position.set(x(value), y(v), 0.02)
      names[i].set(`${c.key === 'train' ? 'Training images' : 'New images'} ${(e[c.key] * 100).toFixed(1)}%`)
      // the two values meet near epoch 4: keep their names apart
      const above = c.key === 'train' ? 1 : -1
      if (inside) names[i].position.set(Math.max(x(value), 0), y(v) + above * 0.5, 0.1)
      else names[i].position.set(x(value) + 0.3, y(v) + above * 0.18, 0.1)
    })
    cursor.position.x = x(value)
    for (const f of flags) for (const o of [f.label, f.mark]) if (o) o.visible = value >= f.epoch
  }
  show(epoch)
  const text = () => epochText(EPOCHS[Math.round(epoch) - 1])

  return {
    name: 'Training run',
    group,
    basis: 'Recorded data.',
    source: ['Every point is from', RUN, ', the run before Albie improved the model.'],
    fit: { r: inside ? 7.2 : 9.7, depth: 0.5, y0: -0.1, h: 6.3, yaw: 0, pitch: 0.06, maxYaw: 0.7 },
    enter() {
      playing = !kit.reduced
      clock = 0
      show(playing ? 1 : EPOCHS.length)
    },
    leave: () => (playing = false),
    caption: text,
    controls: [
      { type: 'range', label: 'Epoch', min: 1, max: EPOCHS.length, get: () => Math.round(epoch), set: (v) => ((playing = false), show(v)), text: (v) => `${v} of ${EPOCHS.length}` },
      {
        type: 'button',
        label: () => (playing ? 'Pause' : epoch >= EPOCHS.length ? 'Play again' : 'Play'),
        press() {
          if (!playing && epoch >= EPOCHS.length) show(1)
          clock = 0
          playing = !playing
        },
      },
    ],
    picks: [],
    update(dt) {
      if (!playing) return
      clock += dt
      if (clock < 0.6) return
      const before = Math.round(epoch)
      show(Math.min(EPOCHS.length, epoch + dt * 1.7))
      if (epoch >= EPOCHS.length) playing = false
      if (Math.round(epoch) !== before || !playing) kit.refresh()
    },
  }
}

/* ------------------------------------------------------------ what it confuses */

function buildMistakes(kit) {
  const group = kit.stage()
  const S = 0.82
  const at = (i) => (i - 4.5) * S
  const height = (n) => Math.max(0.02, n * 0.052)
  const bars = kit.instances(new THREE.BoxGeometry(S * 0.8, 1, S * 0.8).translate(0, 0.5, 0), kit.holo('#ffffff', { rim: 0.5, scan: 0.05 }), 100, group)
  CLASSES.forEach((name, i) => {
    kit.floorText(name, { align: 'right' }, group).position.set(-4.5 * S - 1.4, 0.01, at(i))
    kit.floorText(name, { turn: true }, group).position.set(at(i), 0.01, 4.5 * S + 1.4)
  })
  kit.label('Read as', { size: 0.42, color: TONE.dim }, group).position.set(5 * S + 0.9, 0.2, 4.5 * S + 1.3)
  kit.label('Really is', { size: 0.42, color: TONE.dim }, group).position.set(-4.5 * S - 1.3, 0.3, -5 * S - 0.5)

  let chosen = 3
  let grown = kit.reduced ? 1 : 0
  const cell = (id) => [Math.floor(id / 10), id % 10]
  const paint = () => {
    for (let id = 0; id < 100; id++) {
      const [row, col] = cell(id)
      const lit = row === chosen
      _c.set(row === col ? TONE.a : TONE.b).multiplyScalar(lit ? 1.75 : 0.42)
      bars.setColorAt(id, _c)
      bars.setMatrixAt(id, _m.compose(_p.set(at(col), 0, at(row)), _q, _s.set(1, height(CONFUSION[row][col]) * grown + 0.001, 1)))
    }
    bars.instanceMatrix.needsUpdate = bars.instanceColor.needsUpdate = true
  }
  paint()
  const choose = (i) => {
    chosen = i
    paint()
  }
  return {
    name: 'What it confuses',
    group,
    basis: 'Recorded data.',
    source: ['The 1,000 test pictures after the last epoch of', RUN, '.'],
    fit: { r: 6.9, h: 3.4, yaw: -0.42, pitch: 0.66 },
    base: 7.4,
    enter: () => (grown = kit.reduced ? 1 : 0),
    caption: () => {
      const s = classSummary(chosen)
      return `${s.name[0].toUpperCase()}${s.name.slice(1)}: ${s.right} of ${s.total} pictures recognised (blue). The most common mistake was ${s.worst}, ${s.worstCount} times (pink). Taller means more pictures.`
    },
    controls: [{ type: 'select', label: 'Really is', options: CLASSES, get: () => chosen, set: choose }],
    picks: [
      {
        object: bars,
        text: ({ instanceId }) => {
          const [row, col] = cell(instanceId)
          return row === col ? `${CLASSES[row]}: ${CONFUSION[row][col]} right` : `${CLASSES[row]} read as ${CLASSES[col]}: ${CONFUSION[row][col]} times`
        },
        press: ({ instanceId }) => choose(cell(instanceId)[0]),
      },
    ],
    update(dt) {
      if (grown >= 1) return
      grown = Math.min(1, grown + dt * 1.6)
      paint()
      if (grown >= 1) bars.computeBoundingSphere()
    },
  }
}
