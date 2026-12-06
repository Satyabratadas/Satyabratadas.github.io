import { PROFILE, EXPERIENCE, PROJECTS, HACKATHONS, SKILLS, EDUCATION } from './data.js'

const ext = (label, href) =>
  `<a class="w-pill" href="${href}" target="_blank" rel="noreferrer">${label} ↗</a>`

const about = () => `
  <div class="w-about-head">
    <img src="${PROFILE.photo}" alt="${PROFILE.name}" />
    <div>
      <h3>Hi, I'm ${PROFILE.name}.</h3>
      <p class="w-muted">${PROFILE.role} · M.S. AI Systems @ University of Florida</p>
    </div>
  </div>
  <p>I build computer-vision and ML systems that run in real time and hold up in production: gaze estimation and iris tracking at 40+ FPS, sub-1.4s model serving, and WebSocket sync for 20,000+ users.</p>
  <div class="w-stats">
    <div><b>20K+</b><span>Monthly active users supported</span></div>
    <div><b>10M+</b><span>Daily records processed (ETL)</span></div>
    <div><b>40 FPS</b><span>Real-time gaze inference</span></div>
    <div><b>3×</b><span>Hackathon wins</span></div>
  </div>
  <h4>What I focus on</h4>
  <ul class="w-list">
    <li><b>Computer Vision &amp; Gaze</b> — iris/pupil tracking, gaze estimation, blink anomaly detection on edge webcams.</li>
    <li><b>Production ML &amp; MLOps</b> — PyTorch pipelines, Dockerized FastAPI serving, Prometheus/Grafana telemetry.</li>
    <li><b>Scalable Real-Time Systems</b> — WebSocket sync, high-throughput ETL, resilient distributed architecture.</li>
  </ul>
  <h4>Education</h4>
  ${EDUCATION.map(
    (e) => `<div class="w-card"><div class="w-card-top"><b>${e.school}</b><span>${e.period}</span></div><p>${e.degree}</p><p class="w-muted">${e.detail}</p></div>`,
  ).join('')}
  <div class="w-actions">${ext('Read CV', PROFILE.resume)}${ext('GitHub', PROFILE.github)}${ext('LinkedIn', PROFILE.linkedin)}</div>
`

const experience = (focus) => `
  <p class="w-muted">Each monolith on the island is one chapter, oldest to newest. Taller = more recent.</p>
  <div class="w-timeline">
  ${[...EXPERIENCE]
    .map((x, i) => ({ ...x, i }))
    .reverse()
    .map(
      (x) => `
    <div class="w-card ${x.current ? 'is-current' : ''} ${focus === x.i ? 'is-focus' : ''}" data-focus="${x.i}">
      <div class="w-card-top"><b>${x.company}</b><span>${x.period}</span></div>
      <p class="w-role">${x.role}${x.current ? ' <em>current</em>' : ''}</p>
      <p class="w-muted">${x.meta}</p>
      <ul class="w-list">${x.bullets.map((b) => `<li>${b}</li>`).join('')}</ul>
      ${x.links ? `<div class="w-actions">${x.links.map(([l, h]) => ext(l, h)).join('')}</div>` : ''}
    </div>`,
    )
    .join('')}
  </div>
`

const projects = (focus) => `
  <p class="w-muted">Tip: you can also click the floating screens in the gallery.</p>
  ${PROJECTS.map(
    (p, i) => `
    <div class="w-card w-project ${focus === i ? 'is-focus' : ''}" data-focus="${i}">
      <img src="${p.image}" alt="${p.name}" loading="lazy" />
      <div class="w-card-top"><b>${p.name}</b><span>${p.tag}</span></div>
      <p>${p.desc}</p>
      <div class="w-tags">${p.stack.map((s) => `<span>${s}</span>`).join('')}</div>
      <div class="w-actions">${ext(p.link[0], p.link[1])}</div>
    </div>`,
  ).join('')}
`

const hackathons = (focus) => `
  ${HACKATHONS.map(
    (h, i) => `
    <div class="w-card ${h.tier === 'gold' ? 'is-gold' : ''} ${focus === i ? 'is-focus' : ''}" data-focus="${i}">
      <div class="w-card-top"><b>${h.name}</b></div>
      <p class="w-role">${h.tier === 'gold' ? '🏆 ' : ''}${h.result}</p>
      <p class="w-muted">${h.where}</p>
      <ul class="w-list">${h.bullets.map((b) => `<li>${b}</li>`).join('')}</ul>
      <div class="w-actions">${h.links.map(([l, u]) => ext(l, u)).join('')}</div>
    </div>`,
  ).join('')}
`

const skills = () => `
  <p class="w-muted">Every crystal in the grove is a tool I've shipped with.</p>
  ${SKILLS.map(
    (c) => `
    <div class="w-card" style="--c:${c.color}">
      <div class="w-card-top"><b style="color:${c.color}">${c.title}</b><span>${c.items.length}</span></div>
      <div class="w-tags">${c.items.map((s) => `<span>${s}</span>`).join('')}</div>
    </div>`,
  ).join('')}
  <div class="w-card">
    <div class="w-card-top"><b>Problem solving</b><span>LeetCode</span></div>
    <p>183+ problems solved, with a 52-week consistency streak.</p>
    <div class="w-actions">${ext('LeetCode profile', PROFILE.leetcode)}</div>
  </div>
`

const contact = () => `
  <p>Open to <b>Machine Learning, Computer Vision &amp; Systems</b> roles. The signal tower is listening.</p>
  <div class="w-contact">
    <a href="mailto:${PROFILE.email}"><span>Email</span><b>${PROFILE.email}</b></a>
    <a href="${PROFILE.linkedin}" target="_blank" rel="noreferrer"><span>LinkedIn</span><b>linkedin.com/in/satyabrata-lm10</b></a>
    <a href="${PROFILE.github}" target="_blank" rel="noreferrer"><span>GitHub</span><b>github.com/Satyabratadas</b></a>
    <a href="${PROFILE.leetcode}" target="_blank" rel="noreferrer"><span>LeetCode</span><b>Satyabratadas10</b></a>
    <div><span>Location</span><b>${PROFILE.location}</b></div>
  </div>
  <div class="w-actions">${ext('Download CV', PROFILE.resume)}</div>
`

const RENDERERS = { about, experience, projects, hackathons, skills, contact }

export function renderPanel(id, focus) {
  return RENDERERS[id]?.(focus) ?? ''
}
