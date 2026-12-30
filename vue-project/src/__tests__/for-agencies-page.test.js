import { beforeEach, describe, expect, it, vi } from 'vitest'
import { mount, RouterLinkStub } from '@vue/test-utils'
import { createI18n } from 'vue-i18n'
import { existsSync } from 'node:fs'
import ForAgenciesPage from '@/pages/ForAgenciesPage.vue'
import mk from '@/i18n/locales/mk.json'
import en from '@/i18n/locales/en.json'
import sq from '@/i18n/locales/sq.json'

/** R30-08: one way to the agency workspace for each visitor, and nothing promised that is not there. */
const account = vi.hoisted(() => ({ signedIn: false, roles: [] }))
vi.mock('@/services/auth.service', () => ({ isAuthenticated: () => account.signedIn, hasRole: (role) => account.roles.includes(role) }))
vi.mock('@/router/landing', () => ({ worksInAnAgency: () => account.roles.some((role) => role.startsWith('AGENCY')) }))
vi.mock('vue-router', () => ({ useRoute: () => ({ params: { lang: 'mk' }, query: {} }) }))

const i18n = createI18n({ legacy: false, locale: 'mk', messages: { mk } })
const open = () => mount(ForAgenciesPage, { global: {
  plugins: [i18n], stubs: { SitePage: { template: '<main><slot /></main>' }, AgencyApplicationBanner: true, RouterLink: RouterLinkStub },
} })
const link = (wrapper, id) => wrapper.findAllComponents(RouterLinkStub).find((each) => each.attributes('data-testid') === id)

beforeEach(() => Object.assign(account, { signedIn: false, roles: [] }))

describe('the page for agencies', () => {
  it('sends a visitor to sign up with Agency picked, carrying nothing else', () => {
    const wrapper = open()
    expect(link(wrapper, 'agency-ask').props('to')).toEqual({ name: 'signup', params: { lang: 'mk' }, query: { type: 'agency' } })
    expect(link(wrapper, 'agency-terms').props('to')).toMatchObject({ name: 'contact', query: { topic: 'partnership' } })
    expect(link(wrapper, 'agency-open')).toBeUndefined()
  })

  it('opens the workspace for somebody who works in an agency', () => {
    Object.assign(account, { signedIn: true, roles: ['AGENCY_MEMBER'] })
    const wrapper = open()
    expect(link(wrapper, 'agency-open').props('to')).toBe('/mk/agency/dashboard')
    expect(link(wrapper, 'agency-ask')).toBeUndefined()
  })

  it('does not send a signed-in account to register again', () => {
    account.signedIn = true
    const wrapper = open()
    expect(link(wrapper, 'agency-ask')).toBeUndefined()
    expect(link(wrapper, 'agency-terms').exists()).toBe(true)
  })

  it('names no price, limit or payment afterwards in any language, and has its pictures', () => {
    for (const [lang, messages] of Object.entries({ mk, en, sq })) {
      expect(JSON.stringify(messages.forAgencies)).not.toMatch(/\d|postpaid|одложено|ден\.|free|бесплатн|falas/i)
      for (const file of ['agency', 'agency-phone']) expect(existsSync(`public/guides/${lang}/${file}.webp`)).toBe(true)
    }
  })
})
