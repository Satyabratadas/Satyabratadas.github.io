// The valley's script, drawn here from scratch: sixteen signs, each an old-looking mark for
// something in machine learning (an eye, a network, a falling loss curve, a kernel over a grid).
// The same strip also holds circuit traces, which take the signs' place at the end of the quest.
import * as THREE from 'three'

const CELL = 64
const COUNT = 16

/** Each sign draws inside a 64 px cell, with its centre at (32, 32). */
const SIGNS = [
  (p) => { p.arc(32, 32, 9); for (let i = 0; i < 8; i++) p.ray(32, 32, 14, 21, i / 8) }, // sun
  (p) => { p.path([[10, 32], [22, 21], [42, 21], [54, 32], [42, 43], [22, 43], [10, 32]]); p.arc(32, 32, 6) }, // eye
  (p) => { p.path([[14, 16], [32, 32], [14, 48]]); p.path([[32, 32], [52, 32]]); p.dot(14, 16); p.dot(14, 48); p.dot(52, 32) }, // neuron
  (p) => { p.path([[12, 14], [16, 32], [26, 43], [40, 48], [54, 49]]); p.path([[10, 54], [54, 54]]) }, // falling loss
  (p) => { p.box(14, 14, 36, 36); p.path([[26, 14], [26, 50]]); p.path([[38, 14], [38, 50]]); p.path([[14, 26], [50, 26]]); p.path([[14, 38], [50, 38]]) }, // grid
  (p) => { p.path([[10, 40], [20, 24], [32, 40], [44, 24], [54, 40]]); p.path([[10, 50], [54, 50]]) }, // wave
  (p) => { p.path([[46, 14], [18, 14], [34, 32], [18, 50], [46, 50]]) }, // sum
  (p) => { p.path([[14, 50], [32, 14], [50, 50], [14, 50]]); p.dot(32, 38) }, // cone of vision
  (p) => { p.path([[14, 50], [14, 40], [26, 40], [26, 30], [38, 30], [38, 20], [50, 20]]) }, // steps
  (p) => { p.path([[12, 14], [52, 14], [38, 32], [38, 50], [26, 50], [26, 32], [12, 14]]) }, // funnel
  (p) => { p.path([[32, 12], [32, 52]]); p.path([[32, 24], [18, 14]]); p.path([[32, 24], [46, 14]]); p.path([[32, 38], [18, 28]]); p.path([[32, 38], [46, 28]]) }, // tree
  (p) => { p.path([[22, 14], [12, 14], [12, 50], [22, 50]]); p.path([[42, 14], [52, 14], [52, 50], [42, 50]]); p.dot(32, 24); p.dot(32, 40) }, // matrix
  (p) => { p.arc(32, 32, 19); p.arc(32, 32, 9); p.dot(32, 32) }, // orbit
  (p) => { p.path([[12, 48], [24, 48], [32, 32], [40, 16], [52, 16]]) }, // sigmoid
  (p) => { for (const [x, y] of [[16, 18], [16, 46], [48, 18], [48, 46], [32, 32]]) p.dot(x, y); p.path([[16, 18], [48, 46]]); p.path([[16, 46], [48, 18]]) }, // hidden layer
  (p) => { p.path([[32, 12], [50, 32], [32, 52], [14, 32], [32, 12]]); p.path([[22, 32], [42, 32]]) }, // gate
]

function pen(g) {
  const line = (draw) => {
    g.beginPath()
    draw()
    g.stroke()
  }
  return {
    arc: (x, y, r) => line(() => g.arc(x, y, r, 0, Math.PI * 2)),
    ray: (x, y, a, b, turn) => line(() => {
      const [c, s] = [Math.cos(turn * Math.PI * 2), Math.sin(turn * Math.PI * 2)]
      g.moveTo(x + c * a, y + s * a)
      g.lineTo(x + c * b, y + s * b)
    }),
    path: (points) => line(() => points.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)))),
    box: (x, y, w, h) => g.strokeRect(x, y, w, h),
    dot: (x, y) => {
      g.beginPath()
      g.arc(x, y, 4.5, 0, Math.PI * 2)
      g.fill()
    },
  }
}

function layer(draw, blur = 0) {
  const c = document.createElement('canvas')
  c.width = CELL * COUNT
  c.height = CELL
  const g = c.getContext('2d', { willReadFrequently: true })
  g.fillStyle = '#000'
  g.fillRect(0, 0, c.width, c.height)
  g.strokeStyle = g.fillStyle = '#fff'
  g.lineCap = g.lineJoin = 'round'
  if (blur) {
    // a soft halo from wide, faint strokes: canvas filters are not available in every browser
    for (const [width, alpha] of [[22, 0.1], [16, 0.14], [11, 0.2], [7, 0.3]]) {
      g.lineWidth = width
      g.globalAlpha = alpha
      draw(g)
    }
  } else {
    g.lineWidth = 4.2
    draw(g)
  }
  return g.getImageData(0, 0, c.width, c.height).data
}

const signs = (g) => {
  SIGNS.forEach((sign, i) => {
    g.save()
    g.beginPath()
    g.rect(i * CELL, 0, CELL, CELL)
    g.clip()
    g.translate(i * CELL + 32, 32)
    g.scale(0.78, 0.78)
    g.translate(-32, -32)
    sign(pen(g))
    g.restore()
  })
}

/** Traces that leave the right edge at the height they enter on the left, so the strip repeats. */
const traces = (g) => {
  const p = pen(g)
  const w = CELL * COUNT
  const lanes = [16, 32, 48]
  lanes.forEach((y, lane) => {
    let x = 0
    let at = y
    const points = [[0, y]]
    for (let i = 0; i < 9; i++) {
      x += 58 + ((i * 37 + lane * 53) % 47)
      points.push([x, at])
      const to = lanes[(lane + i) % 3] + ((i % 2) * 6 - 3)
      x += Math.abs(to - at)
      at = to
      points.push([x, at])
      if ((i + lane) % 3 === 0) p.dot(x, at)
    }
    points.push([w - Math.abs(y - at) - 6, at], [w - 6, y], [w, y])
    p.path(points)
  })
}

/** Red: signs. Green: circuit traces. Blue: the signs' glow. */
export function glyphStrip() {
  const [r, g, b] = [layer(signs), layer(traces), layer(signs, 1)]
  const data = new Uint8Array(r.length)
  for (let i = 0; i < r.length; i += 4) {
    data[i] = r[i]
    data[i + 1] = g[i]
    data[i + 2] = b[i]
    data[i + 3] = 255
  }
  const t = new THREE.DataTexture(data, CELL * COUNT, CELL)
  t.wrapS = THREE.RepeatWrapping
  t.minFilter = THREE.LinearMipmapLinearFilter
  t.magFilter = THREE.LinearFilter
  t.generateMipmaps = true
  t.flipY = true
  t.anisotropy = 8
  t.needsUpdate = true
  return t
}
