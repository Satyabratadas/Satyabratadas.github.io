import { useEffect, useRef } from 'react'
import { prefersReduced } from './motion'

const parse = (text) => /^(\D*)([\d,]+)(.*)$/s.exec(text)

/**
 * Counts up to a figure such as "20,000+" once, when it scrolls into view.
 * The real text is what gets rendered; the count is painted over it, so the figure is right
 * before, after and without the animation. A later change (live stats) counts from the old value.
 */
export default function CountUp({ text, className, duration = 1100 }) {
  const ref = useRef(null)
  const shown = useRef(0)

  useEffect(() => {
    const el = ref.current
    const [, before, digits, after] = parse(text) ?? []
    const goal = Number(digits?.replaceAll(',', ''))
    if (!goal || prefersReduced()) {
      shown.current = goal
      return
    }
    const grouped = digits.includes(',')
    let frame = 0
    const run = () => {
      const from = shown.current
      const start = performance.now()
      const tick = (now) => {
        const t = Math.min(1, (now - start) / duration)
        const n = Math.round(from + (goal - from) * (1 - (1 - t) ** 4))
        shown.current = n
        el.textContent = t < 1 ? `${before}${grouped ? n.toLocaleString('en-US') : n}${after}` : text
        if (t < 1) frame = requestAnimationFrame(tick)
      }
      if (from !== goal) tick(start)
    }
    const observer = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting) return
      observer.disconnect()
      run()
    }, { threshold: 0.6 })
    observer.observe(el)
    return () => {
      observer.disconnect()
      cancelAnimationFrame(frame)
      el.textContent = text
    }
  }, [text, duration])

  return (
    <span className={className}>
      <span className="sr-only">{text}</span>
      {/* the widest state holds the space, so nothing beside it moves while it counts */}
      <span className="count-up" aria-hidden="true">
        <span className="count-up-size">{text}</span>
        <span ref={ref} className="count-up-value">{text}</span>
      </span>
    </span>
  )
}
