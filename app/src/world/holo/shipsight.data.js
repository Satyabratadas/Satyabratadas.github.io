// Settings and recorded results from https://github.com/Satyabratadas/Ship_Detection_Using_Satellite_Images:
// detect_ships_in_scene() in test.ipynb, results_reports/training_results_isomap.csv,
// results_reports/test_results_pca.csv (row RF_pca) and test_results_isomap.csv (row RF_isomap).
export const PATCH = 80 // pixels
export const STRIDE = 40
export const PIPELINE = { values: PATCH * PATCH * 3, neighbours: 5, components: 10, trees: 100, depth: 20 }
/** Random forest with PCA, the most accurate of the 12 combinations. */
export const TEST = { patches: 800, accuracy: 0.96875 }
TEST.right = Math.round(TEST.patches * TEST.accuracy)
/** Random forest with Isomap, the model that scans whole scenes, on the same patches. */
export const SCANNER = { accuracy: 0.9425, right: Math.round(TEST.patches * 0.9425) }

/** The drawn sea for this demo, in pixels. Ships are placed by hand; nothing here is model output. */
export const SCENE = { w: 960, h: 560 }
export const SHIPS = [
  { x: 150, y: 130, len: 92, rot: 0.5 },
  { x: 402, y: 236, len: 74, rot: -0.35 },
  { x: 700, y: 118, len: 96, rot: 1.15 },
  { x: 252, y: 430, len: 68, rot: -0.9 },
  { x: 612, y: 408, len: 88, rot: 0.15 },
  { x: 842, y: 330, len: 72, rot: -1.25 },
]

/** Top-left corners in scan order, exactly as the project's two nested range() loops visit them. */
export function windows({ w, h } = SCENE, patch = PATCH, stride = STRIDE) {
  const out = []
  for (let y = 0; y < h - patch; y += stride) for (let x = 0; x < w - patch; x += stride) out.push([x, y])
  return out
}

/** True when the patch at (x, y) contains the ship's centre: the hand-made rule for this drawing. */
export const covers = ([x, y], ship, patch = PATCH) => ship.x >= x && ship.x < x + patch && ship.y >= y && ship.y < y + patch

/** Axis-aligned box around a ship lying at an angle. */
export function boxOf({ x, y, len, rot }) {
  const beam = len * 0.26
  const w = Math.abs(Math.cos(rot)) * len + Math.abs(Math.sin(rot)) * beam + 12
  const h = Math.abs(Math.sin(rot)) * len + Math.abs(Math.cos(rot)) * beam + 12
  return { x, y, w, h }
}
