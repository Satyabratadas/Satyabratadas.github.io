// Small HUD pieces shared by both 3D modes.
import { CHOICES } from './quality.js'

const LABEL = { auto: 'Auto', high: 'High', medium: 'Medium', low: 'Low' }
const ABOUT = {
  auto: 'Adjusts itself to keep things smooth.',
  high: 'Full resolution, best shadows and lighting.',
  medium: 'Lower resolution and lighter shadows.',
  low: 'For older laptops and phones.',
}

/** Toolbar button with an Auto / High / Medium / Low menu. Returns a refresh function. */
export function mountGraphicsMenu(button, quality) {
  const menu = document.createElement('div')
  menu.id = 'gfx-menu'
  menu.className = 'glass'
  menu.hidden = true
  menu.innerHTML = `
    <p id="gfx-title">Graphics</p>
    <div role="radiogroup" aria-labelledby="gfx-title">
      ${CHOICES.map((c) => `<button type="button" role="radio" data-gfx="${c}"><b>${LABEL[c]}</b><small>${ABOUT[c]}</small></button>`).join('')}
    </div>
    <p id="gfx-now" aria-live="polite"></p>`
  button.after(menu)
  button.setAttribute('aria-haspopup', 'true')
  button.setAttribute('aria-controls', 'gfx-menu')
  const options = [...menu.querySelectorAll('[data-gfx]')]

  const refresh = () => {
    for (const o of options) {
      const on = o.dataset.gfx === quality.choice
      o.setAttribute('aria-checked', String(on))
      o.tabIndex = on ? 0 : -1
    }
    menu.querySelector('#gfx-now').textContent = `Now: ${LABEL[quality.level]} at ${+quality.pixelRatio.toFixed(2)}× resolution`
  }
  const toggle = (open) => {
    menu.hidden = !open
    button.setAttribute('aria-expanded', String(open))
    if (open) options.find((o) => o.tabIndex === 0)?.focus({ preventScroll: true })
  }
  button.addEventListener('click', () => toggle(menu.hidden))
  menu.addEventListener('click', (e) => {
    const o = e.target.closest('[data-gfx]')
    if (o) quality.set(o.dataset.gfx)
  })
  menu.addEventListener('keydown', (e) => {
    e.stopPropagation() // arrows move between options here, not the player
    if (e.key === 'Escape') {
      toggle(false)
      button.focus()
    }
    const step = { ArrowDown: 1, ArrowRight: 1, ArrowUp: -1, ArrowLeft: -1 }[e.key]
    if (!step) return
    e.preventDefault()
    const next = options[(options.indexOf(document.activeElement) + step + options.length) % options.length]
    quality.set(next.dataset.gfx)
    next.focus()
  })
  document.addEventListener('pointerdown', (e) => {
    if (!menu.hidden && !menu.contains(e.target) && !button.contains(e.target)) toggle(false)
  })
  toggle(false)
  refresh()
  return refresh
}

/**
 * True when a key press belongs to a focused button or link, not to the game. Mouse clicks give
 * focus back, so Space keeps meaning "jump" for anyone not navigating by keyboard.
 */
export const isForControl = (e) => (e.code === 'Enter' || e.code === 'Space') && !!e.target.closest?.('button, a')

export function releaseFocusAfterClick(root) {
  root.addEventListener('click', (e) => {
    if (e.detail > 0) e.target.closest('button, a')?.blur()
  })
}

/** Drawing stops by itself in a hidden tab, sound does not. Mute settings are left alone. */
export function pauseSoundWhenHidden(sound) {
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) sound.ctx?.suspend()
    else sound.ctx?.resume()
  })
}
