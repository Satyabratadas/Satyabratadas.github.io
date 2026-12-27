import { useEffect, useMemo, useState } from 'react'
import { Pause, Play } from 'lucide-react'
import { PATCH, SCANNER, SCENE, SHIPS, STRIDE, TEST, covers, windows } from '../../world/holo/shipsight.data'

const ALL = windows()
const HITS = ALL.map((w) => SHIPS.some((s) => covers(w, s)))

/** plot_images/test_cm_RF_pca.png in the project's repository. */
const MATRIX = [[596, 4], [21, 179]]

export default function ShipSightDemo() {
  const [at, setAt] = useState(0)
  const [playing, setPlaying] = useState(false)
  const last = ALL.length - 1

  useEffect(() => {
    if (!playing) return
    const timer = setInterval(() => {
      setAt((n) => {
        if (n + 1 >= last) setPlaying(false)
        return Math.min(last, n + 1)
      })
    }, 45)
    return () => clearInterval(timer)
  }, [playing, last])

  const flagged = useMemo(() => ALL.slice(0, at + 1).filter((_, i) => HITS[i]), [at])
  const toggle = () => {
    if (!playing && at === last) setAt(0)
    setPlaying((p) => !p)
  }
  const [wx, wy] = ALL[at]

  return (
    <div className="demo">
      <h4>How a scene is searched</h4>
      <p className="demo-lead">
        The window is {PATCH} pixels wide and moves {STRIDE} at a time, so every ship is seen by several overlapping patches.
      </p>
      <svg className="ship-sea" viewBox={`0 0 ${SCENE.w} ${SCENE.h}`} role="img" aria-label="A drawn sea with six ships and a square window moving across it.">
        <rect width={SCENE.w} height={SCENE.h} className="ship-water" />
        {SHIPS.map((s) => (
          <g key={`${s.x}`} transform={`translate(${s.x} ${s.y}) rotate(${(s.rot * 180) / Math.PI})`}>
            <path className="ship-wake" d={`M${-s.len / 2},0 L${-s.len * 1.25},${-s.len * 0.16} L${-s.len * 1.25},${s.len * 0.16}Z`} />
            <path className="ship-hull" d={`M${-s.len / 2},${-s.len * 0.11} H${s.len * 0.26} L${s.len / 2},0 L${s.len * 0.26},${s.len * 0.11} H${-s.len / 2}Z`} />
            <rect className="ship-deck" x={-s.len * 0.4} y={-s.len * 0.06} width={s.len * 0.2} height={s.len * 0.12} />
          </g>
        ))}
        {flagged.map(([x, y]) => <rect key={`${x}-${y}`} className="ship-flag" x={x} y={y} width={PATCH} height={PATCH} />)}
        <rect className="ship-window" x={wx} y={wy} width={PATCH} height={PATCH} />
      </svg>
      <div className="demo-controls">
        <button type="button" className="demo-button" onClick={toggle}>
          {playing ? <Pause size={15} aria-hidden="true" /> : <Play size={15} aria-hidden="true" />}
          {playing ? 'Pause' : 'Scan the scene'}
        </button>
        <label className="demo-slider">
          <span>Patch {at + 1} of {ALL.length}</span>
          <input
            type="range" min="0" max={last} value={at} aria-label="Patch"
            onChange={(e) => {
              setPlaying(false)
              setAt(Number(e.target.value))
            }}
          />
        </label>
      </div>
      <p className="demo-says">{flagged.length} patches marked so far.</p>
      <p className="demo-source">Drawn scene. Marks appear where I placed a ship, not where a model found one. The window size and step are the project&apos;s.</p>

      <h4>What the most accurate model got right</h4>
      <p className="demo-lead">Random Forest with PCA on {TEST.patches} test patches it had never seen: {TEST.right} correct. With Isomap, used to scan full scenes, it got {SCANNER.right}.</p>
      <table className="matrix">
        <thead><tr><th scope="col">Patch contains</th><th scope="col">Said &ldquo;no ship&rdquo;</th><th scope="col">Said &ldquo;ship&rdquo;</th></tr></thead>
        <tbody>
          <tr><th scope="row">No ship</th><td className="is-right">{MATRIX[0][0]}</td><td>{MATRIX[0][1]}</td></tr>
          <tr><th scope="row">A ship</th><td>{MATRIX[1][0]}</td><td className="is-right">{MATRIX[1][1]}</td></tr>
        </tbody>
      </table>
    </div>
  )
}
