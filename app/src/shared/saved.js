// The part of the help card that says what this browser remembers, with two ways to act on it.

/**
 * `summary()` returns the text, or '' when there is nothing to remember. `finished()` tells whether
 * the ending can be watched again. Starting over takes a second click, so it never happens by accident.
 */
export function mountSaved(root, { summary, finished, replay, reset }) {
  root.innerHTML = `
    <p></p>
    <div>
      <button type="button" data-saved="replay">Watch the ending again</button>
      <button type="button" data-saved="reset">Start over</button>
    </div>`
  const text = root.querySelector('p')
  const [again, clear] = root.querySelectorAll('button')
  let sure = false
  const ask = (on) => {
    sure = on
    clear.textContent = on ? 'Forget it all and reload?' : 'Start over'
    clear.classList.toggle('sure', on)
  }
  again.addEventListener('click', replay)
  clear.addEventListener('click', () => (sure ? reset() : ask(true)))
  clear.addEventListener('blur', () => ask(false))
  return function refresh() {
    text.textContent = summary()
    root.hidden = !text.textContent
    again.hidden = !finished()
    ask(false)
  }
}
