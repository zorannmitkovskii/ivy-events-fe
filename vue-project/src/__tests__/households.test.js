import { beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { createI18n } from 'vue-i18n'
import en from '@/i18n/locales/en.json'
import mk from '@/i18n/locales/mk.json'
import sq from '@/i18n/locales/sq.json'
import { groupGuests, householdStatus } from '@/utils/guestGroups'
import {
  emptyHousehold, householdBody, householdErrors, householdFrom, makePrimary, newMember, primaryOf, removeMember,
} from '@/utils/householdForm'

const http = vi.hoisted(() => ({ post: vi.fn(), put: vi.fn(), del: vi.fn() }))
vi.mock('@/services/api', () => ({ api: http }))
const confirm = vi.hoisted(() => vi.fn())
vi.mock('@/composables/useConfirm', () => ({ confirmDialog: confirm }))

const AddGuestModal = (await import('@/components/dashboard/tables/AddGuestModal.vue')).default
const DeleteHouseholdModal = (await import('@/components/dashboard/guests/DeleteHouseholdModal.vue')).default
const GuestsTable = (await import('@/components/dashboard/guests/GuestsTable.vue')).default
const { householdsService } = await import('@/services/households.service')

const i18n = createI18n({ legacy: false, locale: 'en', messages: { en, mk, sq } })
const global = { plugins: [i18n], stubs: { teleport: true, Transition: false } }

const guest = (id, name, over = {}) => ({ id, name, status: 'pending', householdKey: null, dietary: null, ...over })
const family = [
  guest('2', 'Marko', { householdKey: 'k', householdName: 'Petrovski', householdAllowance: 4, status: 'confirmed' }),
  guest('1', 'Ana', { householdKey: 'k', householdName: 'Petrovski', householdAllowance: 4, householdPrimary: true, phone: '070' }),
]

beforeEach(() => vi.resetAllMocks())

describe('the list', () => {
  it('puts a household together, its primary first, where its first member stood', () => {
    const entries = groupGuests([family[0], guest('3', 'Solo'), family[1]])
    expect(entries.map((e) => e.key)).toEqual(['household:k', '3'])
    expect(entries[0].household.members.map((g) => g.name)).toEqual(['Ana', 'Marko'])
    expect(entries[0].household).toMatchObject({ coming: 1, seats: 4, name: 'Petrovski' })
  })

  it('keeps the household numbers when a filter hides some of it', () => {
    const [entry] = groupGuests([family[1]], family)
    expect(entry.household.members).toHaveLength(1)
    expect(entry.household.coming).toBe(1)
  })

  it('speaks for the family by what anybody answered', () => {
    const of = (...statuses) => householdStatus({ everyone: statuses.map((status) => ({ status })) })
    expect(of('declined', 'confirmed')).toBe('confirmed')
    expect(of('declined', 'pending')).toBe('pending')
    expect(of('declined', 'declined')).toBe('declined')
  })

  it('offers the invitation on the primary only, and folds', async () => {
    const pending = family.map((g) => ({ ...g, status: 'pending' }))
    const table = mount(GuestsTable, { props: { rows: pending, canSend: true }, global })
    expect(table.findAll('[data-testid="guest-send"]')).toHaveLength(1)
    expect(table.find('[data-testid="guest-via"]').text()).toContain('Ana')

    await table.find('[data-testid="household-row"] button').trigger('click')
    expect(table.findAll('.clickable-row')).toHaveLength(0)

    await table.setProps({ filtered: true })
    expect(table.findAll('.clickable-row')).toHaveLength(2)
  })
})

describe('the form state', () => {
  it('needs a name, named members, a sane number and a valid email', () => {
    const h = emptyHousehold()
    h.allowance = 0
    primaryOf(h).email = 'x'
    const errors = householdErrors(h)
    expect(Object.keys(errors).sort()).toEqual(['allowance', 'email', 'members', 'name'])
  })

  it('hands the role over without touching the other’s own contact', () => {
    const h = householdFrom([family[1], { ...family[0], phone: '071' }])
    makePrimary(h, h.members[1].uid)
    expect(householdBody(h)).toMatchObject({ phone: '071', members: [{ primary: false }, { primary: true }] })
  })

  it('takes over the contact when the new primary has none', () => {
    const h = householdFrom(family)
    makePrimary(h, h.members[1].uid)
    expect(householdBody(h).phone).toBe('070')
  })

  it('always has one primary, and at least one member', () => {
    const h = emptyHousehold()
    h.members.push(newMember({ name: 'B' }))
    removeMember(h, h.members[0].uid)
    expect(primaryOf(h).name).toBe('B')
    removeMember(h, h.members[0].uid)
    expect(h.members).toHaveLength(1)
  })

  it('sends "other" with its words, and nothing for no limit', () => {
    const h = householdFrom([{ ...family[1], householdAllowance: null, dietary: { code: 'OTHER', description: 'nuts' } }])
    expect(householdBody(h)).toMatchObject({
      name: 'Petrovski', allowance: null, members: [{ id: '1', dietary: 'OTHER', dietaryNote: 'nuts' }],
    })
  })
})

describe('the guest form', () => {
  async function opened(props = {}) {
    const modal = mount(AddGuestModal, { props: { open: false, ...props }, global })
    await modal.setProps({ open: true })
    return modal
  }
  const save = (modal) => modal.find('form').trigger('submit')

  it('writes a new household, starting from the name already typed', async () => {
    const modal = await opened()
    await modal.find('input.input').setValue('Ana')
    await modal.find('[data-testid="guest-kind-household"]').setValue()
    await modal.find('[data-testid="household-add-member"]').trigger('click')
    const names = modal.findAll('.member-name')
    expect(names[0].element.value).toBe('Ana')
    await names[1].setValue('Marko')

    await save(modal)
    expect(modal.emitted('submitHousehold')).toBeUndefined()
    expect(modal.text()).toContain(en.households.errors.name)

    await modal.find('.household input').setValue('Petrovski')
    await save(modal)
    const [{ key, body }] = modal.emitted('submitHousehold')[0]
    expect(key).toBeNull()
    expect(body.members.map((m) => [m.name, m.primary])).toEqual([['Ana', true], ['Marko', false]])
  })

  it('opens the whole household of the guest being edited', async () => {
    const modal = await opened({ guest: family[0], members: family })
    expect(modal.find('[data-testid="guest-kind-household"]').exists()).toBe(false)
    await save(modal)
    expect(modal.emitted('submitHousehold')[0][0].key).toBe('k')
  })

  it('asks before removing a saved member, not a new one', async () => {
    const modal = await opened({ guest: family[0], members: family })
    confirm.mockResolvedValue(false)
    await modal.findAll('[data-testid="household-remove-member"]')[1].trigger('click')
    await flushPromises()
    expect(modal.findAll('[data-testid="household-member"]')).toHaveLength(2)

    await modal.find('[data-testid="household-add-member"]').trigger('click')
    await modal.findAll('[data-testid="household-remove-member"]')[2].trigger('click')
    await flushPromises()
    expect(confirm).toHaveBeenCalledTimes(1)
    expect(modal.findAll('[data-testid="household-member"]')).toHaveLength(2)
  })

  it('still sends an individual as before', async () => {
    const modal = await opened()
    await modal.find('input.input').setValue('Solo')
    await save(modal)
    expect(modal.emitted('submit')[0][0]).toMatchObject({ name: 'Solo' })
  })
})

describe('deleting and the server', () => {
  it('keeps the members unless the box is ticked', async () => {
    const modal = mount(DeleteHouseholdModal, { props: { household: { key: 'k', name: 'P', everyone: family } }, global })
    await modal.find('[data-testid="household-delete-confirm"]').trigger('click')
    await modal.find('[data-testid="household-with-members"]').setValue(true)
    await modal.find('[data-testid="household-delete-confirm"]').trigger('click')
    expect(modal.emitted('confirm')).toEqual([[false], [true]])
  })

  it('encodes a key in Cyrillic', async () => {
    http.put.mockResolvedValue({ data: [] })
    await householdsService.update('e', 'петровски-1', {})
    expect(http.put).toHaveBeenCalledWith(`/events/e/households/${encodeURIComponent('петровски-1')}`, {})
  })

  it('has the same texts in all three languages', () => {
    const keys = (o) => Object.entries(o).flatMap(([k, v]) => (typeof v === 'object' ? keys(v).map((x) => `${k}.${x}`) : k))
    expect(keys(mk.households)).toEqual(keys(en.households))
    expect(keys(sq.households)).toEqual(keys(en.households))
  })
})
