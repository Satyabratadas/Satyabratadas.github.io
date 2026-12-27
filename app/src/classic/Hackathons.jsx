import { Medal, Workflow } from 'lucide-react'
import SectionHeader from '../components/SectionHeader'
import CardLink from './CardLink'

const HACKATHONS = [
  {
    id: 'albie',
    title: 'Gator Hack V — Albie',
    won: true,
    pill: '1st Place Overall & Best Open Source (MLH) · Winner',
    place: 'University of Florida & MLH · Gainesville, FL',
    devpost: ['https://devpost.com/software/albie', 'View Albie on Devpost'],
    github: ['https://github.com/builtbyd3v/Albie', 'View Albie on GitHub'],
    points: [
      'Co-built the ML module on a team of five: it onboards public GitHub repos for training, with confidence-scored classification and verified adapter generation, and took a CIFAR-10 model from 60.6% to 82% accuracy by voice alone.',
      'Co-built live training curves in the headset and Neural Net Lab, a 3D network you can touch, where Albie explains why training is stuck and offers a fix.',
      'As a team, we shipped a Meta Quest mixed-reality workspace (Unity 6, Meta XR SDK) with live VS Code over WebRTC and a Grok Voice agent that delegates to the Claude Agent SDK through a FastAPI/WebSocket hub.',
    ],
  },
  {
    id: 'backfill',
    title: 'Gator Quant Hacks 2026 — Backfill',
    won: true,
    pill: 'Solana Track · Winner',
    place: 'Gator Quant Club @ University of Florida · Gainesville, FL',
    devpost: ['https://devpost.com/software/backfill-1kpq2o', 'View Backfill on Devpost'],
    github: ['https://github.com/AIForge10/BackFill', 'View Backfill on GitHub'],
    points: [
      'Engineered Backfill, a quant backtesting pipeline analyzing whether pharmaceutical suppliers outperform during FDA drug shortages, reconstructing historical point-in-time notices from Internet Archive snapshots back to 2014 to eliminate lookahead and survivorship bias.',
      'Architected an on-chain auditability layer on Solana: froze strategy rules, transaction cost models, and dataset fingerprints into SHA-256 hashes written as on-chain memos, enabling single-command cryptographic verification of backtest integrity against tampering.',
    ],
  },
  {
    id: 'cypresswatch',
    title: 'SwampHacks XII — CypressWatch',
    pill: '36h · Sperry Tech PlanIT Control Challenge',
    place: 'University of Florida · Gainesville, FL',
    devpost: ['https://devpost.com/software/cypresswatch', 'View CypressWatch on Devpost'],
    github: ['https://github.com/AIForge10/CypressWatch', 'View CypressWatch on GitHub'],
    points: [
      <>Hazard-safety platform for utility field crews across <strong>60</strong> Florida power plants: lightning stop-work alerts (10 mi / 30 min rule), on-site hardware buzzers, and an AI hazard score (0–10) with plain-English reasons.</>,
      <>Built the LightGBM hazard-risk model, reaching <strong>0.889</strong> ROC-AUC vs. a 0.664 baseline.</>,
      'Built Gemini-powered bilingual (EN/ES) daily crew briefings and AI triage of crew photo reports.',
      'Built the TimescaleDB (Tiger Data) backend with Solana-anchored audit logs.',
    ],
  },
  {
    id: 'bend',
    title: 'ShellHacks 2026 — Bend With Us',
    pill: '36h ML/HealthTech · Participant',
    place: 'Florida International University · Miami, FL',
    devpost: ['https://devpost.com/software/bend-with-us', 'View Bend With Us on Devpost'],
    github: ['https://github.com/AIForge10/RehabBuddy', 'View RehabBuddy on GitHub'],
    points: [
      'Built an AI physical therapy platform tracking real-time joint angles and rep counts using on-device MediaPipe Pose, with bilingual audio coaching via ElevenLabs.',
      'Architected the FastAPI backend with WebSockets/SSE for live therapist telemetry, TimescaleDB hypertables (11:1 compression), and Gemini-driven plan suggestions.',
    ],
  },
  {
    id: 'juggleiq',
    title: 'Hacklytics 2026 — JuggleIQ',
    pill: '48-hour ML/CV hackathon · Participant',
    place: 'Data Science @ Georgia Tech · Atlanta, GA',
    devpost: ['https://devpost.com/software/juggleiq', 'View JuggleIQ on Devpost'],
    github: ['https://github.com/SportsAnalytics10/JuggleIQ', 'View JuggleIQ on GitHub'],
    points: [
      'Built JuggleIQ, a computer vision tool that analyzes soccer juggling technique using YOLO, MediaPipe, and Kalman filtering for real-time ball tracking and feedback.',
      'Led backend ML/CV pipeline development and collaborated in a 4-person team to deliver a working prototype within 48 hours.',
    ],
  },
  {
    id: 'geoemerge',
    title: 'NASA GeoEMERGE Data Hackathon',
    won: true,
    noDetails: true,
    pill: 'Intermediate Track – Data Analysis Recognition · Winner',
    place: 'Marston Science Library @ University of Florida · Gainesville, FL',
    devpost: ['https://devpost.com/software/placeholder-gzdnxm', 'View NASA GeoEMERGE project on Devpost'],
    github: ['https://github.com/Satyabratadas/GeoEmerge_hackathon', 'View GeoEMERGE on GitHub'],
    points: [
      'Analyzed bias, missing data, and contributor behavior in mosquito habitat observations from the GLOBE Observer platform to understand impacts on downstream ML.',
      'Highlighted how spatial imbalance and incomplete environmental context affect public-health insights, and proposed improvements to data collection workflows.',
    ],
  },
]

export default function Hackathons({ onOpen, onNear }) {
  return (
    <section id="hackathons" className="section">
      <SectionHeader number="05" eyebrow="Competitions & Hackathons" title="Podium" accentWord="finishes" sectionId="hackathons" />
      <div className="cards-grid">
        {HACKATHONS.map((h) => (
          <article key={h.id} id={`hack-${h.id}`} className={`info-card hack-card${h.won ? ' is-won' : ''}`}>
            <div className="info-card-top">
              <div className="project-card-title-row">
                <h3>{h.title}</h3>
                <div className="project-card-actions">
                  <CardLink href={h.devpost[0]} label={h.devpost[1]} tip="View on Devpost" />
                  <CardLink href={h.github[0]} label={h.github[1]} tip="View on GitHub" />
                </div>
              </div>
              <span className={h.won ? 'pill award-pill' : 'pill'}>
                {h.won && <Medal size={14} aria-hidden="true" />}
                {h.pill}
              </span>
            </div>
            <p className="muted">{h.place}</p>
            <ul className="bullets">{h.points.map((p, i) => <li key={i}>{p}</li>)}</ul>
            {!h.noDetails && (
              <button type="button" className="open-system" onClick={() => onOpen(h.id)} onPointerEnter={onNear} onFocus={onNear}>
                <Workflow size={15} aria-hidden="true" /> How it works
                <span className="sr-only">: {h.title.split(' — ')[1]}</span>
              </button>
            )}
          </article>
        ))}
      </div>
    </section>
  )
}
