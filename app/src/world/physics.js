import * as THREE from 'three'
import RAPIER from '@dimforge/rapier3d-compat'
import { ISLAND_R, PROP_SITES, glow, polar } from './builders.js'

const GRAVITY = 32
const CAR_RADIUS = 0.9
const CAR_HALF = 0.55 // capsule half-length (segment); total length = 2*(half+radius)
const CAR_Y = CAR_RADIUS + 0.05

/**
 * Hybrid physics:
 *  - the car is a kinematic body driven by Rapier's character controller (arcade handling,
 *    slides along walls, climbs ramps, pushes dynamic props, falls off the edge)
 *  - crates / balls are real dynamic rigid bodies
 *  - wheel raycasts give per-wheel suspension + body pitch/roll
 */
export async function createPhysics(ctx) {
  await RAPIER.init()
  const world = new RAPIER.World({ x: 0, y: -GRAVITY, z: 0 })
  const { scene } = ctx

  // ---------------- static world
  const fixed = world.createRigidBody(RAPIER.RigidBodyDesc.fixed())
  world.createCollider(RAPIER.ColliderDesc.cylinder(1, ISLAND_R).setTranslation(0, -1, 0).setFriction(0.9), fixed)
  // plaza step
  world.createCollider(RAPIER.ColliderDesc.cylinder(0.175, 7.2).setTranslation(0, 0.175, 0), fixed)
  for (const c of ctx.colliders) {
    if (c.r < 0.05) continue
    world.createCollider(RAPIER.ColliderDesc.cylinder(4, c.r).setTranslation(c.x, 4, c.z), fixed)
  }

  // ---------------- ramps
  const rampMat = new THREE.MeshStandardMaterial({ color: '#1e1b4b', metalness: 0.5, roughness: 0.4, flatShading: true })
  for (const site of PROP_SITES.ramps) {
    const L = 9
    const Wd = 5
    const H = 3.1
    const pts = [
      [-Wd / 2, 0, -L / 2],
      [Wd / 2, 0, -L / 2],
      [-Wd / 2, 0, L / 2],
      [Wd / 2, 0, L / 2],
      [-Wd / 2, H, L / 2],
      [Wd / 2, H, L / 2],
    ]
    const dir = polar(site.deg, 1)
    const yaw = Math.atan2(dir.x, dir.z)
    const group = new THREE.Group()
    group.position.set(site.x, 0, site.z)
    group.rotation.y = yaw
    scene.add(group)

    const geo = new THREE.BufferGeometry()
    // triangles of the wedge (outward faces)
    const idx = [0, 1, 2, 1, 3, 2, 2, 3, 4, 3, 5, 4, 0, 4, 1, 1, 4, 5, 0, 2, 4, 1, 5, 3]
    const flat = []
    for (const i of idx) flat.push(...pts[i])
    geo.setAttribute('position', new THREE.Float32BufferAttribute(flat, 3))
    geo.computeVertexNormals()
    const mesh = new THREE.Mesh(geo, rampMat)
    mesh.castShadow = mesh.receiveShadow = true
    group.add(mesh)
    const edges = new THREE.LineSegments(new THREE.EdgesGeometry(geo, 10), new THREE.LineBasicMaterial({ color: glow('#f472b6', 2.6) }))
    group.add(edges)
    ctx.percepts?.push({ key: `ramp-${site.deg}`, name: 'Jump ramp', type: 'ramp', object: group, box: new THREE.Box3().setFromBufferAttribute(geo.attributes.position) })
    // chevrons on the slope
    const chevMat = new THREE.MeshBasicMaterial({ color: glow('#22d3ee', 2), side: THREE.DoubleSide })
    const slope = Math.atan2(H, L)
    for (let k = 0; k < 3; k++) {
      const z = -L / 2 + 1.8 + k * 2.4
      const y = ((z + L / 2) / L) * H + 0.05
      for (const s of [-1, 1]) {
        const bar = new THREE.Mesh(new THREE.PlaneGeometry(1.4, 0.22), chevMat)
        bar.position.set(s * 0.55, y, z)
        bar.rotation.set(-Math.PI / 2 - slope, 0, s * 0.6)
        group.add(bar)
      }
    }
    // collider (convex hull in world space)
    const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, yaw, 0))
    const hull = new Float32Array(pts.flatMap((p) => p))
    world.createCollider(
      RAPIER.ColliderDesc.convexHull(hull).setTranslation(site.x, 0, site.z).setRotation({ x: q.x, y: q.y, z: q.z, w: q.w }).setFriction(0.8),
      fixed,
    )
  }

  // ---------------- dynamic props
  const props = []
  const crateSkills = ['PyTorch', 'OpenCV', 'MediaPipe', 'TensorFlow', 'FastAPI', 'Docker', 'Swift', 'React', 'AWS', 'Python']
  const crateColors = ['#f472b6', '#22d3ee', '#a78bfa', '#4ade80', '#60a5fa', '#fbbf24']
  const crateGeo = new THREE.BoxGeometry(1.25, 1.25, 1.25)
  const crateTex = (label, color) => {
    const c = document.createElement('canvas')
    c.width = c.height = 256
    const g = c.getContext('2d')
    g.fillStyle = '#0b1028'
    g.fillRect(0, 0, 256, 256)
    g.strokeStyle = color
    g.lineWidth = 14
    g.strokeRect(10, 10, 236, 236)
    g.globalAlpha = 0.25
    g.beginPath()
    g.moveTo(10, 10)
    g.lineTo(246, 246)
    g.moveTo(246, 10)
    g.lineTo(10, 246)
    g.stroke()
    g.globalAlpha = 1
    g.fillStyle = '#f8fafc'
    g.font = '800 40px "Bricolage Grotesque", Inter, sans-serif'
    g.textAlign = 'center'
    g.textBaseline = 'middle'
    g.shadowColor = color
    g.shadowBlur = 16
    g.fillText(label, 128, 128)
    const t = new THREE.CanvasTexture(c)
    t.colorSpace = THREE.SRGBColorSpace
    t.anisotropy = 4
    return t
  }

  const addProp = (mesh, bodyDesc, colliderDesc, name, half) => {
    const body = world.createRigidBody(bodyDesc)
    world.createCollider(colliderDesc, body)
    scene.add(mesh)
    const t = body.translation()
    const r = body.rotation()
    props.push({ mesh, body, home: { t: { ...t }, r: { ...r } } })
    const v = new THREE.Vector3().setScalar(half)
    ctx.percepts?.push({ key: `prop-${props.length}`, name, type: 'prop', object: mesh, box: new THREE.Box3(v.clone().negate(), v) })
  }

  let skill = 0
  for (const site of PROP_SITES.crates) {
    const dir = polar(site.deg, 1)
    const yaw = Math.atan2(dir.x, dir.z)
    const right = new THREE.Vector3(Math.cos(yaw), 0, -Math.sin(yaw))
    const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, yaw, 0))
    const rows = [4, 3, 2, 1]
    rows.forEach((count, row) => {
      for (let i = 0; i < count; i++) {
        const off = (i - (count - 1) / 2) * 1.3
        const p = new THREE.Vector3(site.x, 0.63 + row * 1.26, site.z).addScaledVector(right, off)
        const label = crateSkills[skill % crateSkills.length]
        const color = crateColors[skill % crateColors.length]
        skill++
        const mesh = new THREE.Mesh(crateGeo, new THREE.MeshStandardMaterial({ map: crateTex(label, color), emissive: color, emissiveIntensity: 0.12, roughness: 0.5, metalness: 0.2 }))
        mesh.castShadow = mesh.receiveShadow = true
        addProp(
          mesh,
          RAPIER.RigidBodyDesc.dynamic().setTranslation(p.x, p.y, p.z).setRotation({ x: q.x, y: q.y, z: q.z, w: q.w }).setLinearDamping(0.1).setAngularDamping(0.3).setCanSleep(true),
          RAPIER.ColliderDesc.cuboid(0.625, 0.625, 0.625).setDensity(0.35).setFriction(0.7).setRestitution(0.15),
          `${label} crate`,
          0.625,
        )
      }
    })
  }

  const ballCols = ['#22d3ee', '#f472b6', '#a78bfa', '#4ade80', '#fbbf24']
  for (const site of PROP_SITES.balls) {
    ballCols.forEach((c, i) => {
      const a = (i / ballCols.length) * Math.PI * 2
      const r = 1 + (i % 2) * 0.4
      const mesh = new THREE.Group()
      const core = new THREE.Mesh(new THREE.IcosahedronGeometry(r, 2), new THREE.MeshPhysicalMaterial({ color: '#0f172a', metalness: 0.3, roughness: 0.2, clearcoat: 1, flatShading: true }))
      core.castShadow = true
      const band = new THREE.Mesh(new THREE.TorusGeometry(r * 1.002, 0.06, 6, 40), new THREE.MeshBasicMaterial({ color: glow(c, 2.6) }))
      const band2 = band.clone()
      band2.rotation.y = Math.PI / 2
      mesh.add(core, band, band2)
      addProp(
        mesh,
        RAPIER.RigidBodyDesc.dynamic().setTranslation(site.x + Math.cos(a) * 3, r + 0.1, site.z + Math.sin(a) * 3).setLinearDamping(0.25).setAngularDamping(0.4),
        RAPIER.ColliderDesc.ball(r).setDensity(0.12).setRestitution(0.7).setFriction(0.5),
        'Ball',
        r,
      )
    })
  }

  // ---------------- car body (kinematic character)
  const carBody = world.createRigidBody(RAPIER.RigidBodyDesc.kinematicPositionBased().setTranslation(0, CAR_Y, 14))
  const capQ = new THREE.Quaternion().setFromEuler(new THREE.Euler(Math.PI / 2, 0, 0))
  const carCollider = world.createCollider(
    RAPIER.ColliderDesc.capsule(CAR_HALF, CAR_RADIUS).setRotation({ x: capQ.x, y: capQ.y, z: capQ.z, w: capQ.w }),
    carBody,
  )
  const cc = world.createCharacterController(0.06)
  cc.setUp({ x: 0, y: 1, z: 0 })
  cc.setMaxSlopeClimbAngle(THREE.MathUtils.degToRad(42))
  cc.setMinSlopeSlideAngle(THREE.MathUtils.degToRad(50))
  cc.enableAutostep(0.45, 0.3, false)
  cc.enableSnapToGround(0.35)
  cc.setApplyImpulsesToDynamicBodies(true)
  cc.setCharacterMass(14)
  cc.setSlideEnabled(true)

  const ray = new RAPIER.Ray({ x: 0, y: 0, z: 0 }, { x: 0, y: -1, z: 0 })
  const probe = new RAPIER.Ray({ x: 0, y: 0, z: 0 }, { x: 0, y: 0, z: 1 })
  const _q = new THREE.Quaternion()
  const _e = new THREE.Euler(0, 0, 0, 'YXZ')

  /** What the last movement ran into, ignoring ground and ramp surfaces. */
  const sideContacts = () => {
    let hitStatic = 0
    let hitDynamic = 0
    let hit = null
    for (let i = 0; i < cc.numComputedCollisions(); i++) {
      const c = cc.computedCollision(i)
      const body = c?.collider?.parent()
      if (!body) continue
      const n = c.normal1
      if (Math.abs(n.y) > 0.6) continue
      if (body.isDynamic()) hitDynamic++
      else {
        hitStatic++
        hit ??= { x: c.witness1.x, y: c.witness1.y, z: c.witness1.z, nx: n.x, nz: n.z } // contact point and outward normal
      }
    }
    return { hitStatic, hitDynamic, hit }
  }

  const api = {
    world,
    props,
    carBody,
    carCollider,

    /** Move the car. Returns movement info (grounded, collisions, actual velocity). */
    moveCar(pos, heading, desired) {
      _q.setFromEuler(_e.set(0, heading, 0))
      carBody.setRotation({ x: _q.x, y: _q.y, z: _q.z, w: _q.w }, true)
      cc.computeColliderMovement(carCollider, desired, RAPIER.QueryFilterFlags.EXCLUDE_SENSORS)
      let touch = sideContacts()
      const want = Math.hypot(desired.x, desired.z)
      let mv = cc.computedMovement()
      if (want > 1e-3 && !touch.hitStatic && !touch.hitDynamic && Math.hypot(mv.x, mv.z) < want * 0.1) {
        // now and then the controller snags on the flat ground and returns no movement for one frame,
        // a visible stutter at speed: lift a hair and ask again (anything solid still blocks)
        cc.computeColliderMovement(carCollider, { x: desired.x, y: 0.01, z: desired.z }, RAPIER.QueryFilterFlags.EXCLUDE_SENSORS)
        touch = sideContacts()
        mv = cc.computedMovement()
      }
      const { hitStatic, hitDynamic, hit } = touch
      const t = carBody.translation()
      const next = { x: t.x + mv.x, y: t.y + mv.y, z: t.z + mv.z }
      carBody.setNextKinematicTranslation(next)
      pos.set(next.x, next.y - CAR_Y, next.z)
      return { grounded: cc.computedGrounded(), mv, hitStatic, hitDynamic, hit }
    },

    teleportCar(x, y, z) {
      carBody.setTranslation({ x, y: y + CAR_Y, z }, true)
      carBody.setNextKinematicTranslation({ x, y: y + CAR_Y, z })
    },

    /** Ground height below a world point (ignores the car and dynamic props). */
    groundAt(x, y, z, maxDist = 3) {
      ray.origin.x = x
      ray.origin.y = y
      ray.origin.z = z
      const hit = world.castRay(ray, maxDist, true, undefined, undefined, carCollider, undefined, (col) => !col.parent()?.isDynamic())
      return hit ? y - hit.timeOfImpact : null
    },

    /** Distance to the first surface along a unit direction, or null. Never hits the car. */
    range(origin, dx, dy, dz, maxDist) {
      Object.assign(probe.origin, { x: origin.x, y: origin.y, z: origin.z })
      Object.assign(probe.dir, { x: dx, y: dy, z: dz })
      const hit = world.castRay(probe, maxDist, true, undefined, undefined, carCollider)
      return hit ? { distance: hit.timeOfImpact, dynamic: !!hit.collider.parent()?.isDynamic() } : null
    },

    step(dt) {
      world.timestep = Math.min(dt, 1 / 30)
      world.step()
      for (const p of props) {
        const t = p.body.translation()
        if (t.y < -70) {
          p.body.setTranslation(p.home.t, true)
          p.body.setRotation(p.home.r, true)
          p.body.setLinvel({ x: 0, y: 0, z: 0 }, true)
          p.body.setAngvel({ x: 0, y: 0, z: 0 }, true)
          continue
        }
        const r = p.body.rotation()
        p.mesh.position.set(t.x, t.y, t.z)
        p.mesh.quaternion.set(r.x, r.y, r.z, r.w)
      }
    },

    resetProps() {
      for (const p of props) {
        p.body.setTranslation(p.home.t, true)
        p.body.setRotation(p.home.r, true)
        p.body.setLinvel({ x: 0, y: 0, z: 0 }, true)
        p.body.setAngvel({ x: 0, y: 0, z: 0 }, true)
      }
    },
  }
  return api
}
