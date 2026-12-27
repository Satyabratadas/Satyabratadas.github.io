// The way across the island that the arrows on the ground follow: straight, but round whatever stands there.

const STEP = 0.8
const MARGIN = 1.5 // room for the rover

/**
 * @param {{x: number, z: number, r: number}[]} colliders
 * @returns points from `from` to `to`, about 0.8 m apart, never inside a collider's margin
 */
export function planRoute(from, to, colliders) {
  // whatever stands right beside the start or the goal gets a smaller berth, or the route could never begin
  const room = (c, p) => Math.hypot(c.x - p.x, c.z - p.z) - 0.05
  const solid = colliders
    .filter((c) => c.r >= 0.05)
    .map((c) => ({ x: c.x, z: c.z, reach: Math.min(c.r + MARGIN, room(c, from), room(c, to)) }))
    .filter((c) => c.reach > 0.3)
  const path = [{ x: from.x, z: from.z }]
  let { x, z } = from
  let side = 0 // which way round the current obstacle: -1, 1, or 0 when nothing is in the way
  for (let i = 0; i < 400; i++) {
    const dx = to.x - x
    const dz = to.z - z
    const left = Math.hypot(dx, dz)
    if (left <= STEP) break
    let [ux, uz] = [dx / left, dz / left]
    // the first thing on the straight line ahead
    let block = null
    let blockAt = 6
    for (const c of solid) {
      const cx = c.x - x
      const cz = c.z - z
      const along = cx * ux + cz * uz
      const off = Math.abs(cx * uz - cz * ux)
      if (along <= 0 || off >= c.reach) continue
      const at = along - Math.sqrt(c.reach * c.reach - off * off)
      if (at < blockAt && at < left) (block = c), (blockAt = at)
    }
    if (block) {
      const cx = block.x - x
      const cz = block.z - z
      const d = Math.hypot(cx, cz)
      side ||= cx * uz - cz * ux > 0 ? -1 : 1
      // head for the edge of its margin on the chosen side
      const turn = Math.asin(Math.min(1, (block.reach + 0.05) / d)) * side
      const [bx, bz] = [cx / d, cz / d]
      ux = bx * Math.cos(turn) + bz * Math.sin(turn)
      uz = bz * Math.cos(turn) - bx * Math.sin(turn)
    } else side = 0
    x += ux * STEP
    z += uz * STEP
    // never cut a corner
    for (const c of solid) {
      const cx = x - c.x
      const cz = z - c.z
      const d = Math.hypot(cx, cz) || 1
      if (d < c.reach) {
        x = c.x + (cx / d) * c.reach
        z = c.z + (cz / d) * c.reach
      }
    }
    path.push({ x, z })
  }
  path.push({ x: to.x, z: to.z })
  return path
}
