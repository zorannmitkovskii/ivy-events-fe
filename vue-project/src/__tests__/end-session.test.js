import 'fake-indexeddb/auto'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { AxiosError } from 'axios'

/**
 * One way to end a session (IVA-14.2). Signing out and being signed out by an
 * expired session must leave the browser in the same state, or the next
 * account on it inherits the previous one's event.
 */

vi.mock('@/services/env', () => ({
  getRuntimeEnv: () => ({ APP_ENV: 'local', VITE_KEYCLOAK_URL: 'http://kc.test', VITE_KEYCLOAK_REALM: 'event-app', VITE_KEYCLOAK_CLIENT_ID: 'eventFE' }),
  detectDefaultEnvFromLocation: () => 'local',
  computeKeycloakBaseUrl: () => 'http://kc.test',
  platformRootOf: () => null,
  siteDomainOf: () => null,
}))
vi.mock('@/services/baseUrl', () => ({ baseUrl: 'http://api.test' }))

const { endSession, claimCheckInQueueFor, unsentCheckInCount, CHECKIN_OWNER_KEY } = await import('@/services/session')
const { logout } = await import('@/services/auth.service')
const { checkinQueue } = await import('@/services/checkinQueue')
const { onboardingStore, setEventId } = await import('@/store/onboarding.store')
const apiClient = (await import('@/services/api')).default

function jwt(claims) {
  return `h.${btoa(JSON.stringify(claims))}.s`
}

function signIn(sub = 'user-1') {
  localStorage.setItem('access_token', jwt({ sub, exp: Math.floor(Date.now() / 1000) - 10 }))
  localStorage.setItem('refresh_token', 'refresh')
  localStorage.setItem('id_token', 'id')
  localStorage.setItem('onboarding_owner_v1', sub)
  localStorage.setItem('ivy_vendor_signup', '{"step":2}')
  sessionStorage.setItem('cpay:lastOrderRef', 'ORD-1')
  setEventId('event-of-' + sub)
}

/** What must be gone after any end of session. */
function leftovers() {
  return {
    access: localStorage.getItem('access_token'),
    refresh: localStorage.getItem('refresh_token'),
    id: localStorage.getItem('id_token'),
    onboarding: localStorage.getItem('onboarding_state_v1'),
    owner: localStorage.getItem('onboarding_owner_v1'),
    vendorSignup: localStorage.getItem('ivy_vendor_signup'),
    session: sessionStorage.length,
    selectedEvent: onboardingStore.eventId,
  }
}

const CLEAN = { access: null, refresh: null, id: null, onboarding: null, owner: null, vendorSignup: null, session: 0, selectedEvent: '' }

const fetchMock = vi.fn()
let location

beforeEach(async () => {
  localStorage.clear()
  sessionStorage.clear()
  await checkinQueue.clearAll()
  fetchMock.mockReset()
  vi.stubGlobal('fetch', fetchMock)
  location = { href: 'http://localhost/sq/dashboard', pathname: '/sq/dashboard', hostname: 'localhost' }
  vi.stubGlobal('location', location)
})

afterEach(() => {
  vi.unstubAllGlobals()
  apiClient.defaults.adapter = undefined
  document.querySelectorAll('iframe').forEach((f) => f.remove())
})

describe('the two ways a session ends clear the same things', () => {
  it('manual sign-out', async () => {
    signIn()
    await logout()
    expect(leftovers()).toEqual(CLEAN)
  })

  it('clears at once, for callers that do not wait', () => {
    signIn()
    logout()
    expect(leftovers()).toEqual(CLEAN)
  })

  it('session expiry in api.js', async () => {
    signIn()
    fetchMock.mockResolvedValueOnce({ ok: false, status: 400, json: async () => ({ error: 'invalid_grant' }) })
    apiClient.defaults.adapter = vi.fn(async (config) => {
      const response = { status: 401, statusText: 'Unauthorized', data: {}, headers: {}, config }
      throw new AxiosError('Unauthorized', AxiosError.ERR_BAD_REQUEST, config, null, response)
    })

    apiClient.get('/events')
    await vi.waitFor(() => expect(location.href).toBe('/sq/auth/login'))

    expect(leftovers()).toEqual(CLEAN)
  })

  it('only a manual sign-out calls Keycloak to end the session there', async () => {
    signIn()
    await endSession({ reason: 'expired' })
    expect(document.querySelector('iframe')).toBeNull()

    signIn()
    await endSession({ reason: 'logout' })
    expect(document.querySelector('iframe')?.src).toContain('/protocol/openid-connect/logout?id_token_hint=id')
  })
})

describe('the check-in device', () => {
  it('is wiped when nothing is waiting to be sent', async () => {
    signIn()
    await checkinQueue.saveRoster('e1', [{ id: 'g1', name: 'Ана' }])

    await endSession()

    expect(await checkinQueue.roster('e1')).toBeNull()
    expect(localStorage.getItem(CHECKIN_OWNER_KEY)).toBeNull()
  })

  it('keeps unsent arrivals, drops the guest list, and remembers whose they are', async () => {
    signIn('staff-1')
    await checkinQueue.saveRoster('e1', [{ id: 'g1', name: 'Ана' }])
    await checkinQueue.enqueue('e1', { guestId: 'g1', arrivedCount: 2 })

    await endSession({ reason: 'expired' })

    expect(await unsentCheckInCount()).toBe(1)
    expect(await checkinQueue.pending('e1')).toHaveLength(1)
    expect(await checkinQueue.roster('e1')).toBeNull()
    expect(localStorage.getItem(CHECKIN_OWNER_KEY)).toBe('staff-1')
  })

  it('counts an arrival the server refused as unsent too', async () => {
    signIn('staff-1')
    const action = await checkinQueue.enqueue('e1', { guestId: 'g1' })
    await checkinQueue.markFailed(action.clientActionId, 'refused')

    await logout()

    expect(await unsentCheckInCount()).toBe(1)
  })

  it('gives them back to the same person', async () => {
    signIn('staff-1')
    await checkinQueue.enqueue('e1', { guestId: 'g1' })
    await endSession()

    expect(await claimCheckInQueueFor('staff-1')).toBe(false)
    expect(await checkinQueue.pending('e1')).toHaveLength(1)
    expect(localStorage.getItem(CHECKIN_OWNER_KEY)).toBeNull()
  })

  it('deletes them when another account signs in', async () => {
    signIn('staff-1')
    await checkinQueue.enqueue('e1', { guestId: 'g1' })
    await endSession()

    expect(await claimCheckInQueueFor('somebody-else')).toBe(true)
    expect(await unsentCheckInCount()).toBe(0)
  })
})
