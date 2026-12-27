// Walking from one 3D mode into the other is an ordinary page change: the first world is gone
// before the second one loads. This small note lets the next page know how the visitor arrived.

const KEY = 'sd_arrival'

/** Leave for another mode, once whatever covers the screen has had time to close. */
export function passTo(path, from) {
  try {
    sessionStorage.setItem(KEY, from)
  } catch {
    // blocked storage: the other side opens its normal way
  }
  window.location.assign(path)
}

/** Which mode the visitor stepped out of, if any. It is only true once. */
export function arrivedFrom() {
  try {
    const from = sessionStorage.getItem(KEY)
    sessionStorage.removeItem(KEY)
    return from === 'quest' || from === 'world' ? from : null
  } catch {
    return null
  }
}

/** Going back in the browser can bring a page back exactly as it was left: open it up again. */
export function onReturn(fn) {
  window.addEventListener('pageshow', (e) => e.persisted && fn())
}
