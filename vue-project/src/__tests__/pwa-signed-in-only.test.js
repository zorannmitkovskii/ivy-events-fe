import { describe, it, expect, vi, afterEach } from 'vitest'
import { registerServiceWorkerWhenSignedIn } from '@/services/pwa'

/**
 * The service worker is for offline check-in, which is behind sign-in. A guest
 * on an invitation must not get it (IVA-16.3): it made their phone download
 * the app's whole precache list.
 */
function fakeRouter() {
  const hooks = []
  return { afterEach: (fn) => hooks.push(fn), navigate: () => hooks.forEach((fn) => fn()) }
}

afterEach(() => vi.unstubAllEnvs())

describe('registerServiceWorkerWhenSignedIn (production build)', () => {
  it('does not register for a guest, at start or while they browse', () => {
    vi.stubEnv('DEV', false)
    const register = vi.fn()
    const router = fakeRouter()
    registerServiceWorkerWhenSignedIn(router, () => false, {}, register)
    router.navigate()
    router.navigate()
    expect(register).not.toHaveBeenCalled()
  })

  it('registers at once for somebody already signed in, and only once', () => {
    vi.stubEnv('DEV', false)
    const register = vi.fn()
    const router = fakeRouter()
    const options = { onUpdateAvailable: () => {} }
    registerServiceWorkerWhenSignedIn(router, () => true, options, register)
    router.navigate()
    expect(register).toHaveBeenCalledTimes(1)
    expect(register).toHaveBeenCalledWith(options)
  })

  it('registers after sign-in without a page reload', () => {
    vi.stubEnv('DEV', false)
    const register = vi.fn()
    const router = fakeRouter()
    let signedIn = false
    registerServiceWorkerWhenSignedIn(router, () => signedIn, {}, register)
    expect(register).not.toHaveBeenCalled()
    signedIn = true
    router.navigate()
    router.navigate()
    expect(register).toHaveBeenCalledTimes(1)
  })
})

describe('registerServiceWorkerWhenSignedIn (dev server)', () => {
  it('always runs the stale-worker cleanup, signed in or not', () => {
    vi.stubEnv('DEV', true)
    const register = vi.fn()
    registerServiceWorkerWhenSignedIn(fakeRouter(), () => false, {}, register)
    expect(register).toHaveBeenCalledTimes(1)
  })
})
