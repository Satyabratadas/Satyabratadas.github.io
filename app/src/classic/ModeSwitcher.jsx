import { useEffect, useId, useRef, useState } from 'react'
import { ArrowRight, Check, ChevronDown, Compass } from 'lucide-react'

const MODES = [
  {
    id: 'classic',
    name: 'Classic Portfolio',
    line: 'Everything on one page. You are here.',
    image: '/previews/classic.webp',
  },
  {
    id: 'game',
    name: 'Game Mode',
    world: 'The World',
    line: 'Drive a rover through a neon city of projects.',
    href: '/world/',
    image: '/previews/game.webp',
  },
  {
    id: 'quest',
    name: 'Quest Mode',
    world: 'The Chronicle',
    line: 'Walk an ancient valley and light six flames.',
    href: '/quest/',
    image: '/previews/quest.webp',
  },
]

function ModeCard({ mode, heading = false }) {
  const Name = heading ? 'h3' : 'span'
  const here = !mode.href
  const inside = (
    <>
      <span className="mode-shot">
        <img src={mode.image} alt="" width="640" height="360" loading="lazy" decoding="async" />
      </span>
      <span className="mode-text">
        <Name className="mode-name">
          {mode.name}
          {mode.world && <span className="mode-world"> — {mode.world}</span>}
        </Name>
        <span className="mode-line">{mode.line}</span>
      </span>
      {here ? <Check className="mode-go" size={16} aria-hidden="true" /> : <ArrowRight className="mode-go" size={16} aria-hidden="true" />}
    </>
  )
  const className = `mode-card mode-card--${mode.id}`
  return here ? (
    <div className={className} aria-current="page">{inside}</div>
  ) : (
    <a className={className} href={mode.href}>{inside}</a>
  )
}

/** Navigation entry for the three ways to see this portfolio. */
export default function ModeSwitcher() {
  const [open, setOpen] = useState(false)
  const rootRef = useRef(null)
  const buttonRef = useRef(null)
  const panelId = useId()

  useEffect(() => {
    if (!open) return
    const onDown = (e) => {
      if (!rootRef.current.contains(e.target)) setOpen(false)
    }
    const onKey = (e) => {
      if (e.key !== 'Escape') return
      setOpen(false)
      buttonRef.current.focus()
    }
    const onFocus = (e) => {
      if (!rootRef.current.contains(e.target)) setOpen(false)
    }
    document.addEventListener('pointerdown', onDown)
    document.addEventListener('keydown', onKey)
    document.addEventListener('focusin', onFocus)
    return () => {
      document.removeEventListener('pointerdown', onDown)
      document.removeEventListener('keydown', onKey)
      document.removeEventListener('focusin', onFocus)
    }
  }, [open])

  return (
    <div className="mode-switcher" ref={rootRef}>
      <button
        ref={buttonRef}
        type="button"
        className="mode-button"
        aria-expanded={open}
        aria-controls={panelId}
        onClick={() => setOpen((v) => !v)}
      >
        <Compass size={16} aria-hidden="true" />
        <span>Modes</span>
        <ChevronDown className="mode-chevron" size={14} aria-hidden="true" />
      </button>
      {open && (
        <div id={panelId} className="mode-panel" role="group" aria-label="Ways to explore this portfolio" data-lenis-prevent>
          {MODES.map((mode) => <ModeCard key={mode.id} mode={mode} />)}
        </div>
      )}
    </div>
  )
}

/** Compact links for the phone menu. */
export function ModeLinks() {
  return (
    <div className="mode-links">
      {MODES.filter((m) => m.href).map((mode) => (
        <a key={mode.id} href={mode.href} className={`mode-link mode-link--${mode.id}`}>
          <img src={mode.image} alt="" width="64" height="36" />
          <span>{mode.name} — {mode.world}</span>
        </a>
      ))}
    </div>
  )
}

/** The two worlds, offered after the projects. */
export function ModeStrip() {
  return (
    <aside className="mode-strip" aria-label="Other ways to explore this portfolio">
      <p className="mode-strip-lead">
        The same portfolio also exists as two 3D worlds I built with Three.js. Nothing in them is missing from this page.
      </p>
      <div className="mode-strip-cards">
        {MODES.filter((m) => m.href).map((mode) => <ModeCard key={mode.id} mode={mode} heading />)}
      </div>
    </aside>
  )
}
