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

vi.mock('@/services/package.service', () => ({
  packageService: {
    listByCategory: (category) => Promise.resolve(category === 'GALLERY' ? [{ packageType: 'GALLERY_BASIC', name: 'BASIC', price: 2000 }] : category === 'WEDDING'
      ? [{ packageType: 'INV_BASIC', name: 'BASIC', price: 2999 }, { packageType: 'INV_PRO', name: 'PRO', price: 4999 },
        { packageType: 'INV_PREMIUM', name: 'PREMIUM', price: 8999, gallery: { storageBytes: 5 * 1024 ** 3, uploadDays: 30, accessMonths: 24 } }]
      : [{ packageType: 'INV_BASIC', name: 'Покана', price: 990 }]),
  },
}))

const { forgetPackages } = await import('@/composables/usePackagePrices')
const { default: Page, forgetCatalogue } = await import('@/pages/InvitationDesignsPage.vue')

const empty = { template: '<div />' }
async function open(address) {
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: '/:lang/designs', name: 'designs', component: empty },
      { path: '/:lang/designs/:category', name: 'designsCategory', component: empty },
      { path: '/:lang/contact', name: 'contact', component: empty },
      { path: '/:lang/packages', name: 'packages', component: empty },
      { path: '/:lang/raspored-po-masi', name: 'seatingGuide', component: empty },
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

beforeEach(() => {
  forgetDesigns()
  forgetCatalogue()
  forgetPackages()
  localStorage.clear()
})
const names = (wrapper) => cards(wrapper).map((card) => card.find('h3').text())

describe('the catalogue', () => {
  const more = async (wrapper) => {
    await wrapper.find('[data-testid="show-more"]').trigger('click')
    await flushPromises()
  }

  it('shows twelve, adds twelve under them, and finds the same list on coming back', async () => {
    const { wrapper, router } = await open('/mk/designs/wedding')
    const first = names(wrapper)
    expect(first).toHaveLength(12)
    await more(wrapper)
    const both = names(wrapper)
    expect(both).toHaveLength(24)
    expect(both.slice(0, 12)).toEqual(first)
    expect(router.currentRoute.value.query.n).toBe('2')

    const again = await open('/mk/designs/wedding?n=2')
    expect(names(again.wrapper)).toEqual(both)
  })

  it('starts with premium and the best weddings, and every design is reachable', async () => {
    const all = templates.filter((tpl) => tpl.eventCategory === 'WEDDING').length
    const { wrapper } = await open('/mk/designs/wedding')
    const best = BEST_DESIGNS.map((id) => mk.onboarding.invitations.card.names[id])
    expect(cards(wrapper).filter((card) => card.find('[data-testid="premium-badge"]').exists()).length).toBeGreaterThanOrEqual(3)
    expect(names(wrapper).filter((name) => best.includes(name)).length).toBeGreaterThanOrEqual(7)

    const whole = await open('/mk/designs/wedding?n=99')
    expect(new Set(names(whole.wrapper)).size).toBe(all)
    expect(whole.wrapper.find('[data-testid="show-more"]').exists()).toBe(false)
  })

  it('says where an occasion starts, answers its questions, and links every design by name', async () => {
    const { wrapper } = await open('/mk/designs/wedding')
    expect(wrapper.get('[data-testid="category-offer"]').text()).toContain('2.999')
    const questions = wrapper.get('[data-testid="category-questions"]')
    expect(questions.findAll('details')).toHaveLength(4)
    expect(questions.text()).toContain('го добивате пакетот Pro.')
    expect(questions.text()).not.toMatch(/[{}]/)
    // The invitation and the gallery together, added up from the two prices.
    expect(questions.text()).toMatch(/QR галерија чини од 4\.999/)
    expect(questions.text()).toMatch(/Premium за 8\.999/)
    const all = templates.filter((tpl) => tpl.eventCategory === 'WEDDING')
    expect(wrapper.findAll('[data-testid="designs-by-name"] a').map((a) => a.attributes('href')).sort())
      .toEqual(all.map((tpl) => `/mk/${tpl.path}`).sort())
  })

  it('leaves out a question whose price is not known', async () => {
    // Only the smallest package is read here: nothing to say about the larger one.
    const { wrapper } = await open('/mk/designs/prom')
    expect(wrapper.get('[data-testid="category-questions"]').findAll('details')).toHaveLength(1)
  })

  it('says what publishing costs: more for a premium design', async () => {
    const { wrapper } = await open('/mk/designs/wedding?n=99')
    for (const card of cards(wrapper)) {
      const premium = card.find('[data-testid="premium-badge"]').exists()
      expect(card.get('[data-testid="design-price"]').text()).toContain(premium ? 'Pro' : 'Basic')
    }
  })

  it('filters weddings by package; the older premium address still works', async () => {
    for (const address of ['/mk/designs/wedding?package=premium', '/mk/designs/wedding?style=premium']) {
      const { wrapper } = await open(address)
      expect(cards(wrapper).length).toBeGreaterThan(0)
      expect(cards(wrapper).every((card) => card.find('[data-testid="premium-badge"]').exists())).toBe(true)
    }
    const kids = await open('/mk/designs/birthday')
    expect(kids.wrapper.find('[data-testid="package-filter"]').exists()).toBe(false)
  })

  it('birthdays: who for, then the theme; the older addresses still work', async () => {
    const kids = await open('/mk/designs/birthday?style=kids')
    expect(kids.wrapper.get('[data-for="kids"]').attributes('aria-pressed')).toBe('true')
    expect(kids.wrapper.find('[data-style="travel"]').exists()).toBe(false)
    await kids.wrapper.get('[data-style="animals"]').trigger('click')
    await flushPromises()
    expect(kids.router.currentRoute.value.query).toEqual({ for: 'kids', style: 'animals' })
    await kids.wrapper.get('[data-for="adult"]').trigger('click')
    await flushPromises()
    expect(kids.router.currentRoute.value.query).toEqual({ for: 'adult' })
  })

  it('corporate: the purpose is apart from the look', async () => {
    const { wrapper, router } = await open('/mk/designs/corporate')
    expect(wrapper.find('[data-style="business"]').exists()).toBe(false)
    await wrapper.get('[data-purpose="launch"]').trigger('click')
    await flushPromises()
    expect(router.currentRoute.value.query).toEqual({ purpose: 'launch' })
    expect(cards(wrapper).length).toBeGreaterThan(3)
  })

  it('keeps the designs with a heart, and says so when a choice has none', async () => {
    const { wrapper } = await open('/mk/designs/wedding')
    const name = names(wrapper)[1]
    await wrapper.findAll('[data-testid="save-design"]')[1].trigger('click')
    const again = await open('/mk/designs/wedding?saved=1')
    expect(names(again.wrapper)).toEqual([name])
    const none = await open('/mk/designs/birthday?for=kids&saved=1')
    expect(none.wrapper.get('[data-testid="no-designs"]').text()).toContain(mk.designs.showAll.kids)
  })

  it('with no occasion chosen shows several occasions', async () => {
    const { wrapper } = await open('/mk/designs')
    expect(new Set(wrapper.findAll('.category').map((el) => el.text())).size).toBeGreaterThan(3)
  })

  it('names and describes a design in the page’s language', async () => {
    const { wrapper } = await open('/mk/designs/birthday?style=animals')
    // Which twelve is random: every card has to be one of ours, in Macedonian.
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
    expect(cards(wrapper).length).toBeLessThanOrEqual(12)

    const all = await open('/mk/designs?style=sea')
    expect(all.wrapper.find('[data-testid="style-filter"]').exists()).toBe(false)
    expect(cards(all.wrapper)).toHaveLength(12)
  })

  it('a style the occasion does not have shows everything', async () => {
    const { wrapper } = await open('/mk/designs/wedding?style=vehicles')
    expect(cards(wrapper)).toHaveLength(12)
  })
})
