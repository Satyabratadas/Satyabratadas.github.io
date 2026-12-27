import { ArrowUpRight } from 'lucide-react'
import { GithubIcon } from '../components/BrandIcons'

/** Devpost's own mark is not in the icon set, so this is a plain D in the same line weight. */
const DevpostIcon = ({ size }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" aria-hidden="true">
    <path d="M7 2.5h10L22 12l-5 9.5H7L2 12z" />
    <path d="M9.5 8h2.2a4 4 0 0 1 0 8H9.5z" />
  </svg>
)

const ICON = { github: GithubIcon, devpost: DevpostIcon, store: ArrowUpRight }

/** Round icon link on a card, with a tooltip that also shows on keyboard focus. */
export default function CardLink({ href, label, tip }) {
  const kind = href.includes('github.com') ? 'github' : href.includes('devpost.com') ? 'devpost' : 'store'
  const Icon = ICON[kind]
  return (
    <div className="project-info-with-tooltip">
      <a href={href} target="_blank" rel="noreferrer" className="project-info-icon" aria-label={label}>
        <Icon size={15} />
      </a>
      <span className="project-tooltip" aria-hidden="true">{tip}</span>
    </div>
  )
}
