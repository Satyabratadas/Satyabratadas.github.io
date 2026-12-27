import { useState } from 'react'
import { DRUG, HORIZON, HOSPITALS, PLAN, SAFETY_DAYS, dayText, daysLeft, status } from '../../world/holo/pharmaguard.data'

const WORD = { red: 'Below safety stock', amber: 'Getting low', green: 'Stocked' }
const X = (h) => 300 + h.x * 25
const Y = (h) => 175 + h.z * 12.5
const byId = Object.fromEntries(HOSPITALS.map((h) => [h.id, h]))

/** Bends each route a little so two routes between neighbours never overlap. */
function route({ from, to }) {
  const [a, b] = [byId[from], byId[to]]
  const [mx, my] = [(X(a) + X(b)) / 2, (Y(a) + Y(b)) / 2]
  return `M${X(a)},${Y(a)} Q${mx + (Y(b) - Y(a)) * 0.16},${my - (X(b) - X(a)) * 0.16} ${X(b)},${Y(b)}`
}

export default function PharmaGuardDemo() {
  const [day, setDay] = useState(2)
  const [plan, setPlan] = useState(false)

  return (
    <div className="demo">
      <h4>One week of a saline shortage</h4>
      <p className="demo-lead">Five hospitals and no new deliveries. Move through the week, then switch the transfer plan on.</p>
      <div className="demo-controls">
        <div className="demo-switch" role="group" aria-label="Scenario">
          <button type="button" aria-pressed={!plan} onClick={() => setPlan(false)}>No transfers</button>
          <button type="button" aria-pressed={plan} onClick={() => setPlan(true)}>With the plan</button>
        </div>
        <label className="demo-slider">
          <span>Day {day}</span>
          <input type="range" min="0" max={HORIZON} value={day} onChange={(e) => setDay(Number(e.target.value))} aria-label="Day" />
        </label>
      </div>
      <div className="pg-grid">
        <svg className="pg-map" viewBox="110 20 460 280" aria-hidden="true">
          {PLAN.map((leg) => (
            <g key={leg.from + leg.to} className={plan ? 'pg-route is-on' : 'pg-route'}>
              <path d={route(leg)} />
              {plan && <path className="pg-flow" d={route(leg)} pathLength="100" />}
            </g>
          ))}
          {HOSPITALS.map((h) => {
            const left = daysLeft(h, day, plan)
            return (
              <g key={h.id} className={`pg-node is-${status(left)}`} transform={`translate(${X(h)} ${Y(h)})`}>
                <circle r="17" />
                <text y="4.5" textAnchor="middle">{left.toFixed(left >= 10 ? 0 : 1)}</text>
                <text className="pg-place" y="33" textAnchor="middle">{h.name.split(' ')[0]}</text>
              </g>
            )
          })}
        </svg>
        <ul className="pg-list">
          {HOSPITALS.map((h) => {
            const left = daysLeft(h, day, plan)
            const state = status(left)
            return (
              <li key={h.id} className={`is-${state}`}>
                <span className="pg-name">{h.name}</span>
                <span className="pg-bar" aria-hidden="true">
                  <span style={{ transform: `scaleX(${Math.min(1, left / 14)})` }} />
                  <i style={{ left: `${(SAFETY_DAYS / 14) * 100}%` }} />
                </span>
                <span className="pg-days">{left === 0 ? 'Empty' : `${left.toFixed(1)} days`}<span className="sr-only">, {WORD[state]}</span></span>
              </li>
            )
          })}
          <li className="pg-key">The line marks the {SAFETY_DAYS}-day safety stock.</li>
        </ul>
      </div>
      <p className="demo-says" aria-live="polite">{dayText(day, plan)}</p>
      <p className="demo-source">
        {DRUG}. The hospitals are fictional and come from the project&apos;s demo data, as does the plan its solver proposed: {PLAN.length} transfers, whole cases only.
      </p>
    </div>
  )
}
