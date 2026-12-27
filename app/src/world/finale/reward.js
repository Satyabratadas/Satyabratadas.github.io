// What the visitor is left with at the end: one sentence and four ways on.
import { PROFILE } from '../data.js'
import './reward.css'

export class Reward {
  /** `other` leads to the other mode, `stay` returns to the island, `again` replays the ending. */
  constructor({ icon, other, stay, again }) {
    this.el = document.createElement('section')
    this.el.id = 'reward'
    this.el.hidden = true
    this.el.setAttribute('role', 'dialog')
    this.el.setAttribute('aria-modal', 'true')
    this.el.setAttribute('aria-labelledby', 'reward-title')
    this.el.innerHTML = `
      <div class="reward-card" tabindex="-1">
        <p class="reward-count"></p>
        <h2 id="reward-title">You've explored the systems I've built. <em>Let's build something together.</em></h2>
        <div class="reward-actions">
          <a class="first" href="${PROFILE.resume}" target="_blank" rel="noopener">${icon('resume')}<span>View Resume</span></a>
          <a href="${PROFILE.linkedin}" target="_blank" rel="noopener">${icon('linkedin')}<span>Connect on LinkedIn</span></a>
          <button type="button" data-do="other">${icon('spark')}<span>Explore the Other World</span></button>
          <button type="button" data-do="stay">${icon('pointer')}<span>Continue Exploring</span></button>
        </div>
        <button type="button" class="reward-again" data-do="again">Watch again</button>
      </div>`
    document.body.append(this.el)
    this.card = this.el.querySelector('.reward-card')
    const does = { other, stay, again }
    this.el.addEventListener('click', (e) => does[e.target.closest('[data-do]')?.dataset.do]?.())
    // Tab stays inside while the dialog is open
    this.el.addEventListener('keydown', (e) => {
      if (e.key !== 'Tab') return
      const all = [...this.el.querySelectorAll('a, button')].filter((x) => x.getClientRects().length) // small screens hide one
      const edges = e.shiftKey ? [all[0], this.card] : [all.at(-1)]
      if (!edges.includes(document.activeElement)) return
      e.preventDefault()
      ;(e.shiftKey ? all.at(-1) : all[0]).focus()
    })
  }

  open(count) {
    this.el.querySelector('.reward-count').textContent = count
    this.el.hidden = false
    // not the first link: the key that skipped the sequence may still be down
    this.card.focus({ preventScroll: true })
  }

  close() {
    this.el.hidden = true
  }
}
