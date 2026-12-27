import * as THREE from 'three'
import { TONE } from './kit.js'
import { BallTracker, FPS, GROUND, Juggler, MAX_LOST, TRAIL } from './juggleiq.data.js'

const V = (x, y, z = 0) => new THREE.Vector3(x, y, z)
const REPO = 'https://github.com/SportsAnalytics10/JuggleIQ'
const U = 1 / 150 // world units per pixel of the 720 × 1280 picture
const X = (px) => (px - 360) * U
const Y = (py) => 0.05 + (1280 - py) * U
const TOP = 300 // the empty top of the picture is cut off
const KEEP = 12 // touches shown in the rhythm chart

export default function juggleiq(kit) {
  const game = { ball: new Juggler(), tracker: new BallTracker(), frame: 0, clock: 0, hidden: false, trail: [], touches: [], status: 'none', lost: 0 }
  let last = null

  /** Advance the simulated video frame by frame, at its own 30 FPS whatever the screen does. */
  const advance = (dt) => {
    game.clock += dt
    let changed = false
    while (game.clock >= 1 / FPS) {
      game.clock -= 1 / FPS
      game.ball.step(1 / FPS)
      const seen = game.hidden ? null : game.ball.detect()
      last = game.tracker.step(seen, game.frame++ / FPS)
      changed ||= last.status !== game.status || last.lost !== game.lost
      game.status = last.status
      game.lost = last.lost ?? 0
      game.trail.push({ seen, at: last.at ?? null, status: last.status })
      if (game.trail.length > TRAIL) game.trail.shift()
      if (last.touch) {
        game.touches.push(last.touch.t)
        if (game.touches.length > KEEP + 1) game.touches.shift()
        changed = true
      }
    }
    return changed
  }
  advance(2.2) // start with a full trail

  const track = tracking(kit, game, () => last, advance)
  const rhythm = intervals(kit, game, advance)
  return {
    accent: '#fbbf24',
    links: [['Demo video', 'https://youtu.be/s3JzzzPyIjI']],
    fit: { r: 2.7, depth: 1.5, h: 6.7, yaw: 0.35, pitch: 0.1, maxYaw: 1 },
    base: 3.4,
    steps: [track, rhythm],
  }
}

function tracking(kit, game, latest, advance) {
  const group = kit.stage()
  const frame = [V(X(0), Y(1280)), V(X(720), Y(1280)), V(X(720), Y(TOP)), V(X(0), Y(TOP))]
  kit.lines(frame.flatMap((p, i) => [p, frame[(i + 1) % 4]]), '#fbbf24', { opacity: 0.8, k: 1.3 }, group)

  // the player, dim so that the ball and its track stand out; the legs reach for each touch
  const body = kit.holo('#4d6288', { scan: 0.05 })
  const LEG = 1.78 // length of a thigh, and of a shin
  const DEEP = -0.75
  const part = (geometry, x, y, z, turn = 0) => {
    const m = kit.mesh(geometry, body, group)
    m.position.set(x, y, z)
    m.rotation.z = turn
    return m
  }
  part(new THREE.SphereGeometry(0.34, 20, 14), 0, Y(372), DEEP)
  part(new THREE.CapsuleGeometry(0.42, 0.85, 6, 16).scale(1, 1, 0.6), 0, Y(560), DEEP)
  for (const s of [-1, 1]) {
    part(new THREE.CapsuleGeometry(0.11, 0.85, 4, 10), s * 0.72, Y(545), DEEP, s * 0.5)
    part(new THREE.CapsuleGeometry(0.09, 0.8, 4, 10), s * 1.12, Y(675), DEEP + 0.15, s * 0.22)
  }
  const legs = [-1, 1].map((side) => ({
    side,
    hip: V(side * 0.24, Y(690), DEEP),
    thigh: kit.mesh(new THREE.CapsuleGeometry(0.17, LEG - 0.25, 4, 12), body, group),
    shin: kit.mesh(new THREE.CapsuleGeometry(0.13, LEG - 0.2, 4, 12), body, group),
    foot: kit.mesh(new THREE.BoxGeometry(0.24, 0.16, 0.62), body, group),
    at: V(side * 0.36, 0.42, DEEP + 0.1),
  }))
  const bone = (mesh, a, b) => {
    mesh.position.lerpVectors(a, b, 0.5)
    mesh.quaternion.setFromUnitVectors(V(0, 1), b.clone().sub(a).normalize())
  }

  const ball = kit.mesh(new THREE.IcosahedronGeometry(0.24, 2), kit.holo('#f8fafc', { rim: 0.4, scan: 0 }), group)
  const seams = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.IcosahedronGeometry(0.245, 0)), new THREE.LineBasicMaterial({ color: '#0f172a' }))
  ball.add(seams)
  const seen = kit.instances(new THREE.OctahedronGeometry(0.05), kit.flat('#f8fafc', { k: 1.1 }), TRAIL, group)
  const guess = kit.instances(new THREE.SphereGeometry(0.075, 12, 8), kit.flat('#ffffff'), TRAIL, group)
  const spread = kit.mesh(new THREE.RingGeometry(0.93, 1, 56), kit.flat('#fcd34d', { k: 1.4, side: THREE.DoubleSide }), group)
  const tag = kit.label('', { size: 0.34, plate: true }, group)
  const m = new THREE.Matrix4()
  const c = new THREE.Color()

  const draw = () => {
    const last = latest()
    ball.position.set(X(game.ball.x), Y(game.ball.y), 0)
    ball.rotation.x = game.frame * 0.06
    let s = 0
    let g = 0
    for (const f of game.trail) {
      if (f.seen) seen.setMatrixAt(s++, m.makeTranslation(X(f.seen[0]), Y(f.seen[1]), 0.3))
      if (f.at) {
        guess.setColorAt(g, c.set(f.status === 'predicted' ? '#f59e0b' : TONE.a).multiplyScalar(1.7))
        guess.setMatrixAt(g++, m.makeTranslation(X(f.at[0]), Y(f.at[1]), 0.12))
      }
    }
    seen.count = s
    guess.count = g
    seen.instanceMatrix.needsUpdate = guess.instanceMatrix.needsUpdate = guess.instanceColor.needsUpdate = true
    spread.visible = tag.visible = !!last?.at
    if (last?.at) {
      spread.position.set(X(last.at[0]), Y(last.at[1]), 0.14)
      spread.scale.set(Math.max(0.3, last.spread[0] * U), Math.max(0.3, last.spread[1] * U), 1)
      const guessing = last.status === 'predicted'
      spread.material.color.set(guessing ? '#f59e0b' : TONE.a).multiplyScalar(1.5)
      tag.set(guessing ? `Guessing, ${last.lost} of ${MAX_LOST}` : 'Tracking', guessing ? '#f59e0b' : '#22d3ee')
      tag.position.set(X(last.at[0]) + 0.1, Y(last.at[1]) + Math.max(0.3, last.spread[1] * U) + 0.4, 0.3)
    }
    // the kicking foot rises to meet the ball
    const near = Math.max(0, 1 - Math.abs(GROUND - game.ball.y) / 190)
    const next = -game.ball.foot
    for (const l of legs) {
      const up = l.side === (game.ball.vy > 0 ? next : -next) ? near : 0
      const rest = V(l.side * 0.36, 0.42, DEEP + 0.1)
      const touch = V(X(game.ball.x), Y(GROUND) - 0.42, -0.3)
      l.at.lerp(rest.lerp(touch, up), 0.45)
      // two bones of equal length: the knee sits off the middle, towards the viewer
      const half = Math.min(l.hip.distanceTo(l.at) / 2, LEG * 0.999)
      const along = l.at.clone().sub(l.hip).normalize()
      const out = V(0, 0, 1).addScaledVector(along, -along.z).normalize()
      const knee = l.hip.clone().lerp(l.at, 0.5).addScaledVector(out, Math.sqrt(LEG * LEG - half * half))
      bone(l.thigh, l.hip, knee)
      bone(l.shin, knee, l.at)
      l.foot.position.copy(l.at).add(V(0, -0.2, 0.2))
    }
  }
  draw()

  return {
    name: 'Track the ball',
    group,
    basis: 'Simulated ball, real filter rules.',
    source: ['A drawn ball with jittered detections goes through the filter settings of', ["the project's video processor", `${REPO}/blob/main/cv/video_processor.py`], '. No video or detector runs here.'],
    leave: () => (game.hidden = false),
    caption: () => {
      if (!game.hidden) return 'White marks are noisy ball detections. The blue trail is the Kalman filter’s smoothed track. Hide the ball to see what the filter does without it.'
      if (game.status === 'predicted') return `Hidden for ${game.lost} of ${MAX_LOST} frames. The filter keeps guessing from the last speed (amber), and its uncertainty ring grows.`
      return `After ${MAX_LOST} frames without a detection the track is dropped, rather than guessing for ever. Show the ball to start again.`
    },
    controls: [{ type: 'button', label: () => (game.hidden ? 'Show the ball' : 'Hide the ball'), pressed: () => game.hidden, press: () => (game.hidden = !game.hidden) }],
    picks: [],
    update(dt) {
      const changed = advance(dt * (kit.reduced ? 0.35 : game.hidden && game.status === 'predicted' ? 0.4 : 1)) // slow motion while it guesses
      draw()
      if (changed && game.hidden) kit.refresh()
    },
  }
}

function intervals(kit, game, advance) {
  const group = kit.stage()
  const H = 4.2 // units per second
  const Y0 = 1.2
  const bars = kit.instances(new THREE.BoxGeometry(0.36, 1, 0.36).translate(0, 0.5, 0), kit.holo(TONE.a, { k: 1.5 }), KEEP, group)
  const x = (i) => (i - (KEEP - 1) / 2) * 0.54
  const grid = []
  for (const s of [0, 0.5, 1]) {
    grid.push(V(x(0) - 0.4, Y0 + s * H), V(x(KEEP - 1) + 0.4, Y0 + s * H))
    kit.label(`${s} s`, { size: 0.32, color: TONE.dim, align: 'right', weight: 500 }, group).position.set(x(0) - 0.6, Y0 + s * H, 0)
  }
  kit.lines(grid, '#64748b', { opacity: 0.45 }, group)
  kit.label('earlier', { size: 0.32, color: TONE.dim }, group).position.set(x(0), Y0 - 0.4, 0)
  kit.label('latest', { size: 0.32, color: TONE.dim }, group).position.set(x(KEEP - 1), Y0 - 0.4, 0)
  const m = new THREE.Matrix4()
  const q = new THREE.Quaternion()
  const gaps = () => game.touches.slice(1).map((t, i) => t - game.touches[i])
  const draw = () => {
    const list = gaps()
    bars.count = list.length
    list.forEach((g, i) => bars.setMatrixAt(i, m.compose(V(x(KEEP - list.length + i), Y0), q, V(1, g * H, 1))))
    bars.instanceMatrix.needsUpdate = true
  }
  return {
    name: 'Touch rhythm',
    group,
    basis: 'Simulated ball, real touch rule.',
    source: ['Touches are found with the rule in', ["the project's video processor", `${REPO}/blob/main/cv/video_processor.py`], ': the ball must rise faster than 180 pixels a second for two frames.'],
    fit: { r: 4.4, depth: 0.6, y0: 0.4, h: 6.2, yaw: 0, pitch: 0.1, maxYaw: 0.8 },
    base: 4.2,
    enter() {
      advance(12) // fill the chart
      draw()
    },
    caption: () => {
      const list = gaps()
      const mean = list.reduce((a, b) => a + b, 0) / Math.max(1, list.length)
      return `Time between touches, for the last ${list.length}. The average here is ${mean.toFixed(2)} seconds. JuggleIQ draws the same chart from a player’s video: even bars mean steady control.`
    },
    picks: [{ object: bars, text: ({ instanceId }) => `${gaps()[instanceId]?.toFixed(2)} seconds` }],
    update(dt) {
      if (!advance(dt)) return
      draw()
      kit.refresh()
    },
  }
}
