import { describe, it, expect, vi } from 'vitest'
import { mount } from '@vue/test-utils'
import { createI18n } from 'vue-i18n'
import mk from '@/i18n/locales/mk.json'

/**
 * Production, 20.12: a new event with no tables showed "Маса 1 0/10" and
 * "Маса 2 0/10" on its overview, next to "0 маси".
 */

vi.mock('vue-router', () => ({ useRoute: () => ({ params: { lang: 'mk' } }) }))
const Card = (await import('@/components/dashboard/overview/TablesAssignedCard.vue')).default
const i18n = createI18n({ legacy: false, locale: 'mk', messages: { mk } })
const render = (tables) => mount(Card, {
  props: { assigned: 0, total: tables.length, tables },
  global: { plugins: [i18n], stubs: { RouterLink: { template: '<a><slot /></a>' }, 'router-link': { template: '<a><slot /></a>' } } },
})

describe('the seating card on the overview', () => {
  it('says there are no tables instead of inventing two', () => {
    const wrapper = render([])
    expect(wrapper.find('[data-testid="no-tables"]').text()).toContain('Сè уште нема маси.')
    expect(wrapper.text()).not.toContain('Маса 1')
    expect(wrapper.findAll('.table-visual-row')).toHaveLength(0)
  })

  it('lists the real tables by their names', () => {
    const wrapper = render([{ title: 'Кумови', assignedGuests: 3, maxGuest: 8 }])
    expect(wrapper.find('[data-testid="no-tables"]').exists()).toBe(false)
    expect(wrapper.find('.table-visual-row').text()).toContain('Кумови')
    expect(wrapper.find('.table-visual-row').text()).toContain('3/8')
  })
})
