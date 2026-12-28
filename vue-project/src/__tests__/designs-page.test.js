import { describe, it, expect, vi, beforeEach } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { createI18n } from 'vue-i18n'
import { createMemoryHistory, createRouter } from 'vue-router'
import { DESIGN_PRESETS } from '@/config/designPresets/index.js'
import mk from '@/i18n/locales/mk.json'
import { forgetDesigns } from '@/composables/useTenDesigns'
import { BEST_DESIGNS } from '@/config/bestDesigns'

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

beforeEach(() => forgetDesigns())
const names = (wrapper) => cards(wrapper).map((card) => card.find('h3').text())

describe('the catalogue', () => {
  it('shows ten, another ten on request, and the same ones on coming back', async () => {
    const { wrapper } = await open('/mk/designs/wedding')
    const first = names(wrapper)
    expect(first).toHaveLength(10)
    await wrapper.find('[data-testid="show-other"]').trigger('click')
    await flushPromises()
    const second = names(wrapper)
    expect(second).toHaveLength(10)
    expect(second.filter((name) => first.includes(name))).toEqual([])

    const again = await open('/mk/designs/wedding')
    expect(names(again.wrapper)).toEqual(second)
  })

  it('starts a visit with three premium and seven of the best weddings, and every design is reachable', async () => {
    const { wrapper } = await open('/mk/designs/wedding')
    const best = BEST_DESIGNS.map((id) => mk.onboarding.invitations.card.names[id])
    const premium = () => cards(wrapper).filter((card) => card.find('[data-testid="premium-badge"]').exists())
    expect(premium()).toHaveLength(3)
    expect(names(wrapper).filter((name) => best.includes(name))).toHaveLength(7)
    const perTen = [3]

    const all = templates.filter((tpl) => tpl.eventCategory === 'WEDDING').length
    const seen = new Set(names(wrapper))
    for (let i = 1; i < Math.ceil(all / 10); i++) {
      await wrapper.find('[data-testid="show-other"]').trigger('click')
      await flushPromises()
      names(wrapper).forEach((name) => seen.add(name))
      perTen.push(premium().length)
    }
    expect(seen.size).toBe(all)
    expect(perTen.slice(0, 5)).toEqual([3, 3, 3, 1, 0])
  })

  it('has a premium filter first, for weddings only', async () => {
    const { wrapper } = await open('/mk/designs/wedding?style=premium')
    expect(wrapper.findAll('[data-style]')[1].text()).toBe('Премиум')
    expect(cards(wrapper)).toHaveLength(10)
    expect(cards(wrapper).every((card) => card.find('[data-testid="premium-badge"]').exists())).toBe(true)
    const kids = await open('/mk/designs/birthday')
    expect(kids.wrapper.find('[data-style="premium"]').exists()).toBe(false)
  })

  it('with no occasion chosen shows several occasions', async () => {
    const { wrapper } = await open('/mk/designs')
    expect(new Set(wrapper.findAll('.category').map((el) => el.text())).size).toBeGreaterThan(3)
  })

  it('names and describes a design in the page’s language', async () => {
    const { wrapper } = await open('/mk/designs/birthday?style=animals')
    // Which ten is random: every card has to be one of ours, in Macedonian.
    const card = mk.onboarding.invitations.card
    for (const shown of cards(wrapper)) {
      const id = Object.keys(card.names).find((key) => key.startsWith('kids-') && card.names[key] === shown.find('h3').text())
      expect(id).toBeTruthy()
      expect(shown.text()).toContain(card.designs[id])
    }
    expect(wrapper.text()).not.toContain('Server ')
  })

  it('filters by style through the address, and offers no styles for all occasions', async () => {
    const { wrapper, router } = await open('/mk/designs/wedding')
    await wrapper.find('[data-style="sea"]').trigger('click')
    await flushPromises()
    expect(router.currentRoute.value.fullPath).toBe('/mk/designs/wedding?style=sea')
    expect(cards(wrapper).length).toBeGreaterThan(3)
    expect(cards(wrapper).length).toBeLessThanOrEqual(10)

    const all = await open('/mk/designs?style=sea')
    expect(all.wrapper.find('[data-testid="style-filter"]').exists()).toBe(false)
    expect(cards(all.wrapper)).toHaveLength(10)
  })

  it('a style the occasion does not have shows everything', async () => {
    const { wrapper } = await open('/mk/designs/wedding?style=vehicles')
    expect(cards(wrapper)).toHaveLength(10)
  })
})
