import { mount } from '@vue/test-utils'
import { expect, it } from 'vitest'
import { createI18n } from 'vue-i18n'
import mk from '@/i18n/locales/mk.json'
import BuyingSteps from '@/components/admin/analytics/BuyingSteps.vue'

/** WEB-01: a share is shown with its denominator, and only where there are enough visits. */
const i18n = createI18n({ legacy: false, locale: 'mk', messages: { mk } })
const row = (name, prices, chosen, signedIn, summaries, checkouts, published) => ({ by: 'product', name, prices, chosen, signedIn, started: 0, saved: 0, summaries, checkouts, published })

it('says at which step buyers are lost, and nothing where there is too little', () => {
  const wrapper = mount(BuyingSteps, {
    global: { plugins: [i18n] },
    props: {
      paths: [row('GALLERY', 100, 40, 30, 31, 12, 3), { ...row('WEDDING', 9, 9, 9, 9, 9, 9), by: 'occasion' }],
      orders: [{ product: 'GALLERY', started: 5, paid: 2, refused: 2, waiting: 1 }],
    },
  })
  const notes = wrapper.findAll('li small').map((each) => each.text())
  expect(notes).toEqual(['40 од 100 (40%)', '30 од 40 (75%)', 'Дел дошле од порана посета', '12 од 31 (39%)', 'Малку посети за процент (12)'])
  expect(wrapper.find('[data-testid=buying-WEDDING]').exists()).toBe(false)
  expect(wrapper.get('[data-testid=buying-orders] tbody').text()).toContain('Самостојна галерија')
  expect(wrapper.findAll('[data-testid=buying-orders] td').map((each) => each.text())).toEqual(['5', '2', '2', '1'])
})

it('says so when there is nothing yet', () => {
  const wrapper = mount(BuyingSteps, { global: { plugins: [i18n] }, props: {} })
  expect(wrapper.text()).toContain(mk.siteAnalytics.orders.empty)
})
