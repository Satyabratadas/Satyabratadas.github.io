import { useState } from 'react'
import LineChart from './LineChart'

// Mean IoU over 5,293 apples, results/tables (Table 2) of
// https://github.com/Satyabratadas/orchard-sam-prompt-study (Apache-2.0).
const ERROR = [0, 10, 25, 50]
const SERIES = [
  { name: 'Box', color: '#d97706', values: [0.733, 0.732, 0.712, 0.42] },
  { name: 'Click + 1 background click', color: '#3b82f6', values: [0.744, 0.744, 0.737, 0.686] },
]
const TEXT = [
  'A perfectly placed box and a click with one background click are nearly equal.',
  'A small slip changes almost nothing for either prompt.',
  'The box starts to lose ground while the clicks hold.',
  'Half an apple radius off, about where people really click in the timing pilot, the box loses 43% of its score and the clicks lose 8%.',
]

export default function OrchardStudy() {
  const [i, setI] = useState(3)
  return (
    <div className="study">
      <LineChart
        xs={ERROR}
        series={SERIES}
        yDomain={[0.3, 0.8]}
        yTicks={[0.3, 0.4, 0.5, 0.6, 0.7, 0.8]}
        formatX={(v) => `${v}%`}
        formatY={(v) => v.toFixed(v * 10 % 1 ? 3 : 1)}
        xLabel="Placement error, as a share of the apple's radius"
        selected={i}
        onSelect={setI}
        label="Mean overlap with the true apple mask (IoU) as the prompt is placed less exactly. Box: 0.733 falling to 0.420. Click plus one background click: 0.744 falling to 0.686."
      />
      <label className="demo-slider">
        <span>Placement error</span>
        <input type="range" min="0" max="3" value={i} onChange={(e) => setI(Number(e.target.value))} aria-valuetext={`${ERROR[i]} percent`} />
      </label>
      <p className="demo-says" aria-live="polite">{TEXT[i]}</p>
      <p className="demo-source">Segment Anything (ViT-B), mean IoU over 5,293 apples from the ACFR Orchard Fruit Dataset. Inference only, no fine-tuning.</p>
    </div>
  )
}
