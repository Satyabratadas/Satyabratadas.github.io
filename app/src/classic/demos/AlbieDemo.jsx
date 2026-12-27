import { useEffect, useState } from 'react'
import { Pause, Play } from 'lucide-react'
import LineChart from '../LineChart'
import { ALERTS, EPOCHS, best, epochText } from '../../world/holo/albie.data'

const XS = EPOCHS.map((e) => e.epoch)
const SERIES = [
  { name: 'Training images', color: '#3b82f6', values: EPOCHS.map((e) => e.train) },
  { name: 'New images', color: '#d97706', values: EPOCHS.map((e) => e.val) },
]
const MARKS = [{ index: best.epoch - 1, label: 'Best' }, { index: ALERTS[0] - 1, label: 'Alert' }, { index: ALERTS[1] - 1, label: 'Alert' }]

export default function AlbieDemo() {
  const [i, setI] = useState(best.epoch - 1)
  const [playing, setPlaying] = useState(false)

  useEffect(() => {
    if (!playing) return
    const timer = setInterval(() => {
      setI((n) => {
        if (n + 1 >= XS.length - 1) setPlaying(false)
        return Math.min(XS.length - 1, n + 1)
      })
    }, 420)
    return () => clearInterval(timer)
  }, [playing])

  const toggle = () => {
    if (!playing && i === XS.length - 1) setI(0)
    setPlaying((p) => !p)
  }

  return (
    <div className="demo">
      <h4>The run that needed help</h4>
      <p className="demo-lead">
        A CIFAR-10 model learning to recognise pictures, before Albie improved it. Step through the epochs and watch it start to memorise.
      </p>
      <LineChart
        xs={XS}
        series={SERIES}
        yDomain={[0.3, 1]}
        yTicks={[0.4, 0.6, 0.8, 1]}
        formatX={String}
        formatY={(v) => `${(v * 100).toFixed(v * 100 % 1 ? 1 : 0)}%`}
        xLabel="Epoch"
        selected={i}
        onSelect={(n) => {
          setPlaying(false)
          setI(n)
        }}
        marks={MARKS}
        label="Accuracy per epoch. Training images rise from 34% to 99.8%. New images peak at 60.6% in epoch 7 and stay near 55% afterwards."
      />
      <div className="demo-controls">
        <button type="button" className="demo-button" onClick={toggle}>
          {playing ? <Pause size={15} aria-hidden="true" /> : <Play size={15} aria-hidden="true" />}
          {playing ? 'Pause' : 'Play the run'}
        </button>
        <label className="demo-slider">
          <span>Epoch</span>
          <input
            type="range" min="0" max={XS.length - 1} value={i} aria-valuetext={`Epoch ${XS[i]}`}
            onChange={(e) => {
              setPlaying(false)
              setI(Number(e.target.value))
            }}
          />
        </label>
      </div>
      <p className="demo-says" aria-live={playing ? 'off' : 'polite'}>{epochText(EPOCHS[i])}</p>
      <p className="demo-source">Recorded run 9fc1dd22 from the project&apos;s repository. Nothing is being trained on this page.</p>
    </div>
  )
}
