import { describe, it, expect, vi, beforeEach } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { createI18n } from 'vue-i18n'
import { createMemoryHistory, createRouter } from 'vue-router'
import { DESIGN_PRESETS } from '@/config/designPresets/index.js'
import mk from '@/i18n/locales/mk.json'

/** The public catalogue: a part at a time, by style, in the visitor's language. */

const templates = Object.keys(DESIGN_PRESETS).map((id) => ({
  id, name: `Server ${id}`, path: `invitations/${id}`, eventCategory: DESIGN_PRESETS[id].category || 'WEDDING',
}))
vi.mock('@/services/invitationTemplate.service', () => ({
  invitationTemplateService: { listAllActive: () => Promise.resolve(templates) },
}))
vi.mock('@/layouts/SitePage.vue', () => ({ default: { template: '<main><slot /></main>' } }))

const { default: Page } = await import('@/pages/InvitationDesignsPage.vue')

const empty = { template: '<div />' }
async function open(address) {
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: '/:lang/designs', name: 'designs', component: empty },
      { path: '/:lang/designs/:category', name: 'designsCategory', component: empty },
      { path: '/:lang/contact', name: 'contact', component: empty },
      { path: '/:lang/create', name: 'EventCategoryPage', component: empty },
      { path: '/:lang/signup', name: 'signup', component: empty },
      { path: '/:lang/invitations/:design', name: 'weddingInvitation', component: empty },
    ],
  })
  await router.push(address)
  const i18n = createI18n({ legacy: false, locale: 'mk', messages: { mk } })
  const wrapper = mount(Page, { global: { plugins: [router, i18n] } })
  await flushPromises()
  return { wrapper, router }
}
const cards = (wrapper) => wrapper.findAll('.design')

beforeEach(() => window.history.replaceState(null, ''))

describe('the catalogue', () => {
  it('shows 24 cards, and 24 more on request', async () => {
    const { wrapper } = await open('/mk/designs')
    expect(cards(wrapper)).toHaveLength(24)
    await wrapper.find('[data-testid="show-more"]').trigger('click')
    await flushPromises()
    expect(cards(wrapper)).toHaveLength(48)
    expect(window.history.state.designsShown).toBe(48)
  })

  it('names and describes a design in the page’s language', async () => {
    const { wrapper } = await open('/mk/designs/birthday?style=animals')
    expect(wrapper.text()).toContain('Диносауруси')
    expect(wrapper.text()).toContain(mk.onboarding.invitations.card.designs['kids-dinosaurs'])
    expect(wrapper.text()).not.toContain('Server ')
  })

  it('filters by style through the address, and offers no styles for all occasions', async () => {
    const { wrapper, router } = await open('/mk/designs/wedding')
    await wrapper.find('[data-style="sea"]').trigger('click')
    await flushPromises()
    expect(router.currentRoute.value.fullPath).toBe('/mk/designs/wedding?style=sea')
    expect(cards(wrapper).length).toBeGreaterThan(3)
    expect(cards(wrapper).length).toBeLessThan(24)
    expect(wrapper.find('[data-testid="show-more"]').exists()).toBe(false)

    const all = await open('/mk/designs?style=sea')
    expect(all.wrapper.find('[data-testid="style-filter"]').exists()).toBe(false)
    expect(cards(all.wrapper)).toHaveLength(24)
  })

  it('a style the occasion does not have shows everything', async () => {
    const { wrapper } = await open('/mk/designs/wedding?style=vehicles')
    expect(cards(wrapper)).toHaveLength(24)
  })
})
