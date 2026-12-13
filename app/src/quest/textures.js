// Procedural PBR-ish textures (colour + normal maps) drawn on canvas, plus a
// world-space UV helper so textures keep a real-world scale on any primitive.
import * as THREE from 'three'

function rng(seed) {
  let s = seed >>> 0
  return () => {
    s = (s + 0x6d2b79f5) >>> 0
    let t = s
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

/** Tileable value noise on an N×N grid, several octaves. Returns Float32Array in 0..1. */
function tileNoise(N, seed, octaves = 5, base = 4) {
  const r = rng(seed)
  const out = new Float32Array(N * N)
  let amp = 0.5
  let total = 0
  for (let o = 0; o < octaves; o++) {
    const cells = base << o
    const grid = new Float32Array(cells * cells).map(() => r())
    const step = N / cells
    for (let y = 0; y < N; y++) {
      const gy = y / step
      const y0 = Math.floor(gy) % cells
      const y1 = (y0 + 1) % cells
      let fy = gy - Math.floor(gy)
      fy = fy * fy * (3 - 2 * fy)
      for (let x = 0; x < N; x++) {
        const gx = x / step
        const x0 = Math.floor(gx) % cells
        const x1 = (x0 + 1) % cells
        let fx = gx - Math.floor(gx)
        fx = fx * fx * (3 - 2 * fx)
        const a = grid[y0 * cells + x0]
        const b = grid[y0 * cells + x1]
        const c = grid[y1 * cells + x0]
        const d = grid[y1 * cells + x1]
        out[y * N + x] += (a + (b - a) * fx + (c - a) * fy + (a - b - c + d) * fx * fy) * amp
      }
    }
    total += amp
    amp *= 0.5
  }
  for (let i = 0; i < out.length; i++) out[i] /= total
  return out
}

function canvas(N) {
  const c = document.createElement('canvas')
  c.width = c.height = N
  return c
}

/** Height field (0..1, N×N, tileable) -> tangent-space normal map canvas. */
function normalCanvas(h, N, strength) {
  const c = canvas(N)
  const g = c.getContext('2d')
  const img = g.createImageData(N, N)
  for (let y = 0; y < N; y++)
    for (let x = 0; x < N; x++) {
      const l = h[y * N + ((x - 1 + N) % N)]
      const rr = h[y * N + ((x + 1) % N)]
      const u = h[((y - 1 + N) % N) * N + x]
      const d = h[((y + 1) % N) * N + x]
      let nx = (l - rr) * strength
      let ny = (d - u) * strength
      let nz = 1
      const len = Math.hypot(nx, ny, nz)
      nx /= len
      ny /= len
      nz /= len
      const i = (y * N + x) * 4
      img.data[i] = (nx * 0.5 + 0.5) * 255
      img.data[i + 1] = (ny * 0.5 + 0.5) * 255
      img.data[i + 2] = (nz * 0.5 + 0.5) * 255
      img.data[i + 3] = 255
    }
  g.putImageData(img, 0, 0)
  return c
}

function colorCanvas(N, fn) {
  const c = canvas(N)
  const g = c.getContext('2d')
  const img = g.createImageData(N, N)
  for (let y = 0; y < N; y++)
    for (let x = 0; x < N; x++) {
      const i = (y * N + x) * 4
      const [r, gg, b, a = 255] = fn(x, y, y * N + x)
      img.data[i] = r
      img.data[i + 1] = gg
      img.data[i + 2] = b
      img.data[i + 3] = a
    }
  g.putImageData(img, 0, 0)
  return c
}

function toTex(c, { srgb = true, repeat = 1 } = {}) {
  const t = new THREE.CanvasTexture(c)
  if (srgb) t.colorSpace = THREE.SRGBColorSpace
  t.wrapS = t.wrapT = THREE.RepeatWrapping
  t.repeat.set(repeat, repeat)
  t.anisotropy = 8
  t.generateMipmaps = true
  return t
}

const hex = (h) => {
  const c = new THREE.Color(h)
  return [c.r * 255, c.g * 255, c.b * 255]
}

/** Ashlar masonry: staggered rows of dressed stone blocks with mortar joints. */
export function masonry({ seed = 1, tone = '#c9b08a', rows = 4, N = 512, rough = 0.9 } = {}) {
  const r = rng(seed)
  const noise = tileNoise(N, seed + 7, 6, 4)
  const fine = tileNoise(N, seed + 13, 3, 32)
  const h = new Float32Array(N * N)
  const shade = new Float32Array(N * N)
  const rowH = N / rows
  const mortar = N * 0.012
  for (let row = 0; row < rows; row++) {
    let x = row % 2 ? -r() * rowH : 0
    while (x < N) {
      const w = rowH * (1.2 + r() * 1.3)
      const tone2 = 0.82 + r() * 0.3
      const tilt = (r() - 0.5) * 0.3
      for (let yy = 0; yy < rowH; yy++) {
        const y = Math.floor(row * rowH + yy)
        for (let xx = 0; xx < w; xx++) {
          const px = (Math.floor(x + xx) + N) % N
          const ex = Math.min(xx, w - xx)
          const ey = Math.min(yy, rowH - yy)
          const e = Math.min(ex, ey)
          const i = y * N + px
          // bevelled block edges, chipped by noise
          const edge = Math.min(1, Math.max(0, (e - mortar + (noise[i] - 0.5) * mortar * 2.5) / (mortar * 2.2)))
          h[i] = edge * (0.75 + noise[i] * 0.25 + fine[i] * 0.06 + tilt * (yy / rowH - 0.5) * 0.2)
          shade[i] = edge > 0 ? tone2 : 0.55
        }
      }
      x += w
    }
  }
  const base = hex(tone)
  const color = colorCanvas(N, (x, y, i) => {
    const k = shade[i] * (0.82 + noise[i] * 0.3 + fine[i] * 0.1) * (h[i] < 0.05 ? 0.7 : 1)
    const dirt = Math.max(0, 0.55 - noise[(i * 7) % (N * N)]) * 0.35
    return [base[0] * k * (1 - dirt), base[1] * k * (1 - dirt * 1.1), base[2] * k * (1 - dirt * 1.3)]
  })
  return {
    map: toTex(color),
    normalMap: toTex(normalCanvas(h, N, 9), { srgb: false }),
    roughness: rough,
  }
}

/** Weathered smooth stone (columns, steles, statues); optional marble veins. */
export function stone({ seed = 3, tone = '#d8c6a4', veins = false, N = 512, strength = 4 } = {}) {
  const n1 = tileNoise(N, seed, 6, 4)
  const n2 = tileNoise(N, seed + 5, 4, 16)
  const base = hex(tone)
  const color = colorCanvas(N, (x, y, i) => {
    let k = veins ? 0.94 + n2[i] * 0.06 + (n1[i] - 0.5) * 0.06 : 0.86 + n1[i] * 0.22 + n2[i] * 0.08
    if (veins) {
      // thin, branching grey veins
      const v = Math.abs(Math.sin((x / N) * 6.28 * 2 + n1[i] * 14 + (y / N) * 6.28))
      k -= Math.pow(1 - v, 26) * 0.2
    }
    const stain = veins ? 0 : Math.max(0, n1[(i * 3) % (N * N)] - 0.6) * 0.5
    return [base[0] * k * (1 - stain), base[1] * k * (1 - stain * 1.1), base[2] * k * (1 - stain * 1.25)]
  })
  const h = n1.map((v, i) => v * 0.7 + n2[i] * 0.3)
  return { map: toTex(color), normalMap: toTex(normalCanvas(h, N, strength), { srgb: false }), roughness: veins ? 0.45 : 0.85 }
}

/** Ground detail tile multiplied over the terrain's vertex colours. */
export function groundDetail(seed = 11, N = 512) {
  const n1 = tileNoise(N, seed, 6, 8)
  const n2 = tileNoise(N, seed + 3, 3, 64)
  const r = rng(seed)
  const pebbles = new Float32Array(N * N)
  for (let k = 0; k < 900; k++) {
    const cx = r() * N
    const cy = r() * N
    const rad = 1 + r() * 3.5
    for (let y = -4; y <= 4; y++)
      for (let x = -4; x <= 4; x++) {
        const d = Math.hypot(x, y)
        if (d > rad) continue
        const i = ((Math.floor(cy + y) + N) % N) * N + ((Math.floor(cx + x) + N) % N)
        pebbles[i] = Math.max(pebbles[i], 1 - d / rad)
      }
  }
  const color = colorCanvas(N, (x, y, i) => {
    const k = 200 + (n1[i] - 0.5) * 90 + (n2[i] - 0.5) * 50 + pebbles[i] * 30
    return [k, k * 0.98, k * 0.94]
  })
  const h = n1.map((v, i) => v * 0.5 + n2[i] * 0.3 + pebbles[i] * 0.4)
  return { map: toTex(color, { repeat: 1 }), normalMap: toTex(normalCanvas(h, N, 5), { srgb: false }) }
}

/** Tooled leather with stitched seams. */
export function leather({ seed = 21, tone = '#4a2e1a', N = 512, stitches = true } = {}) {
  const n1 = tileNoise(N, seed, 5, 8)
  const n2 = tileNoise(N, seed + 1, 3, 96)
  const base = hex(tone)
  const h = new Float32Array(N * N)
  const color = colorCanvas(N, (x, y, i) => {
    let k = 0.75 + n1[i] * 0.45 + (n2[i] - 0.5) * 0.18
    let hh = n1[i] * 0.5 + n2[i] * 0.5
    if (stitches) {
      const seam = (y % 128) < 3 || (x % 170) < 3
      const st = (y % 128) > 8 && (y % 128) < 11 && Math.floor(x / 9) % 2 === 0
      if (seam) {
        k *= 0.55
        hh -= 0.6
      }
      if (st) {
        k = 1.35
        hh += 0.4
      }
    }
    h[i] = hh
    return [base[0] * k, base[1] * k, base[2] * k]
  })
  return { map: toTex(color), normalMap: toTex(normalCanvas(h, N, 3), { srgb: false }) }
}

/** Woven cloth. */
export function cloth({ seed = 31, tone = '#7a1f1c', N = 256 } = {}) {
  const n1 = tileNoise(N, seed, 4, 4)
  const base = hex(tone)
  const h = new Float32Array(N * N)
  const color = colorCanvas(N, (x, y, i) => {
    const wv = (Math.sin(x * 1.6) * Math.sin(y * 1.6) + 1) * 0.5
    h[i] = wv * 0.6 + n1[i] * 0.4
    const k = 0.78 + wv * 0.22 + (n1[i] - 0.5) * 0.25
    return [base[0] * k, base[1] * k, base[2] * k]
  })
  return { map: toTex(color, { repeat: 1 }), normalMap: toTex(normalCanvas(h, N, 2.5), { srgb: false }) }
}

/** Bark with vertical fissures. */
export function bark(seed = 41, N = 256) {
  const n1 = tileNoise(N, seed, 5, 4)
  const h = new Float32Array(N * N)
  const color = colorCanvas(N, (x, y, i) => {
    const f = Math.abs(Math.sin((x / N) * Math.PI * 14 + n1[i] * 6))
    h[i] = f * 0.7 + n1[i] * 0.3
    const k = 0.45 + f * 0.45 + n1[i] * 0.2
    return [105 * k, 80 * k, 60 * k]
  })
  return { map: toTex(color), normalMap: toTex(normalCanvas(h, N, 6), { srgb: false }) }
}

/** Alpha-tested foliage card: a spray of small leaves. */
export function leafCard({ seed = 51, hue = 0.24, sat = 0.45, light = 0.3, N = 256, palm = false } = {}) {
  const c = canvas(N)
  const g = c.getContext('2d')
  const r = rng(seed)
  g.clearRect(0, 0, N, N)
  if (palm) {
    // single feathered frond along the vertical axis
    g.strokeStyle = 'hsl(80,30%,22%)'
    g.lineWidth = 3
    g.beginPath()
    g.moveTo(N / 2, N)
    g.quadraticCurveTo(N / 2 + 6, N / 2, N / 2, 0)
    g.stroke()
    for (let i = 0; i < 46; i++) {
      const t = i / 46
      const y = N - t * N
      const len = (1 - Math.abs(t - 0.45) * 1.4) * N * 0.45
      for (const s of [-1, 1]) {
        g.strokeStyle = `hsl(${(hue + (r() - 0.5) * 0.04) * 360}, ${sat * 100}%, ${(light + r() * 0.12) * 100}%)`
        g.lineWidth = 3 + r() * 2
        g.beginPath()
        g.moveTo(N / 2, y)
        g.quadraticCurveTo(N / 2 + s * len * 0.6, y - 6, N / 2 + s * len, y + 14)
        g.stroke()
      }
    }
  } else {
    for (let i = 0; i < 120; i++) {
      const x = N * 0.12 + r() * N * 0.76
      const y = N * 0.12 + r() * N * 0.76
      if (Math.hypot(x - N / 2, y - N / 2) > N * 0.44) continue
      const a = r() * Math.PI * 2
      const L = N * (0.05 + r() * 0.05)
      g.save()
      g.translate(x, y)
      g.rotate(a)
      g.fillStyle = `hsl(${(hue + (r() - 0.5) * 0.05) * 360}, ${(sat + (r() - 0.5) * 0.15) * 100}%, ${(light + (r() - 0.5) * 0.16) * 100}%)`
      g.beginPath()
      g.ellipse(0, 0, L, L * 0.38, 0, 0, Math.PI * 2)
      g.fill()
      g.strokeStyle = 'rgba(30,40,10,0.35)'
      g.lineWidth = 1
      g.beginPath()
      g.moveTo(-L, 0)
      g.lineTo(L, 0)
      g.stroke()
      g.restore()
    }
  }
  const t = new THREE.CanvasTexture(c)
  t.colorSpace = THREE.SRGBColorSpace
  t.anisotropy = 4
  return t
}

/** Tileable water normal map built from integer-frequency waves. */
export function waterNormals(N = 256) {
  const h = new Float32Array(N * N)
  const r = rng(77)
  const waves = Array.from({ length: 14 }, () => ({
    kx: Math.round((r() - 0.5) * 18),
    ky: Math.round((r() - 0.5) * 18),
    a: 0.3 + r(),
    p: r() * 6.28,
  }))
  for (let y = 0; y < N; y++)
    for (let x = 0; x < N; x++) {
      let v = 0
      for (const w of waves) v += Math.sin(((w.kx * x + w.ky * y) / N) * Math.PI * 2 + w.p) * w.a / (1 + Math.hypot(w.kx, w.ky) * 0.15)
      h[y * N + x] = v * 0.08
    }
  const t = toTex(normalCanvas(h, N, 40), { srgb: false })
  return t
}

/**
 * Rewrites a geometry's UVs from its vertex positions (box-projected by the dominant
 * normal axis) so a texture tiles at `scale` metres regardless of the mesh's size.
 */
export function worldUV(geo, scale = 2, offset = [0, 0, 0]) {
  const g = geo.index ? geo.toNonIndexed() : geo
  if (!g.attributes.normal) g.computeVertexNormals()
  const p = g.attributes.position
  const uv = new Float32Array(p.count * 2)
  const a = new THREE.Vector3()
  const b = new THREE.Vector3()
  const c = new THREE.Vector3()
  const fn = new THREE.Vector3()
  for (let i = 0; i < p.count; i++) {
    if (i % 3 === 0) {
      // one projection per triangle (from its face normal) avoids smeared seams
      a.fromBufferAttribute(p, i)
      b.fromBufferAttribute(p, i + 1)
      c.fromBufferAttribute(p, i + 2)
      fn.subVectors(c, b).cross(a.clone().sub(b)).normalize()
    }
    const x = p.getX(i) + offset[0]
    const y = p.getY(i) + offset[1]
    const z = p.getZ(i) + offset[2]
    const ax = Math.abs(fn.x)
    const ay = Math.abs(fn.y)
    const az = Math.abs(fn.z)
    let u, v
    if (ay >= ax && ay >= az) {
      u = x
      v = z
    } else if (ax >= az) {
      u = z
      v = y
    } else {
      u = x
      v = y
    }
    uv[i * 2] = u / scale
    uv[i * 2 + 1] = v / scale
  }
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2))
  return g
}
