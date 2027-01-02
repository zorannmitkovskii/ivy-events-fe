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
 *
 * When the page still does not come, the person is told and may try again
 * themselves (ST-01, LoadFailed.vue): never a blank screen. Trying again is
 * always a new document, because a browser remembers a failed import. Nothing
 * that is stored, a draft above all, is touched.
 */
import { shallowRef } from 'vue'

const KEY = 'ivy-chunk-reload-at'
/** No second automatic reload inside this window. */
const QUIET_MS = 10 * 60 * 1000

/** The address that did not open, for the message; '' while all is well. */
export const failedPage = shallowRef('')
/** Where the person is on the way to: that is what a reload has to open, not the page they left. */
let heading = ''

const here = () => window.location.pathname + window.location.search + window.location.hash

/** Opens the address as a new document, also when it is the one on screen. */
export function openAnew(address) {
  if (!address || address === here()) window.location.reload()
  else window.location.assign(address)
}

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
  // Offline, a reload replaces a half-working page with the browser's error.
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return false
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
  ;(reload || (() => openAnew(heading)))()
  return true
}

export function installChunkReload(router, options = {}) {
  if (typeof window === 'undefined') return

  // Vite fires this when a preload of a lazy chunk (or its CSS) fails.
  window.addEventListener('vite:preloadError', (event) => {
    // Started a reload: keep Vite from also throwing into the page.
    if (reloadOnce(options)) event.preventDefault()
  })

  router?.beforeEach?.((to) => { heading = to.fullPath })
  router?.afterEach?.((to, from, stopped) => {
    heading = ''
    if (!stopped) failedPage.value = ''
  })

  // And the router sees the rejected import() of a lazy route.
  router?.onError?.((err, to) => {
    heading = to?.fullPath || ''
    if (isChunkLoadError(err) && !reloadOnce(options)) failedPage.value = heading || here()
    heading = ''
  })
}

/** A part of the page itself did not come: the same as the page not coming. */
export function partDidNotLoad(err) {
  if (!isChunkLoadError(err)) return false
  if (!reloadOnce()) failedPage.value = here()
  return true
}
