// What a visitor has found in either 3D mode, kept in this browser only. The format carries a
// version, damaged or unknown data never breaks a page, and each mode writes only its own part, so
// both can be open in two tabs.

export const KEY = 'sd_progress'
export const VERSION = 1

/** The lists each mode keeps, and what a valid entry looks like. */
const SHAPE = {
  world: { shards: isIndex, visited: isName },
  quest: { flames: isName, relics: isIndex, found: isName },
}

function isIndex(v) {
  return Number.isInteger(v) && v >= 0 && v < 64
}
function isName(v) {
  return typeof v === 'string' && /^[a-z]{2,20}$/.test(v)
}

const blankMode = (mode) => ({ ...Object.fromEntries(Object.keys(SHAPE[mode]).map((k) => [k, []])), done: false })
export const blank = () => ({ v: VERSION, world: blankMode('world'), quest: blankMode('quest') })

/** Turn whatever was stored into valid progress. Unknown versions keep what still makes sense. */
export function parse(text) {
  const out = blank()
  let raw = null
  try {
    raw = JSON.parse(text)
  } catch {
    return out
  }
  if (!raw || typeof raw !== 'object') return out
  for (const mode of Object.keys(SHAPE)) {
    const from = raw[mode]
    if (!from || typeof from !== 'object') continue
    for (const [list, valid] of Object.entries(SHAPE[mode])) {
      if (Array.isArray(from[list])) out[mode][list] = [...new Set(from[list].filter(valid))]
    }
    out[mode].done = from.done === true
  }
  return out
}

function browserStorage() {
  try {
    return window.localStorage
  } catch {
    return null // blocked by the browser's privacy settings: progress lasts until the page closes
  }
}

export class Progress {
  constructor(mode, storage = browserStorage()) {
    this.mode = mode
    this.storage = storage
    this.data = this.#read()[mode]
  }

  /** The other mode's progress, as it is right now. */
  other() {
    return this.#read()[this.mode === 'world' ? 'quest' : 'world']
  }

  has(list, id) {
    return this.data[list].includes(id)
  }

  add(list, id) {
    if (this.has(list, id)) return
    this.data[list].push(id)
    this.#write()
  }

  finish() {
    if (this.data.done) return
    this.data.done = true
    this.#write()
  }

  /** Forget this mode only. */
  reset() {
    this.data = blankMode(this.mode)
    this.#write()
  }

  get empty() {
    return !this.data.done && Object.keys(SHAPE[this.mode]).every((k) => !this.data[k].length)
  }

  #read() {
    try {
      return parse(this.storage?.getItem(KEY) ?? '')
    } catch {
      return blank()
    }
  }

  #write() {
    try {
      this.storage?.setItem(KEY, JSON.stringify({ ...this.#read(), v: VERSION, [this.mode]: this.data }))
    } catch {
      // storage is full or blocked; the visit goes on without saving
    }
  }
}
