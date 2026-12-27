import { useState } from 'react'
import { Medal, Workflow } from 'lucide-react'
import SectionHeader from '../components/SectionHeader'
import CardLink from './CardLink'

const SHOWN_TAGS = 6

function Tags({ tags }) {
  const [all, setAll] = useState(false)
  const rest = tags.length - SHOWN_TAGS
  return (
    <ul className="project-tags">
      {(all ? tags : tags.slice(0, SHOWN_TAGS)).map((t) => <li key={t}>{t}</li>)}
      {rest > 0 && !all && (
        <li className="tag-more">
          <button type="button" onClick={() => setAll(true)} aria-label={`Show ${rest} more technologies`}>+{rest}</button>
        </li>
      )}
    </ul>
  )
}

const FEATURED = [
  {
    id: 'albie',
    title: 'Albie',
    media: (
      <div className="albie-media">
        <img src="/Project_images/albie.webp" alt="Albie, a green 3D alligator mascot, on a glowing pedestal" width="1280" height="715" loading="lazy" />
        <p className="albie-result"><strong>60.6% → 82%</strong><span>CIFAR-10 accuracy, by voice alone</span></p>
      </div>
    ),
    links: [
      ['https://devpost.com/software/albie', 'View Albie project page on Devpost', 'View on Devpost'],
      ['https://github.com/builtbyd3v/Albie', 'View Albie source on GitHub', 'View on GitHub'],
    ],
    award: '1st Place Overall & Best Open Source (MLH) · Gator Hack V',
    won: true,
    meta: 'Mixed Reality · Voice AI Agents · AutoML',
    body: [
      'A Meta Quest workspace that anchors to your desk, streams live VS Code, and lets an AI agent train models, edit CAD, and draft messages by voice. Grok Voice delegates to Claude agents through a FastAPI/WebSocket hub with 60 shared tools, and you approve every code change.',
    ],
    role: <><strong>My role (team of 5):</strong> I co-built the ML module: onboarding GitHub repos for training, live training curves on the headset, and Neural Net Lab, a 3D network you can touch and Albie can fix.</>,
    tags: ['Unity 6', 'Meta XR SDK', 'Claude Agent SDK', 'Grok Voice', 'FastAPI', 'WebRTC'],
  },
  {
    id: 'pharmaguard',
    title: 'PharmaGuard',
    media: (
      <div className="albie-media albie-media--pharmaguard">
        <img src="/Project_images/pharmaguard.webp" alt="PharmaGuard: hospitals on a 3D map of Arizona linked by drug transfer routes" width="1280" height="853" loading="lazy" />
      </div>
    ),
    links: [
      ['https://devpost.com/software/pharmaguard-a9hxbf', 'View PharmaGuard project page on Devpost', 'View on Devpost'],
      ['https://github.com/AIForge10/PharmaGuard', 'View PharmaGuard source on GitHub', 'View on GitHub'],
    ],
    award: 'Atlassian Codegeist 2026',
    meta: 'AI Drug-Shortage Operations on Atlassian',
    body: [
      <>A Forge app that turns live openFDA shortage data into hospital-to-hospital transfer plans, shown on a 3D map of <strong>70</strong> demo hospitals inside Jira. A Rovo agent runs a four-agent pipeline where a deterministic LP solver does the arithmetic, not the LLM, and policy checks cite Confluence and fail closed.</>,
      <>Nothing is written until a pharmacist approves. Then it creates the incident, transfer tasks and brief across Jira and Confluence. Backed by <strong>800+</strong> automated tests.</>,
    ],
    role: <><strong>My role (team of 4):</strong> I built the Rovo agent and its 8 actions, the 4 read-only MCP tools, and the Teamwork Graph panel, and set up the app.</>,
    tags: ['Atlassian Forge', 'Rovo Agent', 'MCP', 'React Three Fiber', 'Node.js', 'Linear Programming'],
  },
  {
    id: 'patchwarden',
    title: 'PatchWarden',
    media: (
      <div className="albie-media albie-media--patchwarden">
        <img src="/Project_images/patchwarden.webp" alt="PatchWarden: fixes crashes and proves it. A red stack trace turns into a green shield with a check mark" width="1280" height="830" loading="lazy" />
      </div>
    ),
    links: [['https://github.com/AIForge10/patchwarden', 'View PatchWarden source on GitHub', 'View on GitHub']],
    award: 'Open source',
    meta: 'Incident-Response Agent · Verified Fixes',
    body: [
      <>An agent that turns a production alert into one pull request, and only if it can prove the fix. It reproduces the failure in a fresh sandbox, writes a patch, and accepts it only when the failing test turns green, the original suite stays green and no protected test changed. <strong>32</strong> live runs on a demo app, <strong>0</strong> false positives. A person still reviews every pull request, and PatchWarden never merges.</>,
    ],
    role: <><strong>My role:</strong> I led the agent and integration side: the Nemotron client, the repair loop and model ladder, the independent verifier, the orchestrator and the review-only pull request step. I also set up the hosting and ran the evaluation.</>,
    tags: ['Python', 'FastAPI', 'NVIDIA Nemotron', 'E2B Sandboxes', 'Tavily', 'GitHub API'],
  },
]

const PROJECTS = [
  {
    id: 'summariq',
    title: 'SummarIQ',
    details: true,
    image: '/Project_images/SummarIQ.webp',
    fallback: ['Σ', 'Research Papers · Equations'],
    link: ['https://github.com/Satyabratadas/SummarIQ', 'View SummarIQ on GitHub', 'View project on GitHub'],
    meta: 'Research Paper Summaries and Equation Comparison · Prototype',
    body: 'A web app that helps researchers understand scientific papers, especially the math. Give it an arXiv link or a file and it writes a summary where each sentence links back to its source. For optimizer papers like Adam and AdamW, it also shows which parts of the equations changed, and says “not sure” instead of guessing.',
    tags: ['Python', 'FastAPI', 'React', 'TypeScript', 'LaTeX Parsing', 'LLM APIs', 'PostgreSQL', 'Docker', 'GitHub Actions', 'Prometheus/Grafana'],
  },
  {
    id: 'shipsight',
    title: 'ShipSight AI',
    details: true,
    image: '/Project_images/Ship_detection.webp',
    logo: true,
    fallback: ['🛰️', 'ML · Satellite CV'],
    link: ['https://github.com/Satyabratadas/Ship_Detection_Using_Satellite_Images', 'View ship detection project on GitHub', 'View project on GitHub'],
    meta: 'Ship Detection using Satellite Images',
    body: 'Ship detection pipeline on satellite imagery using Logistic Regression, Random Forest, and Linear SVM, comparing performance with and without dimensionality reduction (PCA, Isomap, LLE). Random Forest + PCA was the most accurate, 96.88% on test patches. Random Forest + Isomap scans the full scenes.',
    tags: ['Satellite Images', 'Ship Detection', 'Random Forest', 'Logistic Regression', 'Linear SVM', 'PCA', 'Isomap', 'LLE'],
  },
  {
    id: 'bistro',
    title: 'Intelligent Bistro',
    details: true,
    image: '/Project_images/intelligent-bistro.webp',
    fallback: ['🍽️', 'React Native · Gemini AI'],
    link: ['https://github.com/Satyabratadas/intelligent-bistro', 'View Intelligent Bistro on GitHub', 'View project on GitHub'],
    meta: 'AI-Powered Restaurant Ordering · React Native (Expo) · Node.js',
    body: 'Full-stack mobile restaurant app where users browse categorized menus, manage a shopping cart, and place orders through natural-language AI chat. Expo React Native frontend with Zustand state management; Node.js/Express backend uses Google Gemini to parse requests like "Add two spicy chicken sandwiches and one lemonade" into structured JSON cart actions (add, remove, clear) with rule-based fallback for reliability.',
    tags: ['React Native', 'Expo', 'TypeScript', 'Zustand', 'Node.js', 'Express', 'Google Gemini API', 'Conversational Commerce', 'REST APIs'],
  },
  {
    id: 'arc-facilities',
    title: 'ARC Facilities',
    arc: true,
    image: '/Project_images/arc_facilities.webp',
    logo: true,
    fallback: ['🏢', 'iOS · Realtime'],
    link: ['https://apps.apple.com/in/app/arc-facilities-premier/id6739283887', 'View ARC Facilities on the App Store', 'View project on App Store'],
    meta: 'ARC Document Solutions · iOS · WebSockets · QR · APIs',
    body: 'Enterprise iOS app enabling real-time collaboration through WebSocket-based changesets, QR code workflows, and API integrations to streamline facility document access.',
    tags: ['Swift', 'UIKit / SwiftUI', 'WebSockets', 'REST APIs', 'QR Code', 'Core Data', 'Multithreading', 'Secure App Development'],
  },
  {
    id: 'arc-print',
    title: 'ARC Print',
    arc: true,
    image: '/Project_images/arc_print.webp',
    logo: true,
    fallback: ['🛒', 'Payments · iOS'],
    link: ['https://apps.apple.com/in/app/arc-print/id1452827125', 'View ARC Print on the App Store', 'View project on App Store'],
    meta: 'ARC Document Solutions · iOS · Payments · reCAPTCHA · SwiftUI',
    body: 'Production iOS e-commerce experience with payment gateway integrations and bot protection, plus MPS UI improvements and SwiftUI filters to boost checkout reliability and conversions.',
    tags: ['Swift', 'SwiftUI', 'Payment Gateways', 'Razorpay', 'Paytm', 'Cashfree', 'Braintree', 'reCAPTCHA'],
  },
  {
    id: 'wiprotect',
    title: 'WiProtect',
    image: '/Project_images/Wi_protect.webp',
    fallback: ['📶', 'iOS · Security'],
    link: ['https://github.com/Satyabratadas/WiProtect', 'View WiProtect project on GitHub', 'View project on GitHub'],
    meta: 'Swift · iOS Security',
    body: 'Real‑time iOS application that evaluates Wi‑Fi security for WPA/WPA2/WPA3 networks, flags insecure configurations, and surfaces clear remediation guidance.',
    tags: ['Swift', 'UiKit', 'Mobile Security', 'Network Protocols', 'Wi-Fi Security'],
  },
  // Not shown, kept for later:
  // Clippy 2.0, "Python · Voice Assistant". Modular desktop voice assistant with real-time speech recognition,
  // text-to-speech, and an extendable command framework for automating everyday tasks.
  // Image: /Project_images/Clippy_2.0.webp. Tags: Python, SpeechRecognition, pyttsx3. Link: github.com/Satyabratadas
]

function OpenButton({ id, title, onOpen, onNear }) {
  return (
    <button type="button" className="open-system" onClick={() => onOpen(id)} onPointerEnter={onNear} onFocus={onNear}>
      <Workflow size={15} aria-hidden="true" /> Explore the system
      <span className="sr-only">: {title}</span>
    </button>
  )
}

function ProjectImage({ src, alt, logo, fallback, arc }) {
  const [failed, setFailed] = useState(false)
  return (
    <div className="project-card-image">
      <div className={`project-card-frame ${logo ? 'project-card-frame--logo' : ''}`}>
        {!failed && (
          <img src={src} alt={alt} className={`project-card-img ${logo ? 'project-card-img--logo' : ''}`} loading="lazy" onError={() => setFailed(true)} />
        )}
        {arc && <span className="affiliation-pill">Affiliated to ARC Document Solutions</span>}
        <div className={`project-card-placeholder ${failed ? 'visible' : ''}`}>
          <span className="project-placeholder-icon">{fallback[0]}</span>
          <span>{fallback[1]}</span>
        </div>
      </div>
    </div>
  )
}

export default function Projects({ onOpen, onNear }) {
  const open = { onOpen, onNear }
  return (
    <section id="projects" className="projects">
      <SectionHeader number="06" eyebrow="Featured Work" title="Projects I've" accentWord="built" sectionId="projects" />
      <div className="projects-grid">
        {FEATURED.map((p) => (
          <article key={p.id} id={`project-${p.id}`} className="project-card project-card--featured">
            {p.media}
            <div className="project-card-body">
              <div className="project-card-title-row">
                <h3>{p.title}</h3>
                <div className="project-card-actions">
                  {p.links.map(([href, label, tip]) => <CardLink key={href} href={href} label={label} tip={tip} />)}
                </div>
              </div>
              <span className={p.won ? 'pill award-pill' : 'pill'}>
                {p.won && <Medal size={14} aria-hidden="true" />}
                {p.award}
              </span>
              <p className="project-meta">{p.meta}</p>
              {p.body.map((text, i) => <p key={i}>{text}</p>)}
              <p className="project-role">{p.role}</p>
              <Tags tags={p.tags} />
              <OpenButton id={p.id} title={p.title} {...open} />
            </div>
          </article>
        ))}

        {PROJECTS.map((p) => (
          <article key={p.id} id={`project-${p.id}`} className={`project-card ${p.arc ? 'arc-affiliated' : ''}`}>
            <ProjectImage src={p.image} alt={p.title} logo={p.logo} fallback={p.fallback} arc={p.arc} />
            <div className="project-card-body">
              <div className="project-card-title-row">
                <h3>{p.title}</h3>
                <CardLink href={p.link[0]} label={p.link[1]} tip={p.link[2]} />
              </div>
              <p className="project-meta">{p.meta}</p>
              <p>{p.body}</p>
              <Tags tags={p.tags} />
              {p.details && <OpenButton id={p.id} title={p.title} {...open} />}
            </div>
          </article>
        ))}
      </div>
    </section>
  )
}
