// A cinematic: something that changes over time, with cues along the way. Skipping it still runs
// every cue that was left, so the world ends up the same whether or not somebody watched.

const STEERING = /^(Key[WASD]|Arrow|Shift|Space)/
const SETTLE = 1.2 // seconds in which steering does not skip yet

/**
 * Whether this key press asks to skip `sequence`. A sequence often starts while somebody is driving
 * or walking: the key they are still holding repeats, and the next few taps are meant for the road.
 */
export function skips(e, sequence) {
  if (e.code === 'Enter') e.preventDefault() // or it would press whatever is focused after the skip
  return !e.repeat && !(sequence.time < SETTLE && STEERING.test(e.code))
}

export class Sequence {
  /**
   * `cues` is a list of [seconds, (skipped) => void]. `update(time, dt)` runs every step, and
   * `done(skipped)` runs once at the end.
   */
  constructor({ duration, cues = [], update = () => {}, done = () => {} }) {
    this.duration = duration
    this.cues = [...cues].sort((a, b) => a[0] - b[0])
    this.update = update
    this.done = done
    this.time = 0
    this.next = 0
    this.over = false
  }

  step(dt) {
    if (this.over) return
    this.time = Math.min(this.duration, this.time + dt)
    this.#run(this.time, false)
    if (this.over) return // a cue may end it
    this.update(this.time, dt)
    if (this.time >= this.duration) this.#end(false)
  }

  /** Jump to the end. */
  skip() {
    if (this.over) return
    this.#run(Infinity, true)
    if (this.over) return
    this.time = this.duration
    this.update(this.duration, 0)
    this.#end(true)
  }

  #run(until, skipped) {
    while (this.next < this.cues.length && this.cues[this.next][0] <= until) this.cues[this.next++][1](skipped)
  }

  #end(skipped) {
    this.over = true
    this.done(skipped)
  }
}
