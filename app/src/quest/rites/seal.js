// The seal that shows how far the quest has come: six arcs, one per temple, each in its colour.
import { SITES } from '../world.js'

const R = 40
const GAP = 7 // degrees between arcs

const point = (deg) => {
  const a = ((deg - 90) * Math.PI) / 180
  return `${(50 + Math.cos(a) * R).toFixed(2)} ${(50 + Math.sin(a) * R).toFixed(2)}`
}

export class Seal {
  constructor() {
    this.el = document.createElement('div')
    this.el.id = 'seal'
    this.el.setAttribute('role', 'status')
    this.el.innerHTML = `
      <svg viewBox="0 0 100 100" aria-hidden="true">
        <circle cx="50" cy="50" r="30" class="s-inner"></circle>
        ${SITES.map((s, i) => `<path pathLength="1" data-seal="${s.id}" style="--zc:${s.color}" d="M${point(i * 60 - 30 + GAP / 2)} A${R} ${R} 0 0 1 ${point(i * 60 + 30 - GAP / 2)}"></path>`).join('')}
        <text x="50" y="51"></text>
      </svg>
      <p><b></b><span></span></p>`
    document.body.append(this.el)
    this.timer = 0
  }

  /** Mark flames as lit without showing anything. */
  sync(lit) {
    for (const path of this.el.querySelectorAll('[data-seal]')) path.classList.toggle('lit', lit.has(path.dataset.seal))
    this.el.querySelector('text').textContent = lit.size
  }

  show(lit, site, name, ms = 4200) {
    this.el.style.setProperty('--zc', site.color)
    this.el.querySelector('b').textContent = name
    this.el.querySelector('span').textContent = `Its flame awakens · ${lit.size} of ${SITES.length}`
    this.el.classList.add('show')
    // the arcs that were already lit are there from the start; the new one is drawn
    requestAnimationFrame(() => this.sync(lit))
    clearTimeout(this.timer)
    this.timer = setTimeout(() => this.el.classList.remove('show'), ms)
  }
}
