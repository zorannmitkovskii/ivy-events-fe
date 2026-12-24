/**
 * A tab left open across a deploy (IVA-16.2).
 *
 * Every build renames its chunks. A tab opened before the deploy still holds
 * the old names, so its next lazy route asks the server for a file that is
 * gone, and the screen stays blank. The cure is a fresh index.html, which
 * names the new chunks: reload the page.
 *
 * Once, and no more: if the reload does not help (the server really is
 * broken, or the phone is offline), reloading again would only spin. The
 * guard is a timestamp in sessionStorage, so it holds across the reload itself
 * and is per tab.
 */
const KEY = 'ivy-chunk-reload-at'
/** No second automatic reload inside this window. */
const QUIET_MS = 10 * 60 * 1000

const CHUNK_ERROR = /Failed to fetch dynamically imported module|error loading dynamically imported module|Importing a module script failed|Unable to preload CSS|Loading chunk [\w-]+ failed|Loading CSS chunk/i

export function isChunkLoadError(err) {
  const message = err && (err.message || String(err))
  return !!message && CHUNK_ERROR.test(message)
}

/**
 * Reloads unless this tab already did so recently.
 * @returns true when a reload was started
 */
export function reloadOnce({ storage, reload, now = Date.now() } = {}) {
  let store = storage
  try {
    store = store || window.sessionStorage
    const last = Number(store.getItem(KEY)) || 0
    if (last && now - last < QUIET_MS) return false
    store.setItem(KEY, String(now))
  } catch {
    // No sessionStorage (private mode, blocked): without a guard there must be
    // no automatic reload at all, or nothing stops a loop.
    return false
  }
  // Offline, a reload replaces a half-working page with the browser's error.
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return false
  ;(reload || (() => window.location.reload()))()
  return true
}

export function installChunkReload(router, options = {}) {
  if (typeof window === 'undefined') return

  // Vite fires this when a preload of a lazy chunk (or its CSS) fails.
  window.addEventListener('vite:preloadError', (event) => {
    // Started a reload: keep Vite from also throwing into the page.
    if (reloadOnce(options)) event.preventDefault()
  })

  // And the router sees the rejected import() of a lazy route.
  router?.onError?.((err) => {
    if (isChunkLoadError(err)) reloadOnce(options)
  })
}
