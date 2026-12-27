import { useCallback, useEffect, useRef, useState } from 'react'
import { ChevronLeft, ChevronRight } from 'lucide-react'

/** Where a line leaves a box when it heads for another: the side that faces it. */
function anchors(a, b) {
  const dx = b.x + b.w / 2 - (a.x + a.w / 2)
  const dy = b.y + b.h / 2 - (a.y + a.h / 2)
  const gapX = Math.max(b.x - (a.x + a.w), a.x - (b.x + b.w))
  const gapY = Math.max(b.y - (a.y + a.h), a.y - (b.y + b.h))
  if (gapX >= gapY) {
    const s = Math.sign(dx) || 1
    const p = [s > 0 ? a.x + a.w : a.x, a.y + a.h / 2]
    const q = [s > 0 ? b.x : b.x + b.w, b.y + b.h / 2]
    const k = Math.max(14, Math.abs(q[0] - p[0]) / 2)
    return `M${p} C${p[0] + s * k},${p[1]} ${q[0] - s * k},${q[1]} ${q}`
  }
  const s = Math.sign(dy) || 1
  const p = [a.x + a.w / 2, s > 0 ? a.y + a.h : a.y]
  const q = [b.x + b.w / 2, s > 0 ? b.y : b.y + b.h]
  const k = Math.max(10, Math.abs(q[1] - p[1]) / 2)
  return `M${p} C${p[0]},${p[1] + s * k} ${q[0]},${q[1] - s * k} ${q}`
}

/**
 * A system you can walk through. Nodes are real buttons in reading order, so the diagram works by keyboard,
 * by touch and as a plain list for screen readers. Lines are measured from the boxes, whatever the layout.
 *
 * nodes: [{ id, at: [column, row], label, sub?, text, mine? }]   edges: [[from, to]]
 */
export default function SystemDiagram({ nodes, edges, columns, title }) {
  const boardRef = useRef(null)
  const [paths, setPaths] = useState([])
  const [step, setStep] = useState(0)
  const current = nodes[step]

  const measure = useCallback(() => {
    const board = boardRef.current
    if (!board) return
    const boxes = Object.fromEntries(
      [...board.querySelectorAll('[data-node]')].map((el) => [
        el.dataset.node,
        { x: el.offsetLeft, y: el.offsetTop, w: el.offsetWidth, h: el.offsetHeight },
      ]),
    )
    setPaths(edges.map(([from, to]) => ({ from, to, d: anchors(boxes[from], boxes[to]) })))
  }, [edges])

  useEffect(() => {
    const observer = new ResizeObserver(measure)
    observer.observe(boardRef.current)
    return () => observer.disconnect()
  }, [measure])

  const go = (by) => setStep((s) => (s + by + nodes.length) % nodes.length)
  const near = new Set(edges.flatMap(([a, b]) => (a === current.id ? [b] : b === current.id ? [a] : [])))
  // On a solo project every part would be marked, which says nothing
  const hasMine = nodes.some((n) => n.mine) && !nodes.every((n) => n.mine)

  return (
    <div className="sys" role="group" aria-label={title}>
      <div className="sys-board" ref={boardRef} style={{ '--cols': columns }}>
        <svg className="sys-lines" aria-hidden="true">
          {paths.map(({ from, to, d }) => {
            const on = from === current.id || to === current.id
            return (
              <g key={`${from}-${to}`} className={on ? 'is-on' : undefined}>
                <path className="sys-line" d={d} />
                {on && <path className="sys-pulse" d={d} pathLength="100" />}
              </g>
            )
          })}
        </svg>
        {nodes.map((n, i) => (
          <button
            key={n.id}
            type="button"
            data-node={n.id}
            className={`sys-node${hasMine && n.mine ? ' is-mine' : ''}${near.has(n.id) ? ' is-near' : ''}`}
            style={{ '--col': n.at[0], '--row': n.at[1] }}
            aria-pressed={i === step}
            onClick={() => setStep(i)}
          >
            <span className="sys-label">{n.label}</span>
            {n.sub && <span className="sys-sub">{n.sub}</span>}
          </button>
        ))}
      </div>

      <div className="sys-read">
        <div className="sys-read-text" aria-live="polite">
          <p key={current.id}>
            <strong>{current.label}.</strong> {current.text}
          </p>
        </div>
        <div className="sys-steps">
          <button type="button" className="sys-step" onClick={() => go(-1)} aria-label="Previous part"><ChevronLeft size={16} /></button>
          <span className="sys-count">{step + 1} of {nodes.length}</span>
          <button type="button" className="sys-step" onClick={() => go(1)} aria-label="Next part"><ChevronRight size={16} /></button>
        </div>
      </div>
      {hasMine && <p className="sys-key"><span className="sys-key-mark" aria-hidden="true" /> Marked parts are the ones I built.</p>}
    </div>
  )
}
