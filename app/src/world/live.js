// Live coding activity (LeetCode + GitHub) for game mode:
// a small always-on HUD widget and the full "Live Stats" panel it opens.
import { PROFILE } from './data.js'

const LEET_USER = 'Satyabratadas10'
const GH_USER = 'Satyabratadas'
// Shares its cache key with the classic site, so numbers fetched there show up here instantly.
const LEET_KEY = 'satyabrata_leetcode_stats'
const GH_KEY = 'satyabrata_github_live'
const REFRESH_MS = 5 * 60 * 1000

const LEET_FALLBACK = { totalSolved: 197, easySolved: 107, mediumSolved: 80, hardSolved: 10, ranking: 905634 }
const GH_FALLBACK = { repos: 32, followers: 14, since: 2020, total: 1997, streak: 0, weeks: [], weekly: [] }

const read = (key, fallback) => {
  try {
    const c = JSON.parse(localStorage.getItem(key))
    if (c && typeof c === 'object') return { ...fallback, ...c }
  } catch {
    // ignore
  }
  return { ...fallback }
}
const write = (key, value) => {
  try {
    localStorage.setItem(key, JSON.stringify(value))
  } catch {
    // ignore
  }
}

const state = {
  leet: read(LEET_KEY, LEET_FALLBACK),
  gh: read(GH_KEY, GH_FALLBACK),
}
const listeners = new Set()
const emit = () => listeners.forEach((fn) => fn(state))

async function getJSON(url) {
  const ctrl = new AbortController()
  const t = setTimeout(() => ctrl.abort(), 9000)
  try {
    const res = await fetch(url, { signal: ctrl.signal })
    if (!res.ok) throw new Error(`HTTP ${res.status}`)
    return await res.json()
  } finally {
    clearTimeout(t)
  }
}

// Current streak from daily counts (oldest → newest); today may still be 0 without breaking it.
function streakOf(days) {
  let i = days.length - 1
  if (i >= 0 && days[i].count === 0) i--
  let n = 0
  for (; i >= 0 && days[i].count > 0; i--) n++
  return n
}

async function refreshLeet() {
  try {
    const d = await getJSON(`https://alfa-leetcode-api.onrender.com/userProfile/${LEET_USER}`)
    if (typeof d?.totalSolved !== 'number') return
    const pick = Object.fromEntries(Object.entries(d).filter(([k]) => k in LEET_FALLBACK || k.startsWith('total')))
    state.leet = { ...state.leet, ...pick }
    write(LEET_KEY, { ...state.leet, loading: false })
    emit()
  } catch {
    // keep cached numbers
  }
}

async function refreshGitHub() {
  const [user, contrib] = await Promise.allSettled([
    getJSON(`https://api.github.com/users/${GH_USER}`),
    getJSON(`https://github-contributions-api.jogruber.de/v4/${GH_USER}?y=last`),
  ])
  const gh = { ...state.gh }
  if (user.status === 'fulfilled' && typeof user.value?.public_repos === 'number') {
    gh.repos = user.value.public_repos
    gh.followers = user.value.followers
    gh.since = new Date(user.value.created_at).getFullYear()
  }
  if (contrib.status === 'fulfilled' && Array.isArray(contrib.value?.contributions)) {
    const today = new Date().toISOString().slice(0, 10)
    const days = contrib.value.contributions.filter((x) => x.date <= today)
    gh.total = contrib.value.total?.lastYear ?? days.reduce((s, x) => s + x.count, 0)
    gh.streak = streakOf(days)
    // past year of levels, starting on a Sunday so each heatmap column is one week
    const last = days.at(-1)?.date ?? today
    const dow = new Date(`${last}T00:00:00Z`).getUTCDay()
    const year = days.slice(-(52 * 7 + dow + 1))
    gh.weeks = year.map((x) => x.level)
    // weekly totals (Sunday-start) for the HUD activity strip
    gh.weekly = []
    for (let i = 0; i < year.length; i += 7) {
      const wk = year.slice(i, i + 7)
      gh.weekly.push({ d: wk[0].date, c: wk.reduce((n, x) => n + x.count, 0) })
    }
  }
  state.gh = gh
  write(GH_KEY, gh)
  emit()
}

let started = false
/** Start fetching (once) and re-fetch every few minutes and whenever the tab becomes visible. */
export function startLive() {
  if (started) return
  started = true
  const refresh = () => {
    refreshLeet()
    refreshGitHub()
  }
  refresh()
  setInterval(refresh, REFRESH_MS)
  document.addEventListener('visibilitychange', () => document.visibilityState === 'visible' && refresh())
}

const fmt = (n) => Number(n).toLocaleString()
const fmtRank = (r) => (r >= 1e6 ? `#${(r / 1e6).toFixed(1)}M` : r >= 1e3 ? `#${Math.round(r / 1e3)}K` : `#${r}`)

const heat = (levels, cls) =>
  levels.length ? `<div class="${cls}">${levels.map((l) => `<i data-l="${l}"></i>`).join('')}</div>` : ''

/* ---------------------------------------------------------------- HUD widget */

const LOGO = {
  leetcode: '<path d="M13.483 0a1.374 1.374 0 0 0-.961.438L7.116 6.226l-3.854 4.126a5.266 5.266 0 0 0-1.209 2.104 5.35 5.35 0 0 0-.125.513 5.527 5.527 0 0 0 .062 2.362 5.83 5.83 0 0 0 .349 1.017 5.938 5.938 0 0 0 1.271 1.818l4.277 4.193.039.038c2.248 2.165 5.852 2.133 8.063-.074l2.396-2.392c.54-.54.54-1.414.003-1.955a1.378 1.378 0 0 0-1.951-.003l-2.396 2.392a3.021 3.021 0 0 1-4.205.038l-.02-.019-4.276-4.193c-.652-.64-.972-1.469-.948-2.263a2.68 2.68 0 0 1 .066-.523 2.545 2.545 0 0 1 .619-1.164L9.13 8.114c1.058-1.134 3.204-1.27 4.43-.278l3.501 2.831c.593.48 1.461.387 1.94-.207a1.384 1.384 0 0 0-.207-1.943l-3.5-2.831c-.8-.647-1.766-1.045-2.774-1.202l2.015-2.158A1.384 1.384 0 0 0 13.483 0zm-2.866 12.815a1.38 1.38 0 0 0-1.38 1.382 1.38 1.38 0 0 0 1.38 1.382H20.79a1.38 1.38 0 0 0 1.38-1.382 1.38 1.38 0 0 0-1.38-1.382z"/>',
  github:
    '<path d="M12 .3a12 12 0 0 0-3.8 23.38c.6.12.83-.26.83-.57L9 21.07c-3.34.72-4.04-1.61-4.04-1.61-.55-1.39-1.34-1.76-1.34-1.76-1.08-.74.09-.73.09-.73 1.2.09 1.84 1.24 1.84 1.24 1.07 1.83 2.81 1.3 3.5 1 .1-.78.42-1.31.76-1.61-2.67-.3-5.47-1.33-5.47-5.93 0-1.31.47-2.38 1.24-3.22-.14-.3-.54-1.52.1-3.18 0 0 1-.32 3.3 1.23a11.5 11.5 0 0 1 6 0c2.28-1.55 3.29-1.23 3.29-1.23.64 1.66.24 2.88.12 3.18a4.65 4.65 0 0 1 1.23 3.22c0 4.61-2.8 5.63-5.48 5.92.42.36.81 1.1.81 2.22l-.01 3.29c0 .31.2.69.82.57A12 12 0 0 0 12 .3"/>',
}
const logo = (name) => `<svg class="lw-logo lw-logo-${name}" viewBox="0 0 24 24" aria-hidden="true" fill="currentColor">${LOGO[name]}</svg>`

const DIFF = [
  ['easySolved', 'Easy', 'e'],
  ['mediumSolved', 'Med', 'm'],
  ['hardSolved', 'Hard', 'h'],
]

// thin segmented bar: one whole (solved) split by difficulty; a part at zero draws nothing
const splitBar = (leet) => `
  <span class="lw-split" role="img" aria-label="${DIFF.map(([k, l]) => `${l} ${leet[k]}`).join(', ')}">
    ${DIFF.filter(([k]) => leet[k] > 0)
      .map(([k, l, c]) => `<i class="${c}" style="flex-grow:${leet[k]}" title="${l}: ${leet[k]}"></i>`)
      .join('')}
  </span>
  <span class="lw-keys">${DIFF.map(([k, l, c]) => `<span><i class="${c}"></i>${l} <b>${leet[k]}</b></span>`).join('')}</span>`

const fmtWeek = (d) => new Date(`${d}T00:00:00Z`).toLocaleDateString(undefined, { month: 'short', day: 'numeric', timeZone: 'UTC' })

// weekly contribution columns, last 26 weeks, single hue; each bar has its own tooltip
const activityStrip = (weekly) => {
  const w = weekly.slice(-26)
  if (!w.length) return ''
  const max = Math.max(1, ...w.map((x) => x.c))
  return `<span class="lw-strip" role="img" aria-label="Weekly GitHub contributions, last ${w.length} weeks">
    ${w.map((x) => `<i title="Week of ${fmtWeek(x.d)}: ${x.c} contribution${x.c === 1 ? '' : 's'}" style="--h:${x.c ? Math.max(8, (x.c / max) * 100) : 0}%"></i>`).join('')}
  </span>
  <span class="lw-axis"><span>${fmtWeek(w[0].d)}</span><span>this week</span></span>`
}

const widgetHTML = ({ leet, gh }) => `
  <span class="lw-head"><i class="lw-dot"></i>Live activity<span class="lw-open">Details →</span></span>
  <span class="lw-block">
    <span class="lw-row">${logo('leetcode')}<span class="lw-name">LeetCode</span><span class="lw-big"><b>${fmt(leet.totalSolved)}</b> solved</span></span>
    ${splitBar(leet)}
  </span>
  <span class="lw-block">
    <span class="lw-row">${logo('github')}<span class="lw-name">GitHub</span><span class="lw-big"><b>${fmt(gh.total)}</b> past year</span></span>
    ${activityStrip(gh.weekly)}
    ${gh.streak ? `<span class="lw-streak">${gh.streak}-day streak</span>` : ''}
  </span>`

/** Render the always-visible HUD widget into `el` and keep it in sync. */
export function mountLiveWidget(el) {
  const draw = () => (el.innerHTML = widgetHTML(state))
  draw()
  listeners.add(draw)
  startLive()
}

/* ---------------------------------------------------------------- full panel */

const leetBody = ({ leet }) => `
  <div class="w-live-grid">
    <div><b>${leet.totalSolved}</b><span>Solved</span></div>
    <div><b class="lc-easy">${leet.easySolved}</b><span>Easy</span></div>
    <div><b class="lc-med">${leet.mediumSolved}</b><span>Medium</span></div>
    <div><b class="lc-hard">${leet.hardSolved}</b><span>Hard</span></div>
  </div>
  <p class="w-muted">Global rank <b>${fmtRank(leet.ranking)}</b></p>`

const ghBody = ({ gh }) => `
  <div class="w-live-grid">
    <div><b>${fmt(gh.total)}</b><span>Past year</span></div>
    <div><b>${gh.streak}d</b><span>Streak</span></div>
    <div><b>${gh.repos}</b><span>Repos</span></div>
    <div><b>${gh.since}</b><span>Since</span></div>
  </div>
  ${heat(gh.weeks, 'w-heat')}`

const img = (src, alt) => `<img class="w-live-img" src="${src}" alt="${alt}" loading="lazy" onerror="this.remove()" />`
const ext = (label, href) => `<a class="w-pill" href="${href}" target="_blank" rel="noreferrer">${label} ↗</a>`
const STATS = 'https://github-readme-stats-steel-kappa-65.vercel.app/api'
const GH_COLORS = 'hide_border=true&bg_color=0d1117&title_color=2EA043&icon_color=2EA043&text_color=a1a1aa&count_private=true'

export const statsPanel = () => `
  <p class="w-muted">Pulled live from LeetCode and GitHub every time you open this, and every few minutes while you drive.</p>
  <div class="w-card w-live">
    <div class="w-card-top"><b>Problem solving</b><span class="w-live-pill"><i></i>LeetCode live</span></div>
    <div data-live-slot="leet">${leetBody(state)}</div>
    ${img(`https://leetcard.jacoblin.cool/${LEET_USER}?theme=dark&font=source_code_pro&ext=heatmap`, 'LeetCode stats and 52-week heatmap')}
    <div class="w-actions">${ext('LeetCode profile', PROFILE.leetcode)}</div>
  </div>
  <div class="w-card w-live">
    <div class="w-card-top"><b>Open source</b><span class="w-live-pill"><i></i>GitHub live</span></div>
    <div data-live-slot="gh">${ghBody(state)}</div>
    ${img(`https://raw.githubusercontent.com/${GH_USER}/${GH_USER}/master/profile-3d-contrib/profile-night-rainbow.svg`, '3D GitHub contribution graph')}
    ${img(`${STATS}?username=${GH_USER}&show_icons=true&include_all_commits=true&${GH_COLORS}`, 'GitHub stats')}
    ${img(`https://streak-stats.demolab.com/?user=${GH_USER}&hide_border=true&background=0d1117&ring=2EA043&fire=2EA043&currStreakLabel=2EA043&sideLabels=a1a1aa&currStreakNum=e5e5e5&sideNums=e5e5e5&dates=a1a1aa`, 'GitHub contribution streak')}
    ${img(`${STATS}/top-langs/?username=${GH_USER}&layout=compact&langs_count=10&${GH_COLORS}`, 'Most used languages')}
    <div class="w-actions">${ext('GitHub profile', PROFILE.github)}</div>
  </div>`

/** Keep the numbers in an open stats panel live. Returns an unsubscribe function. */
export function bindStatsPanel(root) {
  const draw = (s) => {
    const l = root.querySelector('[data-live-slot="leet"]')
    const g = root.querySelector('[data-live-slot="gh"]')
    if (l) l.innerHTML = leetBody(s)
    if (g) g.innerHTML = ghBody(s)
  }
  listeners.add(draw)
  startLive()
  refreshLeet()
  refreshGitHub()
  return () => listeners.delete(draw)
}
