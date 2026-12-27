import { PROFILE, EXPERIENCE, PROJECTS, HACKATHONS, SKILLS, EDUCATION } from './data.js'
import { statsPanel } from './live.js'
import { HOLOGRAMS } from './holo/catalog.js'
import { icon } from './icons.js'

const ext = (label, href) =>
  `<a class="w-pill" href="${href}" target="_blank" rel="noreferrer">${label} ↗</a>`

/** Opens a project's hologram. Only Game Mode has the viewer, so the quest asks for no button. */
const holoButton = (id, show) =>
  show && HOLOGRAMS[id] ? `<button type="button" class="w-holo" data-holo="${id}" aria-label="Open the ${HOLOGRAMS[id].title} hologram">${icon('hologram', 16)}Open hologram</button>` : ''

const about = () => `
  <div class="w-about-head">
    <img src="${PROFILE.photo}" alt="${PROFILE.name}" />
    <div>
      <h3>Hi, I'm ${PROFILE.name}.</h3>
      <p class="w-muted">${PROFILE.role} · M.S. AI Systems @ University of Florida</p>
    </div>
  </div>
  <p>I'm completing my M.S. in AI Systems at the University of Florida. In the TEA Lab, I research uncertainty in 3D reconstruction so autonomous systems can trust their camera poses. At Evy, I owned the first production release of a real-time AI interview monitoring platform, built on gaze, iris, and blink tracking.</p>
  <p>Before AI, I spent 2+ years at ARC Document Solutions building real-time sync, payments, and iOS features. I'm based in Gainesville, FL, and open to relocating.</p>
  <div class="w-stats">
    <div><b>40 FPS</b><span>Real-time gaze tracking at Evy</span></div>
    <div><b>20K+</b><span>Monthly active users supported</span></div>
    <div><b>10M+</b><span>Daily records processed (ETL)</span></div>
    <div><b>3×</b><span>Hackathon wins</span></div>
  </div>
  <h4>Research focus</h4>
  <p>AI safety, applied deep learning, and robust computer vision systems.</p>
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

const projects = (focus, { holograms } = {}) => `
  <p class="w-muted">Tip: you can also click the floating screens in the gallery.</p>
  ${PROJECTS.map(
    (p, i) => `
    <div class="w-card w-project ${focus === i ? 'is-focus' : ''}" data-focus="${i}">
      <img src="${p.image}" alt="${p.name}" loading="lazy" />
      <div class="w-card-top"><b>${p.name}</b><span>${p.tag}</span></div>
      ${p.award ? `<p class="w-role">🏆 ${p.award}</p>` : ''}
      <p>${p.desc}</p>
      ${p.role ? `<p><b>My role${p.team ? ` (team of ${p.team})` : ''}:</b> ${p.role}</p>` : ''}
      <div class="w-tags">${p.stack.map((s) => `<span>${s}</span>`).join('')}</div>
      <div class="w-actions">${holoButton(p.holo, holograms)}${(p.links ?? [p.link]).map(([l, h]) => ext(l, h)).join('')}</div>
    </div>`,
  ).join('')}
`

const hackathons = (focus, { holograms } = {}) => `
  ${HACKATHONS.map(
    (h, i) => `
    <div class="w-card ${h.tier === 'gold' ? 'is-gold' : ''} ${focus === i ? 'is-focus' : ''}" data-focus="${i}">
      <div class="w-card-top"><b>${h.name}</b></div>
      <p class="w-role">${h.tier === 'gold' ? '🏆 ' : ''}${h.result}</p>
      <p class="w-muted">${h.where}</p>
      <ul class="w-list">${h.bullets.map((b) => `<li>${b}</li>`).join('')}</ul>
      <div class="w-actions">${holoButton(h.holo, holograms)}${h.links.map(([l, u]) => ext(l, u)).join('')}</div>
    </div>`,
  ).join('')}
`

const skills = () => `
  <p class="w-muted">Live LeetCode &amp; GitHub numbers are in <b>Live Stats</b> (top-left widget or the dock).</p>
  <p class="w-muted">Every crystal in the grove is a tool I've shipped with.</p>
  ${SKILLS.map(
    (c) => `
    <div class="w-card" style="--c:${c.color}">
      <div class="w-card-top"><b style="color:${c.color}">${c.title}</b><span>${c.items.length}</span></div>
      <div class="w-tags">${c.items.map((s) => `<span>${s}</span>`).join('')}</div>
    </div>`,
  ).join('')}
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

const RENDERERS = { about, experience, projects, hackathons, skills, contact, stats: statsPanel }

export function renderPanel(id, focus, options) {
  return RENDERERS[id]?.(focus, options) ?? ''
}
