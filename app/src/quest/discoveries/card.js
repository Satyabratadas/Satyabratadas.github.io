// The card under a discovery: what to do, one real button per piece, a way to skip and a way out.
// Everything the stones can do can also be done here, by keyboard, touch or screen reader.
import './discoveries.css'

export class Card {
  constructor({ onSkip, onLeave, onRead }) {
    const el = document.createElement('section')
    el.id = 'riddle'
    el.hidden = true
    el.setAttribute('aria-labelledby', 'riddle-title')
    el.innerHTML = `
      <header>
        <div><p>Optional discovery<span></span></p><h2 id="riddle-title"></h2></div>
        <div class="r-tools">
          <button type="button" data-do="skip">Show me</button>
          <button type="button" data-do="leave">Leave <kbd>Esc</kbd></button>
        </div>
      </header>
      <p id="riddle-text" role="status"></p>
      <div class="r-choices" role="group" aria-labelledby="riddle-title"></div>`
    document.body.append(el)
    this.el = el
    this.text = el.querySelector('#riddle-text')
    this.row = el.querySelector('.r-choices')
    this.skip = el.querySelector('[data-do="skip"]')
    this.choices = []
    this.skip.addEventListener('click', onSkip)
    el.querySelector('[data-do="leave"]').addEventListener('click', onLeave)
    this.onLeave = onLeave
    this.onRead = onRead
    this.row.addEventListener('click', (e) => {
      const b = e.target.closest('button')
      if (b?.dataset.at) this.choices[b.dataset.at]?.act()
    })
    el.addEventListener('keydown', (e) => this.#arrows(e))
  }

  open({ place, title, color }) {
    this.el.style.setProperty('--zc', color)
    this.el.querySelector('header span').textContent = ` · ${place}`
    this.el.querySelector('h2').textContent = title
    this.el.classList.remove('solved')
    this.skip.hidden = false
    this.row.innerHTML = ''
    this.el.hidden = false
    void this.el.offsetWidth // so the entrance is animated
    this.el.classList.add('show')
  }

  close() {
    this.el.classList.remove('show')
    this.el.hidden = true
  }

  say(html, tone = '') {
    this.text.innerHTML = html
    this.text.dataset.tone = tone
    this.text.classList.remove('beat')
    void this.text.offsetWidth
    this.text.classList.add('beat')
  }

  /** `choices` is a list of {label, act, used?, hint?}. Focus stays in the row while it changes. */
  offer(choices) {
    const held = [...this.row.children].indexOf(document.activeElement)
    this.choices = choices
    this.row.innerHTML = choices
      .map((c, i) => `<button type="button" data-at="${i}"${c.used ? ' disabled' : ''}><kbd>${i + 1}</kbd><span>${c.label}</span></button>`)
      .join('')
    if (held < 0) return
    const free = [...this.row.children].filter((b) => !b.disabled)
    ;(free.find((b) => +b.dataset.at >= held) ?? free[0])?.focus({ preventScroll: true })
  }

  focus() {
    this.row.querySelector('button:not(:disabled)')?.focus({ preventScroll: true })
  }

  /** The end: what was revealed, with links where there are any. */
  reward({ text, links = [], read }) {
    const inside = this.el.contains(document.activeElement)
    this.el.classList.add('solved')
    this.skip.hidden = true
    this.choices = []
    this.say(text, 'good')
    this.row.innerHTML = `${links.map(([label, href]) => `<a href="${href}"${href.startsWith('http') || href.endsWith('.pdf') ? ' target="_blank" rel="noopener"' : ''}>${label}</a>`).join('')}
      <button type="button" class="r-read">${read}</button><button type="button" class="r-done">Done</button>`
    this.row.querySelector('.r-read').addEventListener('click', this.onRead)
    this.row.querySelector('.r-done').addEventListener('click', this.onLeave)
    if (inside) this.row.querySelector('.r-done').focus({ preventScroll: true })
  }

  /** Keys that work wherever the focus is. Returns true when one was used. */
  key(e) {
    const n = /^(?:Digit|Numpad)([1-9])$/.exec(e.code)
    if (!n) return false
    const c = this.choices[n[1] - 1]
    if (c && !c.used) c.act()
    return true
  }

  #arrows(e) {
    const step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key]
    if (!step) return
    const all = [...this.el.querySelectorAll('button:not(:disabled):not([hidden]), a')]
    const i = all.indexOf(document.activeElement)
    if (i < 0) return
    e.preventDefault()
    all[(i + step + all.length) % all.length].focus({ preventScroll: true })
  }
}
