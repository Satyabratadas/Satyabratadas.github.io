import { useMemo, useState } from 'react'
import { BOWL, PAPERS, STATUS_TEXT, STEPS, descend, largestGap, stepText } from '../../world/holo/summariq.data'

function Equation({ tokens }) {
  if (!tokens) return <span className="eq-none">No such line</span>
  return (
    <span className="eq">
      {tokens.map((tok, i) => {
        const symbol = tok.hat || tok.root ? <span className={`${tok.hat ? 'eq-hat' : ''} ${tok.root ? 'eq-root' : ''}`}>{tok.text}</span> : tok.text
        const body = (
          <>
            {symbol}
            {tok.sup && <sup>{tok.sup}</sup>}
            {tok.sub && <sub>{tok.sub}</sub>}
          </>
        )
        return tok.add ? <mark key={i}>{body}</mark> : <span key={i}>{body}</span>
      })}
    </span>
  )
}

const px = (x) => 210 + x * 42
const py = (y) => 105 - y * 27
const line = (path) => path.map(([x, y]) => `${px(x).toFixed(1)},${py(y).toFixed(1)}`).join(' ')
const ADAM = descend()

export default function SummarIQDemo() {
  const [step, setStep] = useState(STEPS.length - 1)
  const [decay, setDecay] = useState(3)
  const lambda = decay / 100
  const adamw = useMemo(() => descend({ lambda }), [lambda])
  const same = largestGap(ADAM, adamw) < 1e-9

  return (
    <div className="demo">
      <h4>What changed from Adam to AdamW</h4>
      <p className="demo-lead">SummarIQ&apos;s saved comparison of the two papers, line by line. Added parts are highlighted.</p>
      <div className="eq-heads" aria-hidden="true">
        {PAPERS.map((p) => <span key={p.id}>{p.short}, arXiv {p.id}</span>)}
      </div>
      <ol className="eq-rows">
        {STEPS.map((s, i) => (
          <li key={s.what}>
            <button type="button" className={`eq-row is-${s.status}`} aria-pressed={i === step} onClick={() => setStep(i)}>
              <span className="eq-what">{s.what}<em>{STATUS_TEXT[s.status]}</em></span>
              <span className="eq-pair"><Equation tokens={s.a} /><Equation tokens={s.b} /></span>
            </button>
          </li>
        ))}
      </ol>
      <p className="demo-says" aria-live="polite">{stepText(step)}</p>

      <h4>Does the difference matter?</h4>
      <p className="demo-lead">Both rules start at the same point and walk down the same bowl. Weight decay pulls AdamW towards zero.</p>
      <svg className="eq-bowl" viewBox="0 0 420 210" role="img" aria-label={same ? 'Both paths are identical.' : 'The two paths end at different points.'}>
        {[0.6, 1.3, 2.1, 3, 4].map((r) => (
          <ellipse key={r} className="eq-contour" cx={px(BOWL.cx)} cy={py(BOWL.cy)} rx={(r * 42) / Math.sqrt(BOWL.kx)} ry={(r * 27) / Math.sqrt(BOWL.ky)} />
        ))}
        <path className="eq-zero" d={`M${px(0) - 5},${py(0)}h10M${px(0)},${py(0) - 5}v10`} />
        <text className="chart-tick" x={px(0) + 8} y={py(0) + 4}>0</text>
        <polyline className="eq-path" stroke="#3b82f6" points={line(ADAM)} />
        <polyline className="eq-path" stroke="#d97706" strokeDasharray={same ? '6 6' : undefined} points={line(adamw)} />
        <circle cx={px(ADAM.at(-1)[0])} cy={py(ADAM.at(-1)[1])} r="5" fill="#3b82f6" />
        <circle cx={px(adamw.at(-1)[0])} cy={py(adamw.at(-1)[1])} r="5" fill="#d97706" />
      </svg>
      <div className="demo-controls">
        <span className="chart-key"><span className="chart-swatch" style={{ background: '#3b82f6' }} /> Adam</span>
        <span className="chart-key"><span className="chart-swatch" style={{ background: '#d97706' }} /> AdamW</span>
        <label className="demo-slider">
          <span>Weight decay λ = {lambda.toFixed(2)}</span>
          <input type="range" min="0" max="10" value={decay} onChange={(e) => setDecay(Number(e.target.value))} aria-label="Weight decay" aria-valuetext={lambda.toFixed(2)} />
        </label>
      </div>
      <p className="demo-says" aria-live="polite">
        {same
          ? 'With λ = 0 and η = 1 the two paths are the same, point for point. That is the check SummarIQ runs on its own findings.'
          : `With λ = ${lambda.toFixed(2)}, AdamW drifts up to ${largestGap(ADAM, adamw).toFixed(2)} away from Adam and settles closer to zero.`}
      </p>
      <p className="demo-source">
        The equations are the papers&apos; own update rules. The bowl is a drawn example, calculated in your browser with both rules.
      </p>
    </div>
  )
}
