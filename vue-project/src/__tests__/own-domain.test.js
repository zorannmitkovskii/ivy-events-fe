import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { createI18n } from 'vue-i18n'
import en from '@/i18n/locales/en.json'

const site = vi.hoisted(() => ({ domain: vi.fn(), claimDomain: vi.fn(), checkDomain: vi.fn(), releaseDomain: vi.fn() }))
vi.mock('@/services/agencySite.service', () => ({ agencySiteService: site }))
const confirm = vi.hoisted(() => vi.fn())
vi.mock('@/composables/useConfirm', () => ({ confirmDialog: confirm }))

import SiteDomain from '@/components/agency/site-editor/SiteDomain.vue'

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

describe('the steps to a domain', () => {
  const i18n = createI18n({ legacy: false, locale: 'en', messages: { en } })
  const by = (wrapper, id) => wrapper.find(`[data-testid="${id}"]`)
  const none = { allowed: true, domain: null, status: 'NONE' }
  const asked = { allowed: true, domain: 'agencija.mk', status: 'PENDING_VERIFICATION', recordName: '_ivy-verify.agencija.mk', recordValue: 'abc123', problem: null, checkedAt: null }
  const open = async () => {
    const wrapper = mount(SiteDomain, { props: { host: 'bela.ivyevents.mk' }, global: { plugins: [i18n] } })
    await flushPromises()
    return wrapper
  }
  beforeEach(() => vi.resetAllMocks())

  it('shows the record to add, then where to point it, then that it works', async () => {
    site.domain.mockResolvedValue(none)
    site.claimDomain.mockResolvedValue(asked)
    const wrapper = await open()
    await by(wrapper, 'domain-name').setValue(' agencija.mk ')
    await wrapper.find('form').trigger('submit')
    await flushPromises()
    expect(site.claimDomain).toHaveBeenCalledWith('agencija.mk')
    expect(wrapper.text()).toContain('_ivy-verify.agencija.mk')
    expect(by(wrapper, 'domain-owner').text()).toContain('Nothing is shown')

    site.checkDomain.mockResolvedValueOnce({ ...asked, status: 'VERIFIED', problem: 'No certificate yet.' }).mockResolvedValueOnce({ ...asked, status: 'ACTIVE' })
    await by(wrapper, 'domain-check').trigger('click')
    await flushPromises()
    expect(wrapper.text()).toContain('CNAME')
    expect(by(wrapper, 'domain-problem').text()).toBe('No certificate yet.')
    await by(wrapper, 'domain-check').trigger('click')
    await flushPromises()
    expect(by(wrapper, 'domain-secure').classes()).toContain('ok')
    expect(wrapper.text()).not.toContain('CNAME')
  })

  it('is turned off only when that is confirmed, and says when the plan does not include it', async () => {
    site.domain.mockResolvedValue({ ...asked, allowed: false })
    confirm.mockResolvedValueOnce(false).mockResolvedValueOnce(true)
    site.releaseDomain.mockResolvedValue({ ...none, allowed: false })
    const wrapper = await open()
    expect(by(wrapper, 'domain-check').exists()).toBe(false)
    await by(wrapper, 'domain-release').trigger('click')
    await flushPromises()
    expect(site.releaseDomain).not.toHaveBeenCalled()
    await by(wrapper, 'domain-release').trigger('click')
    await flushPromises()
    expect(by(wrapper, 'domain-locked').exists()).toBe(true)
    expect(wrapper.find('form').exists()).toBe(false)
  })
})
