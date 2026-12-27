// Recorded by the project itself: https://github.com/builtbyd3v/Albie (MIT), run 9fc1dd22,
// folder demo/fallback/cifar10-9fc1dd22. Values are copied, not re-measured or smoothed.

/** Rows of graph.json that hold weights or change the shape, in order. */
export const LAYERS = [
  { name: 'Input image', type: 'input', shape: [3, 32, 32], params: 0 },
  { name: 'Conv block 1', type: 'conv', shape: [32, 16, 16], params: 896 + 64 },
  { name: 'Conv block 2', type: 'conv', shape: [64, 8, 8], params: 18496 + 128 },
  { name: 'Conv block 3', type: 'conv', shape: [128, 4, 4], params: 73856 + 256 },
  { name: 'Dense layer', type: 'linear', shape: [128], params: 262272 },
  { name: 'Output classes', type: 'linear', shape: [10], params: 1290 },
]
export const TOTAL_PARAMS = LAYERS.reduce((sum, l) => sum + l.params, 0)

/** One row per epoch from events.jsonl: training accuracy, validation accuracy, validation loss. */
export const EPOCHS = [
  [0.3397, 0.459, 1.5365], [0.4623, 0.52, 1.4463], [0.5344, 0.489, 1.4704], [0.5731, 0.581, 1.2414],
  [0.6011, 0.562, 1.3236], [0.6363, 0.596, 1.2364], [0.6697, 0.606, 1.2179], [0.7, 0.585, 1.2814],
  [0.7254, 0.55, 1.3775], [0.7553, 0.581, 1.3204], [0.7946, 0.559, 1.3574], [0.8396, 0.544, 1.5772],
  [0.8543, 0.501, 1.7758], [0.8911, 0.534, 1.6446], [0.9229, 0.547, 1.6279], [0.9499, 0.527, 1.9056],
  [0.9669, 0.552, 1.8343], [0.9883, 0.537, 1.8968], [0.9854, 0.553, 1.9373], [0.9981, 0.562, 1.9233],
].map(([train, val, valLoss], i) => ({ epoch: i + 1, train, val, valLoss }))

/** Epochs where the run's overfitting alert fired (ml.overfit_alert events). */
export const ALERTS = [9, 12]

export const best = EPOCHS.reduce((a, b) => (b.val > a.val ? b : a))

export const CLASSES = ['airplane', 'automobile', 'bird', 'cat', 'deer', 'dog', 'frog', 'horse', 'ship', 'truck']

/** confusion.json after the last epoch: rows are the true class, columns the prediction. */
export const CONFUSION = [
  [56, 9, 5, 4, 6, 2, 2, 5, 10, 8],
  [4, 57, 2, 0, 1, 3, 1, 2, 3, 12],
  [13, 4, 36, 6, 13, 13, 3, 6, 1, 3],
  [8, 5, 3, 30, 18, 23, 6, 2, 5, 3],
  [1, 0, 7, 3, 63, 5, 4, 6, 1, 1],
  [0, 5, 6, 10, 6, 42, 1, 4, 3, 7],
  [2, 1, 6, 7, 12, 8, 69, 5, 1, 1],
  [3, 1, 1, 5, 17, 9, 1, 59, 1, 6],
  [11, 5, 0, 3, 2, 3, 1, 3, 75, 4],
  [4, 14, 2, 2, 5, 2, 3, 3, 0, 75],
]

export function classSummary(i) {
  const row = CONFUSION[i]
  const total = row.reduce((a, b) => a + b, 0)
  let worst = i === 0 ? 1 : 0
  row.forEach((n, j) => {
    if (j !== i && n > row[worst]) worst = j
  })
  return { name: CLASSES[i], total, right: row[i], worst: CLASSES[worst], worstCount: row[worst] }
}

export function epochText(e) {
  const pct = (v) => `${(v * 100).toFixed(1)}%`
  const note =
    e.epoch === best.epoch
      ? ' Best validation result of the run.'
      : ALERTS.includes(e.epoch)
        ? ' Overfitting alert: validation loss rose twice in a row while training loss fell.'
        : e.epoch === EPOCHS.length
          ? ' It has nearly memorised its 10,000 training images, but new images did not get easier.'
          : ''
  return `Epoch ${e.epoch} of ${EPOCHS.length}: ${pct(e.train)} on training images, ${pct(e.val)} on new ones.${note}`
}
