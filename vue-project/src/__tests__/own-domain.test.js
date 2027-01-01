import { afterEach, describe, expect, it, vi } from 'vitest'

function at(hostname) {
  vi.stubGlobal('location', { hostname, protocol: 'https:', origin: `https://${hostname}` })
}
async function fresh(path) {
  vi.resetModules()
  return import(path)
}
afterEach(() => vi.unstubAllGlobals())

describe('a domain of somebody\'s own (AG-115)', () => {
  it.each([['agencija.mk', 'agencija.mk'], ['www.bela-events.com', 'www.bela-events.com'], ['ivyevents.mk', ''], ['bela.ivyevents.mk', ''],
    ['a.b.ivyevents.mk', ''], ['x.test.ivyevents.mk', ''], ['localhost', ''], ['192.168.1.4', ''], ['134.209.235.144', '']])('%s → %s', async (host, own) => {
    at(host)
    const { ownDomain } = await fresh('/src/services/vendorHost.js')
    expect(ownDomain()).toBe(own)
  })

  it('reads its data from the platform', async () => {
    at('agencija.mk')
    window.__ENV__ = { APP_ENV: 'prod' }
    expect((await fresh('/src/services/baseUrl.js')).baseUrl).toBe('https://api.ivyevents.mk')
    delete window.__ENV__
  })
})
