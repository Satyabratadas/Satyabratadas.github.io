// PharmaGuard's own synthetic demo network (Arizona region) and the plan its solver proposed for it:
// https://github.com/AIForge10/PharmaGuard (Apache-2.0), data/seed/ and plan TP-59b1babc in
// static/command-map/src/fixtures/demo-snapshot.json. The hospitals are fictional.

export const DRUG = 'IV saline 0.9%, 1 litre bags'
export const SAFETY_DAYS = 3 // PG-TR §2.1
export const HORIZON = 7

export const HOSPITALS = [
  { id: 'H1', name: 'Northside General', beds: 420, x: -6, z: -4, stock: 120, use: 80 },
  { id: 'H2', name: 'Riverside Medical Center', beds: 310, x: 6, z: -5, stock: 90, use: 60 },
  { id: 'H3', name: 'Lakeview Community Hospital', beds: 260, x: -3, z: 6, stock: 900, use: 70 },
  { id: 'H4', name: 'Hillcrest Regional', beds: 380, x: 9, z: 5, stock: 1400, use: 100 },
  { id: 'H5', name: "Eastbrook Children's Hospital", beds: 150, x: 1, z: -10, stock: 260, use: 40 },
]

export const PLAN = [
  { from: 'H4', to: 'H1', units: 444, cases: 37, hours: 3, vehicle: 'temperature-controlled van' },
  { from: 'H3', to: 'H2', units: 276, cases: 23, hours: 2.5, vehicle: 'temperature-controlled van' },
  { from: 'H4', to: 'H2', units: 60, cases: 5, hours: 4, vehicle: 'temperature-controlled van', changed: true },
  { from: 'H3', to: 'H5', units: 24, cases: 2, hours: 2, vehicle: 'standard courier' },
]

/** PG-CC §3.2, the rule behind the one route that had to change vehicle. */
export const COURIER_LIMIT_HOURS = 2

/** Bags left on a given day. Every trip in the plan arrives within hours, so it counts from day 0. */
export function unitsOn(h, day, withPlan) {
  let units = h.stock
  if (withPlan) for (const leg of PLAN) units += leg.to === h.id ? leg.units : leg.from === h.id ? -leg.units : 0
  return Math.max(0, units - h.use * day)
}

export const daysLeft = (h, day, withPlan) => unitsOn(h, day, withPlan) / h.use

/** The app's colour rule: red below the 3-day safety stock, amber under 6 days, green above. */
export const status = (days) => (days < SAFETY_DAYS ? 'red' : days < 6 ? 'amber' : 'green')

export const emptyOn = (day, withPlan) => HOSPITALS.filter((h) => unitsOn(h, day, withPlan) === 0)

export function dayText(day, withPlan) {
  const out = emptyOn(day, withPlan)
  const low = HOSPITALS.filter((h) => !out.includes(h) && daysLeft(h, day, withPlan) < SAFETY_DAYS)
  const names = (list) => list.map((h) => h.name).join(' and ')
  if (out.length > 2) return `Day ${day}: ${out.length} of ${HOSPITALS.length} hospitals have run out.`
  if (out.length) return `Day ${day}: ${names(out)} ${out.length > 1 ? 'have' : 'has'} run out.`
  if (low.length > 2) return `Day ${day}: nobody has run out, but ${low.length} hospitals are under the ${SAFETY_DAYS}-day safety stock.`
  if (low.length) return `Day ${day}: ${names(low)} ${low.length > 1 ? 'are' : 'is'} below the ${SAFETY_DAYS}-day safety stock.`
  return `Day ${day}: every hospital is at or above the ${SAFETY_DAYS}-day safety stock.`
}
