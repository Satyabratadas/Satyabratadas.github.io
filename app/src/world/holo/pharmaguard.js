import * as THREE from 'three'
import { TONE } from './kit.js'
import { COURIER_LIMIT_HOURS, DRUG, HORIZON, HOSPITALS, PLAN, dayText, daysLeft, status } from './pharmaguard.data.js'

const V = (x, y, z) => new THREE.Vector3(x, y, z)
const REPO = 'https://github.com/AIForge10/PharmaGuard'
const COLOR = { red: TONE.bad, amber: TONE.warn, green: TONE.good }
const SCALE = 0.72
const OFFSET = V(-1, 0, 2) // centres the five hospitals on the stage
const RING_DAYS = 14 // a full ring is two weeks of stock

export default function pharmaguard(kit) {
  const place = Object.fromEntries(HOSPITALS.map((h) => [h.id, V((h.x + OFFSET.x) * SCALE, 0, (h.z + OFFSET.z) * SCALE)]))
  const reach = (axis) => Math.max(...Object.values(place).map((p) => Math.abs(p[axis])))
  const map = kit.root
  let day = 0
  let approved = false
  let shipping = 0 // 0..1 progress of the vans
  let withPlan = false

  /* hospitals: a small ward block, a stock ring and a sign */
  const block = kit.instances(new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0), kit.holo('#7dd3fc', { k: 0.8, scan: 0.14 }), HOSPITALS.length * 3)
  const cross = kit.instances(new THREE.BoxGeometry(1, 1, 1), kit.flat('#ffffff'), HOSPITALS.length * 2)
  const m = new THREE.Matrix4()
  const q = new THREE.Quaternion()
  const nodes = HOSPITALS.map((h, i) => {
    const p = place[h.id]
    const size = 0.55 + (h.beds / 420) * 0.35 // bigger hospital, bigger block
    const tall = size * 1.5
    ;[[0, 0, size, tall, size], [size * 0.75, 0.1, size * 0.7, tall * 0.55, size * 0.85], [-size * 0.7, -0.08, size * 0.6, tall * 0.4, size * 0.9]].forEach(([x, z, w, high, d], k) =>
      block.setMatrixAt(i * 3 + k, m.compose(V(p.x + x, 0, p.z + z), q, V(w, high, d))),
    )
    cross.setMatrixAt(i * 2, m.compose(V(p.x, tall * 0.72, p.z + size / 2 + 0.02), q, V(0.36, 0.11, 0.03)))
    cross.setMatrixAt(i * 2 + 1, m.compose(V(p.x, tall * 0.72, p.z + size / 2 + 0.02), q, V(0.11, 0.36, 0.03)))
    const track = kit.mesh(new THREE.TorusGeometry(1.35, 0.035, 6, 72), kit.flat('#64748b', { opacity: 0.35 }), map)
    const ring = kit.mesh(new THREE.TorusGeometry(1.35, 0.1, 8, 72), kit.flat('#ffffff'), map)
    for (const r of [track, ring]) {
      r.position.set(p.x, 0.05, p.z)
      r.rotation.set(-Math.PI / 2, 0, Math.PI / 2)
      r.scale.y = -1 // fill clockwise, like a clock
    }
    const sign = kit.label('', { size: 0.36, plate: true }, map)
    sign.position.set(p.x, tall + 1.05, p.z)
    return { h, ring, sign, full: ring.geometry.index.count }
  })

  const paint = () => {
    for (const n of nodes) {
      const days = daysLeft(n.h, day, withPlan)
      const color = COLOR[status(days)]
      // torus indices run ring by ring, so rebuild the fill from whole segments
      n.ring.material.color.set(color).multiplyScalar(1.5)
      fillRing(n.ring.geometry, Math.min(1, days / RING_DAYS))
      n.sign.set(`${kit.narrow ? n.h.name.split(' ')[0] : n.h.name}\n${days === 0 ? 'out of stock' : `${days.toFixed(1)} days${kit.narrow ? '' : ' left'}`}`, color)
    }
  }

  /* transfer routes */
  const van = new THREE.BoxGeometry(0.42, 0.24, 0.24)
  const routes = PLAN.map((leg) => {
    const a = place[leg.from]
    const b = place[leg.to]
    const top = a.clone().lerp(b, 0.5).setY(1.4 + a.distanceTo(b) * 0.2)
    const curve = new THREE.QuadraticBezierCurve3(a.clone().setY(0.3), top, b.clone().setY(0.3))
    return { leg, curve, peak: curve.getPoint(0.5) }
  })
  const plan = kit.stage()
  const arcs = routes.map(({ leg, curve }) => {
    const arc = kit.mesh(new THREE.TubeGeometry(curve, 48, 0.045, 6), kit.flat('#67e8f9', { k: 0.95 }), plan)
    const cargo = kit.mesh(van, kit.holo('#fde68a', { k: 1.4 }), plan)
    const tag = kit.label(`${leg.units} bags · ${leg.hours} h`, { size: 0.34, plate: true }, plan)
    // two routes cross in the middle, so their tags sit at different ends
    curve.getPoint({ 444: 0.3, 276: 0.72 }[leg.units] ?? 0.45, tag.position)
    tag.position.y += 0.4
    return { leg, curve, arc, cargo, tag }
  })
  const _t = new THREE.Vector3()
  const drive = (vans, progress) => {
    for (const { leg, curve, cargo } of vans) {
      const k = Math.min(1, progress * (4 / leg.hours)) // shorter trips arrive first; the longest takes 4 h
      curve.getPoint(k, cargo.position)
      curve.getTangent(k, _t)
      cargo.quaternion.setFromUnitVectors(V(1, 0, 0), _t)
      cargo.visible = k > 0 && k < 1
    }
  }
  drive(arcs, 0)

  /* the one route a policy changed */
  const policy = kit.stage()
  const changed = routes.find((r) => r.leg.changed)
  const road = kit.mesh(new THREE.TubeGeometry(changed.curve, 48, 0.07, 6), kit.flat('#ffffff', { k: 1.4 }), policy)
  const carrier = kit.mesh(van, kit.holo('#ffffff', { k: 1.3 }), policy)
  carrier.scale.setScalar(1.5)
  const verdict = kit.label('', { size: 0.4, plate: true }, policy)
  verdict.position.copy(changed.peak).setY(changed.peak.y + 0.65)
  let courier = true
  let trip = 0
  const judge = () => {
    const color = courier ? TONE.bad : TONE.good
    road.material.color.set(color).multiplyScalar(1.5)
    carrier.material.uniforms.uColor.value.set(color).multiplyScalar(1.5)
    verdict.set(courier ? `✕ Standard courier\n${changed.leg.hours} h trip, limit ${COURIER_LIMIT_HOURS} h` : `✓ Temperature-controlled van\n${changed.leg.hours} h trip allowed`, color)
  }
  judge()

  const shown = (d, planned) => {
    day = d
    withPlan = planned
    paint()
  }
  shown(0, false)
  const dayControl = { type: 'range', label: 'Day', min: 0, max: HORIZON, get: () => day, set: (v) => shown(v, withPlan), text: (v) => (v ? `day ${v}` : 'today') }
  const hospitals = [{ object: block, text: ({ instanceId }) => {
    const { h } = nodes[Math.floor(instanceId / 3)]
    return `${h.name}: ${h.beds} beds, uses ${h.use} bags a day`
  } }]
  const synthetic = ['Fictional hospitals and stock from', ["the project's public sample data", `${REPO}/tree/main/data/seed`], '. The app labels them the same way.']

  return {
    accent: '#38bdf8',
    links: [['Demo video', 'https://youtu.be/x_zTx4f8rk4']],
    fit: { r: reach('x') + 2, depth: reach('z') + 1, h: 2.6, square: true, yaw: 0.12, pitch: 0.56 },
    base: 7.4,
    steps: [
      {
        name: 'The shortage',
        group: kit.stage(),
        basis: 'Synthetic demo data.',
        source: synthetic,
        enter: () => shown(0, false),
        caption: () => `${dayText(day, false)} ${day === 0 ? `Each ring shows how long the ${DRUG} will last. Move the slider to see what happens if nobody acts.` : 'Nobody has acted yet.'}`,
        controls: [dayControl],
        picks: hospitals,
      },
      {
        name: 'The transfer plan',
        group: plan,
        basis: 'Synthetic demo data.',
        source: ['Plan TP-59b1babc, computed by the project’s linear solver and saved in', ['its repository', `${REPO}/blob/main/static/command-map/src/fixtures/demo-snapshot.json`], '. Hospitals are fictional.'],
        enter() {
          approved = false
          shipping = 0
          drive(arcs, 0)
          shown(0, false)
        },
        caption: () =>
          !approved
            ? 'The solver proposes four transfers in whole cases. No donor drops below its own safety stock. Nothing moves until a pharmacist approves.'
            : shipping < 1
              ? 'Approved. The vans are on their way; shorter trips arrive first.'
              : `${dayText(day, true)} ${day < HORIZON ? 'Move the slider to follow the week.' : 'Without the plan, three would have run out by now.'}`,
        controls: [
          {
            type: 'button',
            label: () => (approved ? 'Start over' : 'Approve the plan'),
            press() {
              approved = !approved
              shipping = approved && kit.reduced ? 1 : 0
              drive(arcs, 0)
              shown(0, approved && kit.reduced)
            },
          },
          dayControl,
        ],
        picks: hospitals,
        update(dt) {
          if (!approved || shipping >= 1) return
          shipping = Math.min(1, shipping + dt / 3.6)
          drive(arcs, shipping)
          if (shipping >= 1) {
            shown(0, true)
            kit.refresh()
          }
        },
      },
      {
        name: 'The policy check',
        group: policy,
        basis: 'Synthetic demo data.',
        source: ['Rule PG-CC §3.2 from', ["the project's sample policy", `${REPO}/blob/main/data/policies/02-cold-chain-limits.md`], ', written for the demo.'],
        enter() {
          courier = true
          judge()
          shown(0, false)
        },
        caption: () =>
          courier
            ? `Hillcrest to Riverside takes ${changed.leg.hours} hours. The sample policy allows room-temperature stock on a standard courier for ${COURIER_LIMIT_HOURS} hours at most, so this move is blocked.`
            : 'The same trip in a temperature-controlled van is allowed, so the plan uses one. The app cites the policy section behind every such decision.',
        controls: [{ type: 'button', label: () => (courier ? 'Use a temperature-controlled van' : 'Try the courier again'), press: () => ((courier = !courier), judge()) }],
        picks: hospitals,
        update(dt) {
          if (kit.reduced) return changed.curve.getPoint(courier ? 0.45 : 0.6, carrier.position)
          trip = (trip + dt * 0.2) % 1
          const k = courier ? Math.min(trip * 1.4, 0.5) : trip // a courier is stopped half way: 2 of 4 hours
          changed.curve.getPoint(k, carrier.position)
          changed.curve.getTangent(k, _t)
          carrier.quaternion.setFromUnitVectors(V(1, 0, 0), _t)
        },
      },
    ],
  }
}

/** Show only the first `share` of a torus. Its index is ordered side by side, so each side gets its own run. */
function fillRing(geometry, share) {
  const { radialSegments, tubularSegments } = geometry.parameters
  const n = Math.round(tubularSegments * share)
  const order = (geometry.userData.index ??= geometry.index.array.slice())
  const out = geometry.index.array
  let w = 0
  for (let side = 0; side < radialSegments; side++) {
    const from = side * tubularSegments * 6
    for (let k = 0; k < n * 6; k++) out[w++] = order[from + k]
  }
  geometry.index.needsUpdate = true
  geometry.setDrawRange(0, w)
}
