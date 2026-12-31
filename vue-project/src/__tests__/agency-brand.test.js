import { beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { createI18n } from 'vue-i18n'
import en from '@/i18n/locales/en.json'

const crm = vi.hoisted(() => ({ branding: vi.fn(), saveBranding: vi.fn(), uploadLogo: vi.fn() }))
vi.mock('@/services/crm.service', () => ({ crmService: crm }))
const role = vi.hoisted(() => ({ owner: true }))
vi.mock('@/composables/useAgencyRole', async () => {
  const { computed } = await import('vue')
  return { useAgencyRole: () => ({ isOwner: computed(() => role.owner) }) }
})

import AgencyBrandForm from '@/components/agency/AgencyBrandForm.vue'

const LOOK = { senderName: 'Ivena', logoKey: 'uploads/a/logo.png', logoUrl: 'https://x/logo.png', primaryColor: '#1f3d2b', accentColor: '#b08d57', surfaceColor: '#ffffff', textColor: '#222222', allowed: true }
const i18n = createI18n({ legacy: false, locale: 'en', messages: { en } })

async function form(look = {}) {
  crm.branding.mockResolvedValue({ data: { ...LOOK, ...look } })
  const wrapper = mount(AgencyBrandForm, { global: { plugins: [i18n] } })
  await flushPromises()
  return wrapper
}
const at = (wrapper, id) => wrapper.find(`[data-testid="${id}"]`)

beforeEach(() => {
  vi.clearAllMocks()
  role.owner = true
  crm.saveBranding.mockResolvedValue({ data: {} })
})

describe('the brand of an agency (AG-113)', () => {
  it('shows the logo on light and dark, and the name once it is removed', async () => {
    const wrapper = await form()
    expect(at(wrapper, 'brand-light').find('img').attributes('src')).toBe(LOOK.logoUrl)
    expect(at(wrapper, 'brand-dark').find('img').exists()).toBe(true)

    await at(wrapper, 'brand-logo-remove').trigger('click')
    expect(at(wrapper, 'brand-light').find('strong').text()).toBe('Ivena')
    await wrapper.find('form').trigger('submit')
    expect(crm.saveBranding).toHaveBeenCalledWith(expect.objectContaining({ logoKey: null, accentColor: '#b08d57' }))
  })

  it('writes the name when the picture cannot be loaded', async () => {
    const wrapper = await form()
    await at(wrapper, 'brand-light').find('img').trigger('error')
    expect(at(wrapper, 'brand-light').find('strong').text()).toBe('Ivena')
  })

  it('warns about weak contrast and does not save text nobody can read', async () => {
    const wrapper = await form({ textColor: '#dddddd', primaryColor: '#fefefe' })
    expect(at(wrapper, 'brand-warnings').text()).toContain('hard to read')
    expect(at(wrapper, 'brand-warnings').text()).toContain('main colour is hard to see on light')
    expect(wrapper.find('button[type="submit"]').attributes('disabled')).toBeDefined()
  })

  it('without the plan, or for a member, is only looked at', async () => {
    const wrapper = await form({ allowed: false })
    expect(at(wrapper, 'brand-locked').exists()).toBe(true)
    expect(wrapper.find('button[type="submit"]').exists()).toBe(false)

    role.owner = false
    expect((await form()).find('button[type="submit"]').exists()).toBe(false)
  })
})
