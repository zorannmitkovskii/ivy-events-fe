import { beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { createI18n } from 'vue-i18n'
import mk from '@/i18n/locales/mk.json'

/** A client's request: what is asked, who answers for it, and moving it along (AG-67). */

const crm = vi.hoisted(() => Object.fromEntries(
  ['pipeline', 'createLead', 'updateLead', 'moveTo', 'lose', 'leadTeam', 'agencySettings', 'clientMatches', 'clients', 'client'].map((name) => [name, vi.fn()])))
const roles = vi.hoisted(() => new Set())
const privileges = vi.hoisted(() => ({ mine: vi.fn() }))
vi.mock('@/services/crm.service', () => ({ crmService: crm }))
vi.mock('@/services/privileges.service', () => ({ privilegesService: privileges }))
vi.mock('@/services/auth.service', () => ({ hasRole: (role) => roles.has(role), getUserId: () => 'me' }))
vi.mock('@/components/agency/AgencyInvitesPanel.vue', () => ({ default: { template: '<i />' } }))

const AgencyPipelinePage = (await import('@/pages/dashboard/AgencyPipelinePage.vue')).default
const { usePrivileges, __resetPrivileges } = await import('@/composables/usePrivileges')

const LEAD = { id: 'l-1', name: 'Ана', stage: 'INQUIRY', eventType: 'PROM', expectedDate: '2027-05-20', contactPhone: '070 123 456',
  ownerId: 'u-2', estimatedBudget: 90000, expectedValue: null }

async function page() {
  const wrapper = mount(AgencyPipelinePage, {
    global: { plugins: [createI18n({ legacy: false, locale: 'mk', messages: { mk } })], stubs: { teleport: true, transition: true, RouterLink: true } },
  })
  await flushPromises()
  return wrapper
}

beforeEach(() => {
  vi.resetAllMocks()
  roles.clear()
  roles.add('AGENCY')
  __resetPrivileges()
  crm.pipeline.mockResolvedValue({ data: [LEAD] })
  crm.leadTeam.mockResolvedValue({ data: [{ id: 'me', name: 'Јас' }, { id: 'u-2', name: 'Ивана' }] })
  crm.clientMatches.mockResolvedValue({ data: [] })
  crm.agencySettings.mockResolvedValue({ data: { currency: 'MKD' } })
})

describe('the card', () => {
  it('says what, when, whose it is and how to call', async () => {
    const card = (await page()).find('.lead-card')
    expect(card.text()).toContain('Матура')
    expect(card.text()).toContain('2027')
    expect(card.text()).toContain('Одговорен: Ивана')
    expect(card.text()).toContain('Буџет на клиентот')
    expect(card.find('a[href="tel:070123456"]').exists()).toBe(true)
  })

  it('goes back to the old stage when the move is refused', async () => {
    crm.moveTo.mockRejectedValue(Object.assign(new Error('Не може'), { status: 400, detail: 'Не може' }))
    const wrapper = await page()
    const select = wrapper.find('.lead-actions select')
    await select.setValue('PROPOSAL')
    await flushPromises()
    expect(select.element.value).toBe('INQUIRY')
    expect(wrapper.find('[role="alert"]').text()).toBe('Не може')
  })
})

describe('the form', () => {
  it('sends a new request with everything that was filled in', async () => {
    crm.createLead.mockResolvedValue({ data: { ...LEAD, id: 'l-2' } })
    const wrapper = await page()
    await wrapper.find('.btn-primary').trigger('click')
    await wrapper.find('#lead-form').trigger('submit')
    expect(crm.createLead).not.toHaveBeenCalled()

    await wrapper.find('#lead-name').setValue(' Марко ')
    await wrapper.find('#lead-form input[type=tel]').setValue('071')
    await wrapper.findAll('#lead-form select')[0].setValue('WEDDING')
    await wrapper.find('#lead-budget').setValue('150000.5')
    await wrapper.find('#lead-form').trigger('submit')
    await flushPromises()

    expect(crm.createLead).toHaveBeenCalledWith(expect.objectContaining({
      name: 'Марко', contactPhone: '071', eventType: 'WEDDING', estimatedBudget: 150000.5, ownerId: 'me', expectedDate: null, contactEmail: null }))
    expect(wrapper.find('#lead-form').exists()).toBe(false)
  })

  it('keeps what was typed when the server refuses', async () => {
    crm.updateLead.mockRejectedValue(Object.assign(new Error('Не е член'), { status: 400, detail: 'Не е член' }))
    const wrapper = await page()
    await wrapper.find('.lead-edit').trigger('click')
    expect(wrapper.find('#lead-name').element.value).toBe('Ана')
    await wrapper.find('#lead-name').setValue('Ана и Марко')
    await wrapper.find('#lead-form').trigger('submit')
    await flushPromises()
    expect(wrapper.find('#lead-name').element.value).toBe('Ана и Марко')
    expect(wrapper.find('#lead-form [role="alert"]').text()).toBe('Не е член')
  })

  it('asks for no amount from who may not see them', async () => {
    roles.clear()
    roles.add('AGENCY_MEMBER')
    privileges.mine.mockResolvedValue({ data: [{ type: 'AGENCY', owner: false, privileges: ['agency:crm', 'agency:crm-edit'] }] })
    await usePrivileges().load()
    crm.updateLead.mockResolvedValue({ data: LEAD })
    const wrapper = await page()
    await wrapper.find('.lead-edit').trigger('click')
    expect(wrapper.find('#lead-budget').exists()).toBe(false)
    await wrapper.find('#lead-form').trigger('submit')
    await flushPromises()
    expect(Object.keys(crm.updateLead.mock.calls[0][1])).not.toContain('estimatedBudget')
  })
})

describe('losing', () => {
  it('takes no loss without a reason, and stays open when it was not saved', async () => {
    crm.lose.mockRejectedValue(Object.assign(new Error('Нема врска'), { status: 503, detail: 'Нема врска' }))
    const wrapper = await page()
    await wrapper.findAll('.lead-actions button')[1].trigger('click')
    expect(wrapper.find('button[form="lose-form"]').attributes('disabled')).toBeDefined()
    await wrapper.find('#lose-form select').setValue('PRICE')
    await wrapper.find('#lose-form').trigger('submit')
    await flushPromises()
    expect(crm.lose).toHaveBeenCalledWith('l-1', 'PRICE', '')
    expect(wrapper.find('#lose-form [role="alert"]').text()).toBe('Нема врска')
  })
})

describe('somebody the agency already has (AG-68)', () => {
  const match = { id: 'c-1', kind: 'COMPANY', name: 'Алфа ДОО', requests: 2, by: ['PHONE'],
    contacts: [{ id: 'p-1', name: 'Мира', phone: '+389 70 111 222' }, { id: 'p-2', name: 'Сашо' }] }

  async function typed(phone) {
    const wrapper = await page()
    await wrapper.findAll('button').find((button) => button.text().includes('Ново барање')).trigger('click')
    await wrapper.find('#lead-name').setValue('Забава')
    await wrapper.find('#lead-phone').setValue(phone)
    await flushPromises()
    return wrapper
  }

  it('is offered, and used only when chosen', async () => {
    crm.clientMatches.mockResolvedValue({ data: [match] })
    crm.createLead.mockResolvedValue({ data: LEAD })
    const wrapper = await typed('070111222')
    expect(crm.clientMatches).toHaveBeenCalledWith({ phone: '070111222', email: null })
    expect(wrapper.find('[data-testid=lead-match]').text()).toContain('Алфа ДОО')

    await wrapper.find('[data-testid=lead-match] button').trigger('click')
    await wrapper.find('#lead-form').trigger('submit')
    await flushPromises()
    expect(crm.createLead.mock.calls[0][0]).toMatchObject({ name: 'Забава', clientId: 'c-1', contactId: 'p-1' })
    expect(crm.createLead.mock.calls[0][0]).not.toHaveProperty('contactPhone')
  })

  it('a check that fails does not stop the request, and unused it stays a new client', async () => {
    crm.clientMatches.mockRejectedValue(new Error('offline'))
    crm.createLead.mockResolvedValue({ data: LEAD })
    const wrapper = await typed('070111222')
    await wrapper.find('#lead-form').trigger('submit')
    await flushPromises()
    expect(crm.createLead.mock.calls[0][0]).toMatchObject({ contactPhone: '070111222' })
    expect(crm.createLead.mock.calls[0][0]).not.toHaveProperty('clientId')
  })
})
