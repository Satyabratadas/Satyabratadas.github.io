// Camera framing: the closest distance at which a hologram fits the free part of the window.

const ROUND = Array.from({ length: 12 }, (_, i) => [Math.cos((i / 6) * Math.PI), Math.sin((i / 6) * Math.PI)])
const CORNERS = [[1, 1], [1, -1], [-1, 1], [-1, -1]]

/** Screen extent, per unit of depth, of an upright cylinder or box seen from `d` away. */
function extent({ r, depth = r, y0 = 0, h, square = false }, yaw, pitch, d) {
  const mid = (y0 + h) / 2
  const [sy, cy, sp, cp] = [Math.sin(yaw), Math.cos(yaw), Math.sin(pitch), Math.cos(pitch)]
  const box = { x0: Infinity, x1: -Infinity, y0: Infinity, y1: -Infinity }
  for (const [cx, cz] of square ? CORNERS : ROUND) {
    const x = cx * r
    const z = cz * depth
    for (const y of [y0 - mid, h - mid]) {
      const near = d - (x * sy * cp + y * sp + z * cy * cp)
      if (near <= 0.2) return null // behind the camera
      const px = (x * cy - z * sy) / near
      const py = (y * cp - (x * sy + z * cy) * sp) / near
      box.x0 = Math.min(box.x0, px)
      box.x1 = Math.max(box.x1, px)
      box.y0 = Math.min(box.y0, py)
      box.y1 = Math.max(box.y1, py)
    }
  }
  return box
}

/**
 * @param shape  content bounds: half width r, half depth, bottom y0, top h; round unless `square`
 * @param width,height  size of the free area in the same per-unit-of-depth measure
 * @returns distance, and where the middle of the content then lies relative to the view axis
 */
export function frame(shape, yaw, pitch, width, height, zoom = 1) {
  let near = 0
  let far = 400
  for (let i = 0; i < 22; i++) {
    const d = (near + far) / 2
    const e = extent(shape, yaw, pitch, d)
    if (e && e.x1 - e.x0 <= width && e.y1 - e.y0 <= height) far = d
    else near = d
  }
  const d = Math.max(far * zoom, 1)
  const e = extent(shape, yaw, pitch, d) ?? { x0: 0, x1: 0, y0: 0, y1: 0 }
  return { d, x: (e.x0 + e.x1) / 2, y: (e.y0 + e.y1) / 2 }
}
