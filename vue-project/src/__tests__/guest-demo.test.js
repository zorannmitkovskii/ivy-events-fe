import { describe, it, expect } from 'vitest'
import { mount } from '@vue/test-utils'
import { createI18n } from 'vue-i18n'
import mk from '@/i18n/locales/mk.json'
import GuestDemo from '@/components/landingPage/GuestDemo.vue'

const open = async () => {
  const w = mount(GuestDemo, { global: { plugins: [createI18n({ legacy: false, locale: 'mk', messages: { mk } })] } })
  await w.get('[data-testid=demo-seal]').trigger('click')
  return w
}
const count = (w) => Number(w.get('[data-testid=demo-count] b').text())
const press = (w, choice) => w.get(`[data-testid=demo-${choice}]`).trigger('click')

describe('the guest’s demo', () => {
  it('counts people, and a second answer changes the first', async () => {
    const w = await open()
    expect(count(w)).toBe(12)
    await press(w, 'withGuest')
    expect(count(w)).toBe(14)
    expect(w.get('[data-testid=demo-ana] b').text()).toBe('Ана +1')
    await press(w, 'withGuest')
    expect(count(w)).toBe(14)
    await press(w, 'yes')
    expect(count(w)).toBe(13)
    await press(w, 'no')
    expect(count(w)).toBe(12)
    expect(w.get('[data-testid=demo-ana]').text()).toContain(mk.guestStatus.DECLINED)
  })

  it('starts again sealed, with no answer', async () => {
    const w = await open()
    await press(w, 'yes')
    await w.get('[data-testid=demo-restart]').trigger('click')
    expect(w.find('[data-testid=demo-seal]').exists()).toBe(true)
    expect(count(w)).toBe(12)
  })
})
