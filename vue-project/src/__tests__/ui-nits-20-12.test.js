import { describe, it, expect, vi } from 'vitest'
import { mount } from '@vue/test-utils'
import { createI18n } from 'vue-i18n'
import mk from '@/i18n/locales/mk.json'
import sq from '@/i18n/locales/sq.json'

/**
 * The small things from the production QA of 20.12: a child was not marked in
 * the guest list, the table cards ran out of their panel, two designs wrote
 * "Ана& Марко", and the RSVP form's remove buttons spoke English.
 */

vi.mock('@/services/backendApi', () => ({ default: { post: vi.fn() } }))

const i18n = (locale) => createI18n({ legacy: false, locale, messages: { mk, sq } })

describe('the guest list', () => {
  it('marks a child', async () => {
    const Row = (await import('@/components/dashboard/guests/GuestsTableRow.vue')).default
    const guest = (isChild) => ({ id: 'g', name: 'Мала Ана', status: 'pending', isChild })
    const mountRow = (g) => mount({ components: { Row }, template: '<table><tbody><Row :guest="g" :tables="[]" /></tbody></table>', data: () => ({ g }) },
      { global: { plugins: [i18n('mk')] } })

    expect(mountRow(guest(true)).find('[data-testid="child-badge"]').text()).toBe('Дете')
    expect(mountRow(guest(false)).find('[data-testid="child-badge"]').exists()).toBe(false)
  })
})

describe('the tables list', () => {
  it('keeps each card inside its panel', async () => {
    const Card = (await import('@/components/dashboard/tables/TableListCard.vue?raw')).default
    const Item = (await import('@/components/dashboard/tables/TableListItem.vue?raw')).default
    expect(Card).toMatch(/grid-template-columns:\s*minmax\(0,\s*1fr\)/)
    // The dashboard's sticky top bar is ".ivy-dash .top"; the card must not share the name.
    expect(Item).not.toMatch(/class="top"/)
  })
})

describe('the couple on the invitation', () => {
  it.each([
    ['ParisianWedding'],
    ['PersianWedding'],
  ])('%s keeps a space before the &', async (design) => {
    const Hero = (await import(`@/components/invitations/wedding/${design}/HeroSection.vue`)).default
    const wrapper = mount(Hero, { props: { brideName: 'Ана', groomName: 'Марко' }, global: { plugins: [i18n('mk')], stubs: { RouterLink: true } } })
    const names = wrapper.find('h1').text().replace(/ /g, ' ')
    expect(names).toBe('Ана & Марко')
  })
})

describe('the RSVP form', () => {
  it.each([['mk', 'Отстрани гостин 2'], ['sq', 'Hiqe të ftuarin 2']])('labels the remove button in %s', async (locale, label) => {
    const RsvpForm = (await import('@/components/invitations/shared/RsvpForm.vue')).default
    const wrapper = mount(RsvpForm, { props: { send: vi.fn() }, global: { plugins: [i18n(locale)] } })
    await wrapper.find('input[type="radio"][value="accept"]').setValue(true)
    await wrapper.find('.add-guest-btn, button[class*="add"]').trigger('click')
    const labels = wrapper.findAll('.remove-guest-btn').map((b) => b.attributes('aria-label'))
    expect(labels).toContain(label)
    expect(labels.join(' ')).not.toContain('Remove guest')
  })
})
