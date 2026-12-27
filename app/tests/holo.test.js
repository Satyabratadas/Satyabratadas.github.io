import test from 'node:test'
import assert from 'node:assert/strict'
import { ALERTS, CONFUSION, EPOCHS, TOTAL_PARAMS, best, classSummary } from '../src/world/holo/albie.data.js'
import { HOSPITALS, PLAN, dayText, daysLeft, emptyOn, status, unitsOn } from '../src/world/holo/pharmaguard.data.js'
import { STEPS, descend, largestGap } from '../src/world/holo/summariq.data.js'
import { SCANNER, SCENE, SHIPS, TEST, boxOf, covers, windows } from '../src/world/holo/shipsight.data.js'
import { Axis, BallTracker, FPS, Juggler, MAX_LOST } from '../src/world/holo/juggleiq.data.js'
import { JOINTS, RepCounter, SET_SECONDS, angleAt, reading, scriptedAngle } from '../src/world/holo/bend.data.js'

test('Albie: the recorded run agrees with the numbers its repository states', () => {
  assert.equal(TOTAL_PARAMS, 357258)
  assert.deepEqual([EPOCHS.length, best.epoch, best.val], [20, 7, 0.606])
  const images = CONFUSION.flat().reduce((a, b) => a + b, 0)
  const right = CONFUSION.reduce((a, row, i) => a + row[i], 0)
  assert.equal(images, 1000)
  assert.equal(right / images, EPOCHS.at(-1).val)
  assert.deepEqual(classSummary(3), { name: 'cat', total: 103, right: 30, worst: 'dog', worstCount: 23 })
})

test('Albie: each overfitting alert follows two rises in validation loss while training improves', () => {
  for (const e of ALERTS) {
    const [a, b, c] = [EPOCHS[e - 3], EPOCHS[e - 2], EPOCHS[e - 1]]
    assert.ok(b.valLoss > a.valLoss && c.valLoss > b.valLoss && c.train > a.train, `epoch ${e}`)
  }
})

test('PharmaGuard: stock and plan reproduce the days of supply the app shows', () => {
  const round = (v) => Math.round(v * 10) / 10
  const days = (plan) => HOSPITALS.map((h) => round(daysLeft(h, 0, plan)))
  assert.deepEqual(days(false), [1.5, 1.5, 12.9, 14, 6.5])
  assert.deepEqual(days(true), [7.1, 7.1, 8.6, 9, 7.1]) // plan.outcome in the project
})

test('PharmaGuard: hospitals out of stock per day match the app’s own timeline', () => {
  assert.deepEqual([0, 1, 2, 3, 4, 5, 6, 7].map((d) => emptyOn(d, false).length), [0, 0, 2, 2, 2, 2, 2, 3])
  assert.ok([0, 1, 2, 3, 4, 5, 6, 7].every((d) => emptyOn(d, true).length === 0))
  assert.match(dayText(2, false), /Northside General and Riverside Medical Center have run out/)
})

test('PharmaGuard: the plan moves whole cases, invents nothing, and keeps donors above safety stock', () => {
  const total = (plan) => HOSPITALS.reduce((s, h) => s + unitsOn(h, 0, plan), 0)
  assert.equal(total(true), total(false))
  assert.ok(PLAN.every((l) => l.units === l.cases * 12))
  assert.ok(HOSPITALS.every((h) => daysLeft(h, 0, true) >= 3))
  assert.deepEqual([2.9, 3, 5.9, 6].map(status), ['red', 'amber', 'amber', 'green'])
})

test('SummarIQ: five lines match, one is new, one changed', () => {
  assert.deepEqual(STEPS.map((s) => s.status), ['same', 'same', 'same', 'same', 'same', 'added', 'changed'])
  assert.ok(STEPS[6].b.some((x) => x.add) && !STEPS[6].a.some((x) => x.add))
})

test('SummarIQ: AdamW equals Adam exactly when η = 1 and λ = 0, and only then', () => {
  const adam = descend()
  assert.equal(largestGap(adam, descend({ lambda: 0, eta: 1 })), 0)
  assert.ok(largestGap(adam, descend({ lambda: 0.02 })) > 0.05)
  assert.ok(largestGap(adam, descend({ eta: 0.5 })) > 0.05)
  const end = adam.at(-1)
  assert.ok(Math.hypot(end[0] - 2.2, end[1] + 1.5) < 0.6, 'Adam gets close to the bottom of the bowl')
})

test('ShipSight: windows are visited as in the project, and every drawn ship is covered and boxed', () => {
  const w = windows()
  assert.deepEqual(w.slice(0, 2), [[0, 0], [40, 0]])
  assert.equal(w.length, 22 * 12)
  for (const s of SHIPS) {
    assert.ok(w.some((p) => covers(p, s)), 'a window contains the ship')
    const b = boxOf(s)
    assert.ok(b.x - b.w / 2 > 0 && b.x + b.w / 2 < SCENE.w && b.y - b.h / 2 > 0 && b.y + b.h / 2 < SCENE.h)
  }
  assert.equal(TEST.right, 775)
  assert.equal(SCANNER.right, 754)
})

test('JuggleIQ: the two-axis filter gives the same numbers as the full 4-state one', () => {
  // textbook matrix form for one axis, F = [[1,1],[0,1]], H = [1,0]
  let x = [100, 0]
  let P = [[0, 0], [0, 0]]
  const axis = new Axis(100)
  for (const z of [104, 111, 116, 126, 131]) {
    x = [x[0] + x[1], x[1]]
    P = [[P[0][0] + P[0][1] + P[1][0] + P[1][1] + 0.03, P[0][1] + P[1][1]], [P[1][0] + P[1][1], P[1][1] + 5]]
    const k = [P[0][0] / (P[0][0] + 0.5), P[1][0] / (P[0][0] + 0.5)]
    const miss = z - x[0]
    x = [x[0] + k[0] * miss, x[1] + k[1] * miss]
    P = [[(1 - k[0]) * P[0][0], (1 - k[0]) * P[0][1]], [P[1][0] - k[1] * P[0][0], P[1][1] - k[1] * P[0][1]]]
    axis.predict()
    axis.correct(z)
    assert.ok(Math.abs(axis.x - x[0]) < 1e-9 && Math.abs(axis.v - x[1]) < 1e-9)
    assert.ok(Math.abs(axis.p[0] - P[0][0]) < 1e-9 && Math.abs(axis.p[2] - P[1][1]) < 1e-9)
  }
})

function juggle(seconds, hidden = () => false) {
  const ball = new Juggler()
  const tracker = new BallTracker()
  const out = []
  for (let i = 0; i < seconds * FPS; i++) {
    const truth = [...ball.step(1 / FPS)]
    out.push({ i, truth, ...tracker.step(hidden(i) ? null : ball.detect(), i / FPS) })
  }
  return { out, ball }
}

test('JuggleIQ: tracking follows the ball and finds the touches', () => {
  const { out, ball } = juggle(30)
  const far = out.slice(5).filter((f) => Math.hypot(f.at[0] - f.truth[0], f.at[1] - f.truth[1]) > 80)
  assert.ok(far.length < out.length * 0.02, `${far.length} frames far off`)
  const found = out.filter((f) => f.touch).length
  assert.ok(Math.abs(found - (ball.touches - 1)) <= 1, `${found} found, ${ball.touches - 1} made`)
})

test('JuggleIQ: while hidden the filter guesses with growing uncertainty, then gives up after 12 frames', () => {
  const { out } = juggle(3, (i) => i >= 40)
  const guesses = out.filter((f) => f.status === 'predicted')
  assert.equal(guesses.length, MAX_LOST)
  assert.ok(guesses.every((g, i) => i === 0 || g.spread[1] > guesses[i - 1].spread[1]))
  assert.equal(out[40 + MAX_LOST].status, 'dropped')
  assert.equal(out[41 + MAX_LOST].status, 'none')
})

test('Bend With Us: angles read as in the app', () => {
  const p = (x, y) => ({ x, y, z: 0 })
  assert.ok(Math.abs(reading(JOINTS.knee, angleAt(p(0, 2), p(0, 1), p(0, 0)))) < 1e-6) // straight leg
  assert.ok(Math.abs(reading(JOINTS.knee, angleAt(p(0, 1), p(0, 0), p(1, 0))) - 90) < 1e-6)
  assert.ok(Math.abs(reading(JOINTS.shoulder, angleAt(p(0, 0), p(0, 1), p(1, 1))) - 90) < 1e-6)
})

test('Bend With Us: the scripted set meets each rep rule once, for every joint and frame rate', () => {
  for (const joint of Object.values(JOINTS)) {
    for (const fps of [30, 60, 120]) {
      const counter = new RepCounter(joint)
      const events = []
      for (let i = 0; i < SET_SECONDS * fps; i++) {
        const e = counter.update(scriptedAngle(joint, i / fps), (i / fps) * 1000)
        if (e) events.push(e)
      }
      const label = `${joint.label} at ${fps}`
      assert.equal(counter.count, 4, label)
      assert.deepEqual(events.filter((e) => e.counted).map((e) => e.notes.join()), ['', 'not deep enough', 'too fast', ''], label)
    }
  }
})
