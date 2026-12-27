// Speed and boost, drawn as a ring round the minimap so it needs no extra room on small screens.
import { DRIVE } from './drive.js'

const SWEEP = 75 // percent of the circle the dial covers

export class SpeedGauge {
  constructor(dial, label) {
    this.dial = dial
    this.label = label
    const at = (speed) => (SWEEP * speed) / DRIVE.boostSpeed
    const ring = (cls, from, to) => `<circle class="${cls}" cx="50" cy="50" r="47" pathLength="100" stroke-dasharray="${to - from} 200" stroke-dashoffset="${-from}"/>`
    dial.insertAdjacentHTML(
      'beforeend',
      `<svg id="gauge" viewBox="0 0 100 100" aria-hidden="true">
        ${ring('g-track', 0, at(DRIVE.maxSpeed) - 0.8)}${ring('g-track g-zone', at(DRIVE.maxSpeed) + 0.8, SWEEP)}${ring('g-fill', 0, 0)}
      </svg>`,
    )
    this.fill = dial.querySelector('.g-fill')
    this.shown = -1
    this.number = -1
    this.boosting = false
  }

  update(speed, boost) {
    const v = Math.min(Math.abs(speed), DRIVE.boostSpeed)
    const arc = Math.round(((SWEEP * v) / DRIVE.boostSpeed) * 4) / 4
    if (arc !== this.shown) {
      this.shown = arc
      this.fill.setAttribute('stroke-dasharray', `${arc} 200`)
    }
    const kmh = Math.round(v * 3.6)
    if (kmh !== this.number) {
      this.number = kmh
      this.label.textContent = kmh
    }
    if (boost !== this.boosting) {
      this.boosting = boost
      this.dial.parentElement.classList.toggle('boosting', boost)
    }
  }
}
