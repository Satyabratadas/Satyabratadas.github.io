import { useState } from 'react'
import { ExternalLink } from 'lucide-react'
import CountUp from './CountUp'

const PROFILE = 'https://leetcode.com/u/Satyabratadas10/'
const LEVELS = [
  { key: 'easy', label: 'Easy', solved: 'easySolved', total: 'totalEasy' },
  { key: 'medium', label: 'Medium', solved: 'mediumSolved', total: 'totalMedium' },
  { key: 'hard', label: 'Hard', solved: 'hardSolved', total: 'totalHard' },
]

const rankFull = (n) => `#${n.toLocaleString('en-US')}`
const rankShort = (n) => (n >= 1e6 ? `#${(n / 1e6).toFixed(1)}M` : n >= 1000 ? `#${Math.round(n / 1000)}K` : `#${n}`)

export function LeetCodeIcon({ size = 20 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      <path d="M13.483 0a1.374 1.374 0 0 0-.961.438L7.116 6.226l-3.854 4.126a5.266 5.266 0 0 0-1.209 2.104 5.35 5.35 0 0 0-.125.513 5.527 5.527 0 0 0 .062 2.362 5.83 5.83 0 0 0 .349 1.017 5.938 5.938 0 0 0 1.271 1.818l4.277 4.193.039.038c2.248 2.165 5.852 2.133 8.063-.074l2.396-2.392c.54-.54.54-1.414.003-1.955a1.378 1.378 0 0 0-1.951-.003l-2.396 2.392a3.021 3.021 0 0 1-4.205.038l-.02-.019-4.276-4.193c-.652-.64-.972-1.469-.948-2.263a2.68 2.68 0 0 1 .066-.523 2.545 2.545 0 0 1 .619-1.164L9.13 8.114c1.058-1.134 3.204-1.27 4.43-.278l3.501 2.831c.593.48 1.461.387 1.94-.207a1.384 1.384 0 0 0-.207-1.943l-3.5-2.831c-.8-.647-1.766-1.045-2.774-1.202l2.015-2.158A1.384 1.384 0 0 0 13.483 0zm-2.866 12.815a1.38 1.38 0 0 0-1.38 1.382 1.38 1.38 0 0 0 1.38 1.382H20.79a1.38 1.38 0 0 0 1.38-1.382 1.38 1.38 0 0 0-1.38-1.382z" />
    </svg>
  )
}

export default function LeetCode({ stats, live }) {
  const [cardFailed, setCardFailed] = useState(false)

  return (
    <div className="leetcode-showcase-container">
      <article className="leetcode-showcase-card">
        <div className="leetcode-card-header">
          <div className="leetcode-header-left">
            <span className="leetcode-icon-badge" aria-hidden="true"><LeetCodeIcon size={22} /></span>
            <div>
              <div className="leetcode-title-row">
                <h3>Problem Solving &amp; Algorithmic Puzzles</h3>
                <span className="pill leetcode-sync-pill">
                  <span className={live ? 'sync-dot' : 'sync-dot is-saved'} />
                  {live ? 'LeetCode Live' : 'Last saved figures'}
                </span>
              </div>
              <p className="muted">Data structures &middot; Algorithmic patterns &middot; 52-week consistency</p>
            </div>
          </div>
          <a href={PROFILE} target="_blank" rel="noreferrer" className="leetcode-view-btn">
            <span>View LeetCode Profile</span>
            <ExternalLink size={14} aria-hidden="true" />
          </a>
        </div>

        <div className="leetcode-card-body">
          <div className="leetcode-metrics-grid">
            <div className="leetcode-metric-box">
              <CountUp className="metric-num total" text={String(stats.totalSolved)} />
              <span className="metric-label">Problems Solved</span>
            </div>
            <div className="leetcode-metric-box">
              <span className="metric-num rank" title={rankFull(stats.ranking)}>{rankShort(stats.ranking)}</span>
              <span className="metric-label">Global Rank</span>
            </div>
            <div className="leet-levels">
              {LEVELS.map((l) => {
                const solved = stats[l.solved]
                const total = stats[l.total]
                return (
                  <div key={l.key} className={`leet-level is-${l.key}`} title={`${solved} of all ${total} ${l.label.toLowerCase()} problems on LeetCode`}>
                    <span className="leet-level-name">{l.label}</span>
                    <span
                      className="leet-level-track"
                      role="progressbar"
                      aria-label={`${l.label} problems solved`}
                      aria-valuemin="0"
                      aria-valuemax={stats.totalSolved}
                      aria-valuenow={solved}
                      aria-valuetext={`${solved} of ${stats.totalSolved} solved problems`}
                    >
                      <span style={{ '--share': solved / stats.totalSolved }} />
                    </span>
                    <CountUp className="leet-level-num" text={String(solved)} />
                  </div>
                )
              })}
            </div>
          </div>

          <div className="leetcode-heatmap-preview">
            {cardFailed ? (
              <p className="leet-nochart">The activity chart could not be loaded. The totals on this card are still right, and the full history is on my LeetCode profile.</p>
            ) : (
              <a href={PROFILE} target="_blank" rel="noreferrer" className="leetcode-svg-link">
                <img
                  src="https://leetcard.jacoblin.cool/Satyabratadas10?theme=dark&font=source_code_pro&ext=heatmap"
                  alt="Satyabrata Das LeetCode Stats and 52-Week Activity Heatmap"
                  className="leetcode-stats-svg"
                  width="500"
                  height="320"
                  loading="lazy"
                  onError={() => setCardFailed(true)}
                />
              </a>
            )}
          </div>
        </div>
      </article>
    </div>
  )
}
