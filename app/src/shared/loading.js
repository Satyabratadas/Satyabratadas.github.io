/** Let the browser paint. Races a timer because background tabs never fire rAF. */
export const breathe = () =>
  new Promise((done) => {
    const t = setTimeout(done, 60)
    requestAnimationFrame(() => {
      clearTimeout(t)
      setTimeout(done)
    })
  })

/** Yields to the browser, but only once `budget` ms of work has piled up. */
export function timeSlicer(budget = 14) {
  let since = performance.now()
  return async () => {
    if (performance.now() - since < budget) return
    await breathe()
    since = performance.now()
  }
}

/**
 * One progress bar over several weighted stages that may run side by side.
 * It never moves backwards, and the text always names what is actually happening.
 */
export class LoadProgress {
  constructor({ bar, status, stages }) {
    this.bar = bar
    this.status = status
    this.stages = stages
    this.total = Object.values(stages).reduce((a, b) => a + b, 0)
    this.done = Object.fromEntries(Object.keys(stages).map((k) => [k, 0]))
    this.shown = 0
    const track = bar.parentElement
    track.setAttribute('role', 'progressbar')
    track.setAttribute('aria-label', 'Loading')
    track.setAttribute('aria-valuemin', '0')
    track.setAttribute('aria-valuemax', '100')
  }

  set(stage, fraction, text) {
    this.done[stage] = Math.max(this.done[stage], Math.min(1, fraction))
    const sum = Object.entries(this.stages).reduce((a, [k, w]) => a + w * this.done[k], 0)
    this.shown = Math.max(this.shown, sum / this.total)
    const pct = Math.round(this.shown * 100)
    this.bar.style.width = `${Math.max(3, pct)}%`
    this.bar.parentElement.setAttribute('aria-valuenow', String(pct))
    if (text) this.text = text
    if (this.text) this.status.textContent = `${this.text} ${pct}%`
  }
}

/** Counts a LoadingManager's downloads, including ones queued after others have finished. */
export function trackAssets(manager, onProgress) {
  let started = 0
  let ended = 0
  let release = null
  const failed = []
  const begin = manager.itemStart
  manager.itemStart = (url) => {
    started++
    begin(url)
  }
  manager.onProgress = () => {
    ended++
    onProgress(ended / Math.max(1, started))
  }
  manager.onError = (url) => failed.push(url)
  manager.onLoad = () => ended >= started && release?.()
  return {
    failed,
    /** Resolves when nothing is outstanding, or after `ms`: a slow image must not block entry. */
    settled(ms) {
      if (ended >= started) return Promise.resolve()
      return Promise.race([new Promise((r) => (release = r)), new Promise((r) => setTimeout(r, ms))])
    },
  }
}

/**
 * Compile every material in the background so the first frame does not freeze the page.
 * The render target must be bound first: Three.js builds different shader variants for
 * off-screen rendering, and without it the wrong ones would be compiled. Pass `world` when
 * `object` is only part of a scene, so it is compiled for that scene's lights.
 */
export async function compileScene(renderer, object, camera, target, { onProgress = () => {}, world = null } = {}) {
  const previous = renderer.getRenderTarget()
  renderer.setRenderTarget(target)
  const compiled = renderer.compileAsync(object, camera, world)
  renderer.setRenderTarget(previous)
  let finished = false
  // never let a driver that misreports readiness hold the door shut
  const ready = Promise.race([compiled, new Promise((r) => setTimeout(r, 12000))])
    .catch((err) => console.warn('Shader warm-up skipped', err))
    .then(() => (finished = true))
  const t0 = performance.now()
  while (!finished) {
    onProgress(1 - Math.exp(-(performance.now() - t0) / 1500))
    await Promise.race([ready, new Promise((r) => setTimeout(r, 120))])
  }
  onProgress(1)
}

/** Send textures to the GPU a few at a time instead of all inside the first frame. */
export async function uploadTextures(renderer, scene) {
  const textures = new Set()
  scene.traverse((o) => {
    for (const m of [].concat(o.material ?? [])) for (const v of Object.values(m)) if (v?.isTexture && v.image?.width) textures.add(v)
  })
  const pause = timeSlicer(10)
  for (const t of textures) {
    renderer.initTexture(t)
    await pause()
  }
}

/** Resolves when the GPU has finished everything sent so far, without blocking the page meanwhile. */
export async function gpuIdle(renderer, timeout = 20000) {
  const gl = renderer.getContext()
  const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0)
  if (!sync) return
  gl.flush()
  const end = performance.now() + timeout
  while (performance.now() < end && !gl.isContextLost() && gl.getSyncParameter(sync, gl.SYNC_STATUS) !== gl.SIGNALED) {
    await new Promise((r) => setTimeout(r, 4))
  }
  gl.deleteSync(sync)
}

/**
 * Draw the first frame while the loading screen is still up. Drivers finish building pipelines on
 * first use, which would otherwise freeze the page for the visitor's first moment in the world
 * (seconds, when WebGL runs on the CPU). `limit` caps the wait in ms; the GPU carries on regardless.
 */
export async function warmUp(renderer, composer, scene, camera, limit = 12000) {
  const end = performance.now() + limit
  renderer.setRenderTarget(composer.sceneTarget)
  renderer.render(scene, camera)
  renderer.setRenderTarget(null)
  await gpuIdle(renderer, limit)
  composer.render()
  await gpuIdle(renderer, end - performance.now())
}
