// SummarIQ's saved result for Adam (arXiv 1412.6980) and AdamW (arXiv 1711.05101):
// https://github.com/Satyabratadas/SummarIQ (MIT), src/examples.json, key "1412.6980|1711.05101".
// The equations are the papers' own update rules.

// A small notation: ^{} above, _{} below, hat() and root() as written. Tokens marked `add` are the
// parts SummarIQ reports as added in the second paper.
export const PAPERS = [
  { id: '1412.6980', short: 'Adam', title: 'Adam: A Method for Stochastic Optimization', url: 'https://arxiv.org/abs/1412.6980' },
  { id: '1711.05101', short: 'AdamW', title: 'Decoupled Weight Decay Regularization', url: 'https://arxiv.org/abs/1711.05101' },
]

const t = (text, opts) => ({ text, ...opts })
const sub = (text, s, opts) => ({ text, sub: s, ...opts })
const both = (what, tokens) => ({ what, status: 'same', a: tokens, b: tokens })

export const STEPS = [
  both('The gradient', [sub('g', 't'), t(' ← ∇f'), sub('', 't'), t('('), sub('θ', 't−1'), t(')')]),
  both('Moving average of the gradient', [sub('m', 't'), t(' ← '), sub('β', '1'), t(' '), sub('m', 't−1'), t(' + (1 − '), sub('β', '1'), t(') '), sub('g', 't')]),
  both('Moving average of its square', [sub('v', 't'), t(' ← '), sub('β', '2'), t(' '), sub('v', 't−1'), t(' + (1 − '), sub('β', '2'), t(') '), { text: 'g', sub: 't', sup: '2' }]),
  both('First average, corrected', [sub('m', 't', { hat: true }), t(' ← '), sub('m', 't'), t(' / (1 − '), { text: 'β', sub: '1', sup: 't' }, t(')')]),
  both('Second average, corrected', [sub('v', 't', { hat: true }), t(' ← '), sub('v', 't'), t(' / (1 − '), { text: 'β', sub: '2', sup: 't' }, t(')')]),
  { what: 'Schedule multiplier', status: 'added', a: null, b: [sub('η', 't', { add: true }), t(' ← SetScheduleMultiplier(t)', { add: true })] },
  {
    what: 'The parameter update',
    status: 'changed',
    a: [sub('θ', 't'), t(' ← '), sub('θ', 't−1'), t(' − α '), sub('m', 't', { hat: true }), t(' / ('), sub('v', 't', { hat: true, root: true }), t(' + ε)')],
    b: [
      sub('θ', 't'), t(' ← '), sub('θ', 't−1'), t(' − '), sub('η', 't', { add: true }), t(' ( α '), sub('m', 't', { hat: true }), t(' / ('),
      sub('v', 't', { hat: true, root: true }), t(' + ε)'), t(' + λ ', { add: true }), sub('θ', 't−1', { add: true }), t(' )'),
    ],
  },
]

export const STATUS_TEXT = { same: 'Same in both', added: 'New in AdamW', changed: 'Changed in AdamW' }

/** The same thing in words, for the caption and for screen readers. */
export function stepText(i) {
  const s = STEPS[i]
  const more = {
    same: 'SummarIQ matched every symbol by its definition in both papers.',
    added: 'Adam has no such line. AdamW scales each step by a schedule, η.',
    changed: 'Two additions: the step is multiplied by the schedule η, and the weight decay term η λ θ is subtracted from the parameters.',
  }[s.status]
  return `Line ${i + 1} of ${STEPS.length}, ${s.what.toLowerCase()}. ${STATUS_TEXT[s.status]}. ${more}`
}

/* ------------------------------------------------------------ the two rules, as code */

export const HYPER = { alpha: 0.22, beta1: 0.9, beta2: 0.999, eps: 1e-8 }

/** A stretched bowl away from the origin: weight decay pulls towards 0, so the paths can differ. */
export const BOWL = { cx: 2.2, cy: -1.5, kx: 0.35, ky: 1.1 }
export const loss = (x, y) => 0.5 * (BOWL.kx * (x - BOWL.cx) ** 2 + BOWL.ky * (y - BOWL.cy) ** 2)
const gradient = ([x, y]) => [BOWL.kx * (x - BOWL.cx), BOWL.ky * (y - BOWL.cy)]

/** Runs one rule. lambda = 0 and eta = 1 turn AdamW into Adam, which is what SummarIQ's own check found. */
export function descend({ lambda = 0, eta = 1, start = [-3.4, 2.6], steps = 70 } = {}) {
  const { alpha, beta1, beta2, eps } = HYPER
  let p = [...start]
  const m = [0, 0]
  const v = [0, 0]
  const path = [[...p]]
  for (let k = 1; k <= steps; k++) {
    const g = gradient(p)
    p = p.map((theta, i) => {
      m[i] = beta1 * m[i] + (1 - beta1) * g[i]
      v[i] = beta2 * v[i] + (1 - beta2) * g[i] * g[i]
      const step = (alpha * (m[i] / (1 - beta1 ** k))) / (Math.sqrt(v[i] / (1 - beta2 ** k)) + eps)
      return theta - eta * (step + lambda * theta)
    })
    path.push([...p])
  }
  return path
}

export const largestGap = (a, b) => Math.max(...a.map((p, i) => Math.hypot(p[0] - b[i][0], p[1] - b[i][1])))
