import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'

/** The address bar keeps `eva-i-pavle.ivyevents.mk` while the ordinary invitation page draws the invitation. */

let viaHost = true
vi.mock('@/services/vendorHost', () => ({
  resolveVendorHost: () => ({ viaHost }),
  platformDomain: () => 'ivyevents.mk',
}))

const { rememberEntry, pathForGuest, rememberInvitation, showShortAddress } = await import('@/services/siteAddress')
const { safeAddressUrl, safeGuestUrl } = await import('@/utils/publishOutcome')

const PATH = '/mk/invitations/persian-wedding'
const bar = () => window.location.pathname + window.location.search
const root = (query = {}) => ({ params: { lang: 'mk' }, query, redirectedFrom: { path: '/' } })

beforeEach(() => {
  viaHost = true
  window.history.replaceState({ current: PATH }, '', `${PATH}?eventId=1`)
})
afterEach(() => window.history.replaceState(null, '', '/'))

describe('the address bar', () => {
  it('shows the address alone, and keeps the router\'s own state', () => {
    rememberEntry(root())
    rememberInvitation(`${PATH}?eventId=1`)
    showShortAddress({ fullPath: `${PATH}?eventId=1` })
    expect(bar()).toBe('/')
    expect(window.history.state).toEqual({ current: PATH })
  })

  it('keeps a guest\'s language and code', () => {
    rememberEntry({ params: { lang: 'sq' }, query: { g: 'abc' } })
    expect(pathForGuest(PATH)).toBe('/sq/invitations/persian-wedding')
    rememberInvitation('/sq/invitations/persian-wedding?eventId=1&g=abc')
    showShortAddress({ fullPath: '/sq/invitations/persian-wedding?eventId=1&g=abc' })
    expect(bar()).toBe('/sq?g=abc')
  })

  it('without a language in the link the invitation opens in its own', () => {
    rememberEntry(root())
    expect(pathForGuest('/sq/invitations/persian-wedding')).toBe('/sq/invitations/persian-wedding')
  })

  it('follows the guest into another language, and back', () => {
    rememberEntry(root())
    rememberInvitation(`${PATH}?eventId=1`)
    showShortAddress({ fullPath: '/en/invitations/persian-wedding?eventId=1' })
    expect(bar()).toBe('/en')
    showShortAddress({ fullPath: `${PATH}?eventId=1` })
    expect(bar()).toBe('/')
  })

  it('leaves every other page and the platform itself alone', () => {
    rememberEntry(root())
    rememberInvitation(`${PATH}?eventId=1`)
    showShortAddress({ fullPath: '/mk/rsvp/success' })
    expect(bar()).toBe(`${PATH}?eventId=1`)
    viaHost = false
    showShortAddress({ fullPath: `${PATH}?eventId=1` })
    expect(bar()).toBe(`${PATH}?eventId=1`)
  })
})

describe('the link after paying', () => {
  it('takes one label under the platform domain and nothing else', () => {
    expect(safeAddressUrl('https://eva-i-pavle.ivyevents.mk/')).toBe('https://eva-i-pavle.ivyevents.mk/')
    for (const bad of ['http://eva.ivyevents.mk/', 'https://ivyevents.mk/', 'https://a.b.ivyevents.mk/',
      'https://eva.ivyevents.mk.evil.com/', 'https://evilivyevents.mk/', 'https://eva.ivyevents.mk/mk',
      'https://eva.ivyevents.mk/?edit=true', 'https://u@eva.ivyevents.mk/', 'https://eva.ivyevents.mk:8443/',
      'javascript:alert(1)', '', null]) {
      expect(safeAddressUrl(bad)).toBe('')
    }
    expect(safeGuestUrl(`https://ivyevents.mk${PATH}?eventId=1`, '1')).toBe(`https://ivyevents.mk${PATH}?eventId=1`)
  })
})
