import test from 'node:test'
import assert from 'node:assert/strict'
import { KEY, Progress, blank, parse } from '../src/shared/progress.js'
import { Sequence } from '../src/shared/sequence.js'

class Store {
  constructor(value) {
    this.map = new Map(value === undefined ? [] : [[KEY, value]])
  }
  getItem(k) {
    return this.map.get(k) ?? null
  }
  setItem(k, v) {
    this.map.set(k, String(v))
  }
}

test('progress survives a reload', () => {
  const store = new Store()
  const p = new Progress('world', store)
  p.add('shards', 3)
  p.add('shards', 3)
  p.add('visited', 'about')
  p.finish()
  const again = new Progress('world', store)
  assert.deepEqual(again.data, { shards: [3], visited: ['about'], done: true })
  assert.equal(again.empty, false)
})

test('damaged or foreign data never gets in', () => {
  for (const text of ['', 'null', '{', '[]', '42', '{"world":7}', '{"world":{"shards":"x"}}']) assert.deepEqual(parse(text), blank())
  const p = parse('{"v":1,"world":{"shards":[1,"2",-1,1,99,2.5,4],"visited":["about","<b>",7],"done":"yes"},"quest":{"flames":["skills"],"extra":1}}')
  assert.deepEqual(p.world, { shards: [1, 4], visited: ['about'], done: false })
  assert.deepEqual(p.quest, { flames: ['skills'], relics: [], found: [], done: false })
})

test('two tabs, one per mode, do not overwrite each other', () => {
  const store = new Store()
  const world = new Progress('world', store)
  const quest = new Progress('quest', store)
  world.add('shards', 1)
  quest.add('flames', 'about')
  world.add('shards', 2)
  assert.deepEqual(new Progress('world', store).data.shards, [1, 2])
  assert.deepEqual(world.other().flames, ['about'])
})

test('starting over forgets one mode only', () => {
  const store = new Store()
  const world = new Progress('world', store)
  const quest = new Progress('quest', store)
  world.add('shards', 1)
  quest.add('relics', 5)
  quest.reset()
  assert.equal(quest.empty, true)
  assert.deepEqual(new Progress('world', store).data.shards, [1])
})

test('blocked or full storage does not break a visit', () => {
  const angry = {
    getItem() {
      throw new Error('denied')
    },
    setItem() {
      throw new Error('full')
    },
  }
  for (const store of [angry, null]) {
    const p = new Progress('quest', store)
    p.add('flames', 'about')
    p.finish()
    assert.equal(p.has('flames', 'about'), true)
  }
})

test('a sequence runs its cues in order and ends once', () => {
  const log = []
  const s = new Sequence({ duration: 1, cues: [[0.6, () => log.push('b')], [0.1, () => log.push('a')]], done: (skipped) => log.push(`end ${skipped}`) })
  for (let i = 0; i < 20; i++) s.step(0.1)
  assert.deepEqual(log, ['a', 'b', 'end false'])
})

test('skipping still runs what was left, and says so', () => {
  const log = []
  let last = 0
  const s = new Sequence({ duration: 4, cues: [[1, (k) => log.push(['a', k])], [3, (k) => log.push(['b', k])]], update: (t) => (last = t), done: (k) => log.push(['end', k]) })
  s.step(1.5)
  s.skip()
  s.skip()
  s.step(1)
  assert.deepEqual(log, [['a', false], ['b', true], ['end', true]])
  assert.equal(last, 4)
})

test('a cue may end its own sequence', () => {
  let ends = 0
  const s = new Sequence({ duration: 4, cues: [[1, () => s.skip()], [2, () => {}]], done: () => ends++ })
  s.step(2)
  s.step(2)
  assert.equal(ends, 1)
})
