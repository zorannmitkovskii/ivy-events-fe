import { describe, it, expect, vi, beforeEach } from 'vitest'
import { failedPage, installChunkReload, isChunkLoadError, reloadOnce } from '@/utils/chunkReload'

function memoryStorage() {
  const map = new Map()
  return { getItem: (k) => (map.has(k) ? map.get(k) : null), setItem: (k, v) => map.set(k, String(v)) }
}

describe('reload once after a deploy removed a chunk (IVA-16.2)', () => {
  let storage
  let reload
  beforeEach(() => {
    failedPage.value = ''
    storage = memoryStorage()
    reload = vi.fn()
  })

  it('recognises a failed lazy import and nothing else', () => {
    expect(isChunkLoadError(new TypeError('Failed to fetch dynamically imported module: https://x/assets/A-1.js'))).toBe(true)
    expect(isChunkLoadError(new Error('Unable to preload CSS for /assets/A-1.css'))).toBe(true)
    expect(isChunkLoadError(new Error('Request failed with status code 500'))).toBe(false)
    expect(isChunkLoadError(null)).toBe(false)
  })

  it('reloads the first time and not again right after: no loop', () => {
    expect(reloadOnce({ storage, reload, now: 1_000 })).toBe(true)
    expect(reloadOnce({ storage, reload, now: 5_000 })).toBe(false)
    expect(reload).toHaveBeenCalledTimes(1)
  })

  it('may reload again much later (the next deploy)', () => {
    reloadOnce({ storage, reload, now: 1_000 })
    expect(reloadOnce({ storage, reload, now: 1_000 + 11 * 60 * 1000 })).toBe(true)
    expect(reload).toHaveBeenCalledTimes(2)
  })

  it('does not reload when the guard cannot be stored', () => {
    const broken = { getItem: () => { throw new Error('blocked') }, setItem: () => {} }
    expect(reloadOnce({ storage: broken, reload })).toBe(false)
    expect(reload).not.toHaveBeenCalled()
  })

  it('reacts to vite:preloadError and to a router chunk error', () => {
    let onError
    const router = { onError: (fn) => { onError = fn } }
    installChunkReload(router, { storage, reload })

    const event = new Event('vite:preloadError', { cancelable: true })
    window.dispatchEvent(event)
    expect(reload).toHaveBeenCalledTimes(1)
    expect(event.defaultPrevented).toBe(true)

    // Same tab, moments later: the router error must not reload a second time.
    onError(new TypeError('Failed to fetch dynamically imported module: /assets/B.js'))
    expect(reload).toHaveBeenCalledTimes(1)
  })

  it('ignores router errors that are not about chunks', () => {
    let onError
    installChunkReload({ onError: (fn) => { onError = fn } }, { storage, reload })
    onError(new Error('Navigation aborted'))
    expect(reload).not.toHaveBeenCalled()
  })

  it('names the page that did not open when a reload no longer helps, until another opens (ST-01)', () => {
    let onError, after
    installChunkReload({ onError: (fn) => { onError = fn }, afterEach: (fn) => { after = fn } }, { storage, reload })
    const lost = new TypeError('Failed to fetch dynamically imported module: /assets/B.js')
    onError(lost, { fullPath: '/mk/invitations/garden-gate' })
    expect(failedPage.value).toBe('')
    onError(lost, { fullPath: '/mk/invitations/garden-gate' })
    expect(reload).toHaveBeenCalledTimes(1)
    expect(failedPage.value).toBe('/mk/invitations/garden-gate')
    after({}, {}, new Error('aborted'))
    expect(failedPage.value).not.toBe('')
    after({}, {})
    expect(failedPage.value).toBe('')
  })
})
