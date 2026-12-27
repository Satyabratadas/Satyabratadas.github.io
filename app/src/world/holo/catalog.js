// Which projects have a hologram, and how to fetch each one. Kept tiny because it ships with the
// main page; the viewer and every demo are separate downloads that start when a visitor opens one.
export const HOLOGRAMS = {
  albie: { title: 'Albie', load: () => import('./albie.js') },
  pharmaguard: { title: 'PharmaGuard', load: () => import('./pharmaguard.js') },
  summariq: { title: 'SummarIQ', load: () => import('./summariq.js') },
  shipsight: { title: 'ShipSight AI', load: () => import('./shipsight.js') },
  juggleiq: { title: 'JuggleIQ', load: () => import('./juggleiq.js') },
  bend: { title: 'Bend With Us', load: () => import('./bend.js') },
}
