import { describe, it, expect, vi } from 'vitest'
import { mount } from '@vue/test-utils'
import { createI18n } from 'vue-i18n'
import mk from '@/i18n/locales/mk.json'

/** Companions, the source of an answer and a full table, all by hand (AG-11). */
vi.mock('@/services/baseUrl', () => ({ baseUrl: 'http://api.test' }))

const { partySize, mayFillTable } = await import('@/utils/partySize')
const { guestUpdateBody, guestCreateBody } = await import('@/services/guests.service')
const { groupGuests } = await import('@/utils/guestGroups')
const { confirmState, settleConfirm } = await import('@/composables/useConfirm')
const { default: AddGuestModal } = await import('@/components/dashboard/tables/AddGuestModal.vue')
const { default: GuestsTableRow } = await import('@/components/dashboard/guests/GuestsTableRow.vue')

const i18n = createI18n({ legacy: false, locale: 'mk', messages: { mk } })
const t = i18n.global.t

async function form(guest) {
  const wrapper = mount(AddGuestModal, {
    props: { open: false, guest },
    global: { plugins: [i18n], stubs: { teleport: true, HouseholdFields: true } },
  })
  await wrapper.setProps({ open: true })
  const save = () => wrapper.find('form').trigger('submit')
  return { wrapper, save, companions: wrapper.find('[data-testid="guest-companions"]') }
}

describe('the number of people', () => {
  it('counts whom a guest brings, and the breakdown they gave wins', () => {
    expect(partySize({})).toBe(1)
    expect(partySize({ numOfGuests: 3 })).toBe(3)
    expect(partySize({ numOfGuests: 5, adultCount: 1, childCount: 2 })).toBe(3)
  })

  it('is the same for a household as for its members', () => {
    const [{ household }] = groupGuests([
      { id: 1, householdKey: 'p', status: 'confirmed', people: 2 },
      { id: 2, householdKey: 'p', status: 'pending', people: 1 },
    ])
    expect([household.coming, household.seats]).toEqual([2, 3])
  })
})

describe('the guest form', () => {
  it('adds a guest with companions', async () => {
    const { wrapper, save, companions } = await form(null)
    await wrapper.find('input.input').setValue('Ана')
    await companions.setValue(2)
    await save()
    const sent = wrapper.emitted('submit')[0][0]
    expect(sent.companions).toBe(2)
    expect(guestCreateBody(sent, 'ev').numOfGuests).toBe(3)
  })

  it('shows what is known and sends the number only when it changed', async () => {
    const { wrapper, save, companions } = await form({ id: 'g', name: 'Ана', adultCount: 1, childCount: 2 })
    expect(companions.element.value).toBe('2')
    await save()
    expect(guestUpdateBody(wrapper.emitted('submit')[0][0])).not.toHaveProperty('numOfGuests')
    await companions.setValue('')
    await save()
    expect(guestUpdateBody(wrapper.emitted('submit')[1][0]).numOfGuests).toBe(1)
  })

  it('refuses half a person and a crowd', async () => {
    const { wrapper, save, companions } = await form({ id: 'g', name: 'Ана' })
    for (const wrong of [1.5, -1, 51]) {
      await companions.setValue(wrong)
      await save()
      expect(wrapper.text()).toContain('Внесете цел број од 0 до 50.')
    }
    expect(wrapper.emitted('submit')).toBeUndefined()
  })
})

describe('the row', () => {
  it('says who wrote the answer, and nothing where there is none', () => {
    const row = (guest) => mount(GuestsTableRow, { props: { guest: { id: 1, name: 'Ана', plus: 0, ...guest } }, global: { plugins: [i18n] } })
    expect(row({ status: 'confirmed', replySource: 'ONLINE', plus: 2 }).text()).toContain('одговор на поканата')
    expect(row({ status: 'confirmed', replySource: 'ONLINE', plus: 2 }).text()).toContain('+2')
    expect(row({ status: 'declined', replySource: 'MANUAL' }).text()).toContain('внесено рачно')
    expect(row({ status: 'confirmed', replySource: null }).find('[data-testid="reply-source"]').exists()).toBe(false)
  })
})

describe('a full table', () => {
  const table = { name: 'Маса 1', capacity: 4, assigned: 3 }

  it('asks before somebody goes over its places', async () => {
    expect(await mayFillTable(table, 1, t)).toBe(true)
    expect(await mayFillTable(undefined, 9, t)).toBe(true)
    const asked = mayFillTable(table, 2, t)
    expect(confirmState.message).toContain('„Маса 1“ има 4 места, а зафатени се 3')
    settleConfirm(false)
    expect(await asked).toBe(false)
  })
})
