// What the companion notices, where it points and what it says. Plain logic, no graphics, so it can be tested.
// Everything it says is written here; nothing is generated.

export const NAME = 'Iris'

/** One line per project with a hologram. Facts only, from data.js. */
export const INTRODUCTIONS = {
  projects: [
    ['albie', 'Albie lets an AI agent train models and edit CAD while you talk to it from a headset. You can look at one of its training runs.'],
    ['pharmaguard', 'PharmaGuard plans medicine transfers between hospitals during a shortage. Nothing moves until a pharmacist approves.'],
    ['summariq', 'SummarIQ summarizes research papers and links each sentence to its source. Here it shows, line by line, how the math of two papers differs.'],
    ['shipsight', 'ShipSight AI finds ships in satellite pictures.'],
  ],
  hackathons: [
    ['bend', 'Bend With Us tracks joint angles and counts physical therapy reps, on the device.'],
    ['juggleiq', 'JuggleIQ follows a soccer ball on video to analyse juggling technique.'],
  ],
}

const HOLOGRAMS = Object.values(INTRODUCTIONS).flat().length
const READING_SPEED = 2.9 // words a second, on the slow side
const PAUSE = 5 // seconds of silence between lines

export class Brain {
  constructor({ zones, touch = false, met = false }) {
    this.zones = zones // { id, title, label, x, z }
    this.touch = touch
    this.met = met
    this.t = 0
    this.line = null
    this.next = null
    this.quietUntil = 0
    this.said = new Set()
    this.goal = null
    this.checkAt = 0
    this.still = 0
    this.nudges = 0
    this.near = null
    this.nearSince = 0
    this.introduced = false
    this.happyUntil = -1
    this.partyUntil = -1
    this.opened = new Set()
    this.record = 0.9 // only a longer flight than this is worth a remark
  }

  /** @returns {boolean} whether the line is now showing or waiting for its turn */
  say(key, text, { action = null, priority = 1, again = false, wait = 10 } = {}) {
    if (!again && this.said.has(key)) return false
    const line = { key, text, action, priority, expires: this.t + wait }
    if (this.line ? priority > this.line.priority : priority > 2 || this.t >= this.quietUntil) this.#show(line)
    else if (!this.next || priority >= this.next.priority) this.next = line
    else return false
    return true
  }

  #show(line) {
    this.line = line
    this.said.add(line.key)
    line.until = this.t + Math.max(4, line.text.split(' ').length / READING_SPEED + 1.5) + (line.action ? 2.5 : 0)
  }

  dismiss() {
    this.line = null
    this.quietUntil = this.t + PAUSE
  }

  #place(zone) {
    return `${zone.title} (${zone.label})`
  }

  #go(zone) {
    return { type: 'go', id: zone.id, label: 'Take me there' }
  }

  #distance(goal, w) {
    return Math.max(5, Math.round(Math.hypot(goal.x - w.x, goal.z - w.z) / 5) * 5)
  }

  /* ------------------------------------------------------------ things that happen */

  start(w) {
    const left = this.zones.filter((z) => !w.visited.has(z.id)).length
    const hide = this.touch ? 'Tap the drone button to hide me.' : 'Press C to hide me.'
    if (this.met) this.say('hello', `Welcome back. ${left ? `${left} sections to see, and the arrows lead to the nearest.` : ''} ${hide}`, { priority: 4 })
    else this.say('hello', `Hi, I'm ${NAME}. I'll fly along and point out what you haven't seen yet. ${hide}`, { priority: 4 })
  }

  back() {
    this.say('back', 'Back on duty.', { priority: 4, again: true })
  }

  visited(w) {
    const n = w.visited.size
    this.happyUntil = this.t + 2
    if (n === this.zones.length) {
      this.partyUntil = this.t + 4.2
      const shards = w.shards.filter((s) => !s.taken).length
      this.say('all-zones', `That was the last section. ${shards ? `${shards} shard${shards === 1 ? ' is' : 's are'} still out there; I'll point to the nearest.` : 'You have seen the whole island.'}`, { priority: 3 })
    } else if (n === 1) this.say('first-zone', `One section seen, ${this.zones.length - 1} to go. The arrows now lead to the next one.`, { priority: 2 })
    else if (n === 3) this.say('half-zones', 'Halfway round the island.', { priority: 1 })
  }

  shard(w) {
    const got = w.shards.filter((s) => s.taken).length
    this.happyUntil = this.t + 1.8
    if (got === w.shards.length) {
      this.partyUntil = this.t + 4.2
      const left = this.zones.length - w.visited.size
      this.say('all-shards', left ? `That was every shard. ${left} section${left === 1 ? '' : 's'} left to see.` : 'That was every shard and every section. You have seen the whole island.', { priority: 3 })
    } else if (got === 1) this.say('first-shard', `Your first shard. There are ${w.shards.length}, and the map shows where.`, { priority: 2 })
    else if (got === w.shards.length / 2) this.say('half-shards', `${got} down, ${got} to go.`)
  }

  landed(seconds) {
    if (seconds <= this.record) return
    this.record = seconds
    this.happyUntil = this.t + 1.2
    this.say('air', `${seconds.toFixed(1)} seconds in the air. That's your longest jump so far.`, { again: true, wait: 3 })
  }

  fell() {
    this.say('fell', 'The island ends there. Good to have you back.', { priority: 2 })
  }

  vision() {
    this.say('vision', 'This is roughly how I see things: boxes, distances and a predicted path.', { priority: 2 })
  }

  hologram(id) {
    this.opened.add(id)
    this.happyUntil = this.t + 1.5
    const left = HOLOGRAMS - this.opened.size
    this.say(`hologram-${this.opened.size}`, left ? `${left} more project${left === 1 ? ' has' : 's have'} a hologram like that.` : `That was the last hologram. You have seen all ${HOLOGRAMS}.`)
  }

  /** The visitor clicked the companion: always answer, with what is most useful right now. */
  tap(w) {
    this.happyUntil = this.t + 1.2
    this.line = null // an answer replaces whatever is showing
    const opt = { priority: 5, again: true }
    if (this.#introduce(w.near, opt)) return
    const g = this.goal
    if (g?.kind === 'zone') this.say('tap', `Next up: ${this.#place(g.zone)}, about ${this.#distance(g, w)} metres away.`, { ...opt, action: this.#go(g.zone) })
    else if (g) this.say('tap', `The nearest shard is about ${this.#distance(g, w)} metres away. Follow the arrows.`, opt)
    else this.say('tap', "You've found everything here. Want to say hello?", { ...opt, action: { type: 'go', id: 'contact', label: 'Open contact' } })
  }

  #introduce(zoneId, options) {
    const next = INTRODUCTIONS[zoneId]?.find(([id]) => !this.opened.has(id) && !this.said.has(`intro-${id}`))
    return !!next && this.say(`intro-${next[0]}`, next[1], { ...options, action: { type: 'hologram', id: next[0], label: 'Show me' } })
  }

  /* ------------------------------------------------------------ every frame */

  /** @param w { x, z, heading, speed, near, visited: Set, shards: [], reading, hold } */
  update(dt, w) {
    if (w.reading) return // the visitor is reading something else: say nothing, count nothing
    this.t += dt
    if (this.line && !w.hold && this.t >= this.line.until) {
      this.line = null
      this.quietUntil = this.t + PAUSE
    }
    if (this.next && this.t > this.next.expires) this.next = null
    if (!this.line && this.next && this.t >= this.quietUntil) {
      this.#show(this.next)
      this.next = null
    }
    if (this.t >= this.checkAt) {
      this.checkAt = this.t + 0.5
      this.#aim(w)
    }

    if (w.near !== this.near) {
      this.near = w.near
      this.nearSince = this.t
      this.introduced = false
    } else if (this.near && !this.introduced && this.t - this.nearSince > 1 && !this.line && !this.next && this.t >= this.quietUntil) {
      // one project per visit, as soon as nothing else is being said
      this.introduced = true
      this.#introduce(this.near, { priority: 2 })
    }

    this.still = Math.abs(w.speed) < 0.5 ? this.still + dt : 0
    if (this.still > [18, 70, 160][this.nudges] && !w.near && this.goal?.kind === 'zone') {
      this.nudges++
      this.say(`nudge-${this.nudges}`, `${this.#place(this.goal.zone)} is still unexplored, about ${this.#distance(this.goal, w)} metres from here.`, { action: this.#go(this.goal.zone) })
    }
  }

  /** Points to the nearest place not seen yet, preferring what lies ahead; afterwards to the nearest shard. */
  #aim(w) {
    const cost = (p) => {
      const d = Math.hypot(p.x - w.x, p.z - w.z)
      const ahead = d > 0.01 ? ((p.x - w.x) * Math.sin(w.heading) + (p.z - w.z) * Math.cos(w.heading)) / d : 1
      return d * (2.1 - 1.1 * ahead)
    }
    const zones = this.zones.filter((z) => !w.visited.has(z.id)).map((z) => ({ kind: 'zone', key: z.id, x: z.x, z: z.z, zone: z }))
    const options = zones.length ? zones : w.shards.map((s, i) => ({ kind: 'shard', key: `shard-${i}`, x: s.x, z: s.z, taken: s.taken })).filter((s) => !s.taken)
    if (!options.length) return (this.goal = null)
    const best = options.reduce((a, b) => (cost(b) < cost(a) ? b : a))
    const current = options.find((o) => o.key === this.goal?.key)
    // do not flicker between two places that are about as good
    this.goal = current && cost(current) < cost(best) * 1.45 ? current : best
  }

  get mood() {
    if (this.t < this.happyUntil || this.t < this.partyUntil) return 'happy'
    return this.still > 40 ? 'sleepy' : 'calm'
  }
}
