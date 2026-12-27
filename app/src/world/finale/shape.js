// The two shapes the twelve shards take: a small neural network, then the initials S and D. Every
// connection of the network has a place in the letters, so one turns into the other with nothing
// added and nothing left over. Flat coordinates in metres, centred on zero.

export const LAYERS = [3, 4, 3, 2] // twelve shards
const WIDE = 4.5
const HIGH = 3.1
const LETTER = 5.1 // half the height of a letter

/** Nodes from left to right, and every connection between neighbouring layers. */
export function network(layers = LAYERS) {
  const nodes = []
  const edges = []
  let before = []
  layers.forEach((count, layer) => {
    const own = []
    for (let i = 0; i < count; i++) {
      own.push(nodes.length)
      nodes.push([(layer - (layers.length - 1) / 2) * WIDE, ((count - 1) / 2 - i) * HIGH])
    }
    for (const a of before) for (const b of own) edges.push([a, b])
    before = own
  })
  return { nodes, edges }
}

const arc = (cx, cy, rx, ry, from, to) => {
  const steps = 40
  return Array.from({ length: steps + 1 }, (_, i) => {
    const a = ((from + ((to - from) * i) / steps) * Math.PI) / 180
    return [cx + Math.cos(a) * rx, cy + Math.sin(a) * ry]
  })
}

/** The letters as strokes, in units of half a letter's height. */
const STROKES = {
  s: [...arc(0, 0.5, 0.56, 0.5, 28, 270), ...arc(0, -0.5, 0.56, 0.5, 90, -152)],
  d: [[-0.5, -1], [-0.5, 1], ...arc(-0.5, 0, 1.06, 1, 90, -90)],
}
const OFFSET = { s: -0.86, d: 0.78 }

/** Walks a stroke at an even pace: `at(0)` is its start and `at(1)` its end. */
function walker(name) {
  const points = STROKES[name].map(([x, y]) => [(x + OFFSET[name]) * LETTER, y * LETTER])
  const along = [0]
  for (let i = 1; i < points.length; i++) along.push(along[i - 1] + Math.hypot(points[i][0] - points[i - 1][0], points[i][1] - points[i - 1][1]))
  const length = along.at(-1)
  return {
    length,
    at(k) {
      const want = Math.max(0, Math.min(1, k)) * length
      let i = 1
      while (i < points.length - 1 && along[i] < want) i++
      const f = (want - along[i - 1]) / (along[i] - along[i - 1] || 1)
      return [0, 1].map((n) => points[i - 1][n] + (points[i][n] - points[i - 1][n]) * f)
    },
  }
}

/** `nodes[i]` and `edges[i]` tell where the network's own node or connection ends up. */
export function initials({ nodes, edges } = network()) {
  const [s, d] = [walker('s'), walker('d')]
  const split = Math.round((edges.length * s.length) / (s.length + d.length))
  const place = (i, first, of, closed) => {
    const letter = i < first ? s : d
    const [k, n] = i < first ? [i, first] : [i - first, of - first]
    return letter.at(k / (closed || i < first ? n - (i < first ? 1 : 0) : n))
  }
  // what is on the left of the network becomes the S, what is on the right becomes the D
  const order = (list, x) => list.map((_, i) => i).sort((a, b) => x(a) - x(b) || a - b)
  const nodeAt = []
  order(nodes, (i) => nodes[i][0]).forEach((node, i) => (nodeAt[node] = place(i, nodes.length / 2, nodes.length, true)))
  const edgeAt = []
  order(edges, (i) => nodes[edges[i][0]][0] + nodes[edges[i][1]][0]).forEach((edge, i) => {
    const [letter, k, n] = i < split ? [s, i, split] : [d, i - split, edges.length - split]
    edgeAt[edge] = [letter.at(k / n), letter.at((k + 1) / n)]
  })
  return { nodes: nodeAt, edges: edgeAt }
}
