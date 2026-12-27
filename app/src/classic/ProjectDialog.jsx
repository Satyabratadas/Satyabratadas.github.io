import { Suspense, lazy, useEffect, useRef, useState } from 'react'
import { ArrowUpRight, Play, X } from 'lucide-react'
import SystemDiagram from './SystemDiagram'
import { PROJECTS } from './projects.data'

const DEMOS = {
  albie: lazy(() => import('./demos/AlbieDemo')),
  pharmaguard: lazy(() => import('./demos/PharmaGuardDemo')),
  summariq: lazy(() => import('./demos/SummarIQDemo')),
  shipsight: lazy(() => import('./demos/ShipSightDemo')),
}

/** Nothing is requested from YouTube until the visitor presses play. */
function Video({ video, name }) {
  const [playing, setPlaying] = useState(false)
  return (
    <div className="pd-video">
      {playing ? (
        <iframe
          src={`https://www.youtube-nocookie.com/embed/${video.id}?autoplay=1&rel=0`}
          title={`${name} demo video`}
          allow="autoplay; encrypted-media; picture-in-picture; fullscreen"
          allowFullScreen
        />
      ) : (
        <button type="button" className="pd-play" onClick={() => setPlaying(true)}>
          {video.poster && <img src={video.poster} alt="" loading="lazy" />}
          <span><Play size={18} aria-hidden="true" /> Play the demo video</span>
        </button>
      )}
      {video.note && <p className="demo-source">{video.note}</p>}
    </div>
  )
}

export default function ProjectDialog({ id, onClose }) {
  const ref = useRef(null)
  const project = PROJECTS[id]
  const Demo = DEMOS[project.demo]

  useEffect(() => {
    const dialog = ref.current
    const opener = document.activeElement
    dialog.showModal()
    dialog.scrollTop = 0
    window.lenis?.stop()
    document.documentElement.classList.add('has-dialog')
    return () => {
      dialog.close()
      document.documentElement.classList.remove('has-dialog')
      window.lenis?.start()
      opener?.focus?.({ preventScroll: true })
    }
  }, [])

  return (
    <dialog
      ref={ref}
      className="pd"
      aria-labelledby="pd-title"
      data-lenis-prevent
      onCancel={(e) => {
        e.preventDefault()
        onClose()
      }}
      onClick={(e) => e.target === ref.current && onClose()}
    >
      <div className="pd-inner">
        <header className="pd-head">
          <div>
            <h2 id="pd-title">{project.name}</h2>
            <p className="pd-kind">{project.kind}</p>
          </div>
          <button type="button" className="pd-close" onClick={onClose} aria-label="Close project details" autoFocus>
            <X size={18} aria-hidden="true" />
          </button>
        </header>

        <p className="pd-award">{project.award}</p>

        <dl className="pd-story">
          <div><dt>The problem</dt><dd>{project.problem}</dd></div>
          <div><dt>The approach</dt><dd>{project.approach}</dd></div>
          <div className="pd-mine"><dt>My part</dt><dd>{project.mine}</dd></div>
        </dl>

        <section className="pd-block">
          <h3>How it works</h3>
          <SystemDiagram {...project.diagram} title={`How ${project.name} works`} />
        </section>

        {project.built && (
          <section className="pd-block">
            <h3>What I built</h3>
            <dl className="pd-built">
              {project.built.map(([part, what]) => (
                <div key={part}><dt>{part}</dt><dd>{what}</dd></div>
              ))}
            </dl>
          </section>
        )}

        {Demo && (
          <section className="pd-block">
            <h3>Try it</h3>
            <Suspense fallback={<p className="demo-loading">Loading the demonstration</p>}><Demo /></Suspense>
          </section>
        )}

        <section className="pd-block">
          <h3>Results</h3>
          <dl className="pd-results">
            {project.results.map(([figure, what]) => (
              <div key={figure}><dt>{figure}</dt><dd>{what}</dd></div>
            ))}
          </dl>
        </section>

        {project.limits && (
          <section className="pd-block">
            <h3>Limits</h3>
            <ul className="pd-limits">{project.limits.map((l) => <li key={l}>{l}</li>)}</ul>
          </section>
        )}

        {project.video && (
          <section className="pd-block">
            <h3>Watch it</h3>
            <Video video={project.video} name={project.name} />
          </section>
        )}

        <section className="pd-block">
          <h3>Built with</h3>
          <ul className="pd-stack">{project.stack.map((s) => <li key={s}>{s}</li>)}</ul>
        </section>

        <footer className="pd-foot">
          <div className="pd-links">
            {project.links.map(([label, href]) => (
              <a key={href} href={href} target="_blank" rel="noreferrer">{label} <ArrowUpRight size={15} aria-hidden="true" /></a>
            ))}
          </div>
          <p className="demo-source">{project.sourceNote ?? `Facts on this page come from the public repository ${project.source}.`}</p>
        </footer>
      </div>
    </dialog>
  )
}
