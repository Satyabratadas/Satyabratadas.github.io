/** Full-screen message with a way out. Used when 3D cannot run, or stops running. */
export function showFallback({ title, text, retry = false }) {
  if (document.querySelector('#fallback')) return
  const el = document.createElement('section')
  el.id = 'fallback'
  el.setAttribute('role', 'alertdialog')
  el.setAttribute('aria-labelledby', 'fallback-title')
  el.innerHTML = `
    <div>
      <h2 id="fallback-title">${title}</h2>
      <p>${text}</p>
      <div class="fallback-actions">
        ${retry ? '<button type="button">Reload this page</button>' : ''}
        <a href="/">Open the classic portfolio</a>
      </div>
    </div>`
  el.querySelector('button')?.addEventListener('click', () => location.reload())
  document.body.append(el)
  el.querySelector('button, a').focus()
}

export function hideFallback() {
  document.querySelector('#fallback')?.remove()
}

/** Create the renderer, or explain why there is none. */
export function createRenderer(THREE, canvas) {
  try {
    const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' })
    if (!renderer.getContext()) throw new Error('no context')
    return renderer
  } catch (cause) {
    showFallback({
      title: 'This browser can’t run the 3D version',
      text: 'It needs WebGL 2, which is off or unsupported here. Everything in it is also on the classic portfolio.',
    })
    throw new Error('WebGL unavailable', { cause })
  }
}

/** Survive the GPU process going away (sleep, driver reset, too many tabs). */
export function guardContext(canvas, { onLost, onRestored }) {
  let timer = 0
  canvas.addEventListener('webglcontextlost', (e) => {
    e.preventDefault()
    onLost()
    timer = setTimeout(
      () => showFallback({ title: 'The graphics driver stopped', text: 'Your device closed the 3D view, often to free memory. Reloading usually fixes it.', retry: true }),
      2500,
    )
  })
  canvas.addEventListener('webglcontextrestored', () => {
    clearTimeout(timer)
    hideFallback()
    onRestored()
  })
}
