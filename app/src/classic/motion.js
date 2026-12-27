import { useEffect, useSyncExternalStore } from 'react'

// The classic page's whole motion system: one observer, one pointer listener, one scroll reader.
// Everything moves with transform and opacity, and nothing moves when the visitor asked for less motion.

const QUERY = '(prefers-reduced-motion: reduce)'
export const EASE = 'cubic-bezier(0.16, 1, 0.3, 1)'
export const prefersReduced = () => window.matchMedia(QUERY).matches

function subscribe(onChange) {
  const media = window.matchMedia(QUERY)
  media.addEventListener('change', onChange)
  return () => media.removeEventListener('change', onChange)
}
export const useReducedMotion = () => useSyncExternalStore(subscribe, prefersReduced)

const REVEAL = [
  '.sagar-section-header', '.section-header', '.sagar-about-left', '.about-content > *', '.sagar-highlight-card-grid > *',
  '.sagar-edu-row', '#presentation .info-card', '.active-skill-spotlight', '.skill-category-card', '.leetcode-showcase-card',
  '.timeline-item', '#hackathons .info-card', '.project-card', '.mode-strip', '.sagar-contact-reachout-cards > *', '.contact-card',
].join(',')

export const SPOTLIGHT = '.info-card, .project-card, .timeline-card, .sagar-edu-card, .sagar-contact-card, .mode-card'

/** Cards that are still below the fold wait, then rise in as they arrive. Neighbours follow each other. */
function reveals(root) {
  const waiting = new Set()
  const show = (el, order = 0) => {
    if (!waiting.delete(el)) return
    observer.unobserve(el)
    el.classList.remove('rv-wait')
    el.animate([{ opacity: 0, transform: 'translateY(14px)' }, { opacity: 1, transform: 'none' }], {
      duration: 560,
      delay: Math.min(order, 4) * 60,
      easing: EASE,
      fill: 'backwards',
    })
  }
  const observer = new IntersectionObserver(
    (entries) => {
      const arriving = entries.filter((e) => e.isIntersecting || e.boundingClientRect.bottom < 0)
      arriving.forEach((e, i) => show(e.target, i))
      // A jump (the End key, a menu link) can skip past cards without the observer seeing them
      if (arriving.length) for (const el of waiting) if (el.getBoundingClientRect().bottom < 0) show(el)
    },
    { rootMargin: '0px 0px -6% 0px' },
  )
  for (const el of root.querySelectorAll(REVEAL)) {
    if (el.getBoundingClientRect().top < window.innerHeight) continue
    el.classList.add('rv-wait')
    waiting.add(el)
    observer.observe(el)
  }
  // Nothing may stay hidden on paper, or for someone tabbing or searching ahead of the scroll position
  const showAll = () => [...waiting].forEach((el) => show(el))
  const onFocus = (e) => {
    const card = e.target.closest?.('.rv-wait')
    if (card) show(card)
  }
  window.addEventListener('beforeprint', showAll)
  root.addEventListener('focusin', onFocus)
  return () => {
    observer.disconnect()
    waiting.forEach((el) => el.classList.remove('rv-wait'))
    window.removeEventListener('beforeprint', showAll)
    root.removeEventListener('focusin', onFocus)
  }
}

/** Light under the pointer. The card's position is read once on entry, not on every move. */
function spotlight(root) {
  let card = null
  let box = null
  let frame = 0
  let x = 0
  let y = 0
  const draw = () => {
    frame = 0
    if (!card) return
    card.style.setProperty('--mouse-x', `${x - box.left}px`)
    card.style.setProperty('--mouse-y', `${y - box.top}px`)
  }
  const onMove = (e) => {
    const next = e.target.closest?.(SPOTLIGHT) ?? null
    if (next !== card) {
      card = next
      box = card?.getBoundingClientRect()
    }
    if (!card) return
    x = e.clientX
    y = e.clientY
    frame ||= requestAnimationFrame(draw)
  }
  const onScroll = () => {
    card = null
  }
  root.addEventListener('pointermove', onMove, { passive: true })
  window.addEventListener('scroll', onScroll, { passive: true })
  return () => {
    cancelAnimationFrame(frame)
    root.removeEventListener('pointermove', onMove)
    window.removeEventListener('scroll', onScroll)
  }
}

/** Fills each .progress-rail as the reader moves down it, and marks the stops already passed. */
function rails(root) {
  const list = [...root.querySelectorAll('.progress-rail')]
  let frame = 0
  const read = () => {
    frame = 0
    const line = window.innerHeight * 0.62
    const boxes = list.map((el) => el.getBoundingClientRect())
    list.forEach((el, i) => {
      const { top, height, bottom } = boxes[i]
      if (bottom < -200 || top > window.innerHeight + 200) return
      el.style.setProperty('--progress', Math.min(1, Math.max(0, (line - top) / height)).toFixed(4))
    })
  }
  const onScroll = () => {
    frame ||= requestAnimationFrame(read)
  }
  read()
  window.addEventListener('scroll', onScroll, { passive: true })
  window.addEventListener('resize', onScroll)
  return () => {
    cancelAnimationFrame(frame)
    window.removeEventListener('scroll', onScroll)
    window.removeEventListener('resize', onScroll)
  }
}

export function useClassicMotion(rootRef) {
  const reduced = useReducedMotion()
  useEffect(() => {
    const root = rootRef.current
    if (reduced) {
      root.querySelectorAll('.progress-rail').forEach((el) => el.style.setProperty('--progress', '1'))
      return
    }
    const stop = [reveals(root), rails(root)]
    if (window.matchMedia('(hover: hover)').matches) stop.push(spotlight(root))
    return () => stop.forEach((fn) => fn())
  }, [rootRef, reduced])
}
