import { useEffect, useRef, useState } from 'react'

const H = 270
const M = { top: 16, right: 18, bottom: 38, left: 46 }

/**
 * Lines over a shared x axis with one selected column. Pointing at the plot picks the nearest column;
 * the caller also offers a native slider, so every value can be reached by keyboard.
 * series: [{ name, color, values }]   marks: [{ index, label }]
 */
export default function LineChart({ xs, series, yDomain, yTicks, formatX, formatY, xLabel, selected, onSelect, marks = [], label }) {
  const svgRef = useRef(null)
  const [W, setW] = useState(640) // drawn at its real width, so labels keep their size on every screen
  useEffect(() => {
    const observer = new ResizeObserver(([e]) => setW(Math.max(260, Math.round(e.contentRect.width))))
    observer.observe(svgRef.current)
    return () => observer.disconnect()
  }, [])

  const [y0, y1] = yDomain
  const [x0, x1] = [xs[0], xs[xs.length - 1]]
  const x = (v) => M.left + ((v - x0) / (x1 - x0)) * (W - M.left - M.right)
  const y = (v) => H - M.bottom - ((v - y0) / (y1 - y0)) * (H - M.top - M.bottom)
  const cx = x(xs[selected])

  const pick = (e) => {
    const box = svgRef.current.getBoundingClientRect()
    const px = ((e.clientX - box.left) / box.width) * W
    onSelect(xs.reduce((near, v, i) => (Math.abs(x(v) - px) < Math.abs(x(xs[near]) - px) ? i : near), 0))
  }

  return (
    <figure className="chart">
      <figcaption className="chart-legend">
        {series.map((s) => (
          <span key={s.name} className="chart-key">
            <span className="chart-swatch" style={{ background: s.color }} aria-hidden="true" />
            {s.name} <b>{formatY(s.values[selected])}</b>
          </span>
        ))}
      </figcaption>
      <svg
        ref={svgRef}
        viewBox={`0 0 ${W} ${H}`}
        height={H}
        className="chart-svg"
        role="img"
        aria-label={label}
        onPointerMove={(e) => e.pointerType === 'mouse' && pick(e)}
        onPointerDown={pick}
      >
        {yTicks.map((t) => (
          <g key={t}>
            <line className="chart-grid" x1={M.left} x2={W - M.right} y1={y(t)} y2={y(t)} />
            <text className="chart-tick" x={M.left - 8} y={y(t) + 4} textAnchor="end">{formatY(t)}</text>
          </g>
        ))}
        {xs.map((v, i) => (xs.length < 8 || i === 0 || (i + 1) % 5 === 0) && (
          <text key={v} className="chart-tick" x={x(v)} y={H - 18} textAnchor="middle">{formatX(v)}</text>
        ))}
        {xLabel && <text className="chart-tick" x={W - M.right} y={H - 2} textAnchor="end">{xLabel}</text>}
        {marks.map((m) => (
          <g key={m.index}>
            <line className="chart-mark" x1={x(xs[m.index])} x2={x(xs[m.index])} y1={M.top} y2={H - M.bottom} />
            <text className="chart-tick" x={x(xs[m.index]) + 5} y={M.top + 9}>{m.label}</text>
          </g>
        ))}
        <line className="chart-cross" x1={cx} x2={cx} y1={M.top} y2={H - M.bottom} />
        {series.map((s) => (
          <g key={s.name}>
            <polyline className="chart-line" stroke={s.color} points={s.values.map((v, i) => `${x(xs[i])},${y(v)}`).join(' ')} />
            <circle className="chart-dot" fill={s.color} cx={cx} cy={y(s.values[selected])} r="5" />
          </g>
        ))}
      </svg>
    </figure>
  )
}
