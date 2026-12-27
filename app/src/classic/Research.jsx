import { Suspense, lazy, useEffect, useRef, useState } from 'react'
import CardLink from './CardLink'

const OrchardStudy = lazy(() => import('./OrchardStudy'))

export default function Research() {
  const ref = useRef(null)
  const [near, setNear] = useState(false)

  useEffect(() => {
    const observer = new IntersectionObserver(([e]) => e.isIntersecting && setNear(true), { rootMargin: '400px' })
    observer.observe(ref.current)
    return () => observer.disconnect()
  }, [])

  return (
    <article className="info-card research-card" ref={ref}>
      <div className="info-card-top">
        <h3>How little help does Segment Anything need to find an apple?</h3>
        <CardLink href="https://github.com/Satyabratadas/orchard-sam-prompt-study" label="View the orchard study on GitHub" tip="View on GitHub" />
      </div>
      <p className="muted">Course study, ABE 6165 Applied Machine Vision, University of Florida</p>
      <div className="research-grid">
        <ul className="bullets">
          <li>Tested how carefully a person has to point at an apple in real orchard photos before the model outlines it well, on <strong>5,293</strong> apples.</li>
          <li>One click plus one background click was the most reliable low-effort prompt. Boxes are as good when exact, but fall apart when placed carelessly.</li>
          <li>Reaching 85% overlap takes a median of <strong>2</strong> clicks.</li>
        </ul>
        <div className="research-chart">
          {near && <Suspense fallback={null}><OrchardStudy /></Suspense>}
        </div>
      </div>
    </article>
  )
}
