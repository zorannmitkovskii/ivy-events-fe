import { describe as group, it, expect, vi, beforeEach } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { createI18n } from 'vue-i18n'
import mk from '@/i18n/locales/mk.json'
import AgencyHistory from '@/components/agency/AgencyHistory.vue'
import { auditService } from '@/services/audit.service'
import { agencyWorkspaceService } from '@/services/agencyWorkspace.service'

vi.mock('@/services/audit.service', () => ({ auditService: { ofAgency: vi.fn() } }))
vi.mock('@/services/agencyWorkspace.service', () => ({ agencyWorkspaceService: { events: vi.fn() } }))

const row = (id, action, more = {}) => ({ id, at: '2026-12-31T08:05:00Z', actor: 'Ивана', action, values: {}, people: {}, ...more })
const page = (content, totalElements = content.length) => ({ content, totalElements })

async function open() {
  const wrapper = mount(AgencyHistory, { global: { plugins: [createI18n({ legacy: false, locale: 'mk', messages: { mk } })] } })
  await flushPromises()
  return wrapper
}

group('the history of an agency (AG-56)', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    agencyWorkspaceService.events.mockResolvedValue({ data: { rows: [{ id: 'e1', name: 'Ана и Марко' }] } })
  })

  it('says who, what, when and what changed, in words', async () => {
    auditService.ofAgency.mockResolvedValue(page([
      row(1, 'WORKSPACE_PRIVILEGES_SET', { people: { userId: 'Петар' }, values: { before: ['agency:crm'], privileges: ['agency:finance'] } }),
      row(2, 'EVENT_STATUS_CHANGED', { eventName: 'Ана и Марко', values: { from: 'COMPLETED', to: 'ARCHIVED' } }),
      row(3, 'event.guests.imported', { values: { created: 40, filled: 2, skipped: 1, rejected: 0 } }),
      row(4, 'CRM_MILESTONE_PART_PAID', { values: { amount: '30000.00', outstanding: '50000' } }),
      row(5, 'EVENT_STATUS_CHANGED', { actor: null, bySystem: true, values: { from: 'NEW_KIND', to: 'ACTIVE' } }),
    ]))
    const rows = (await open()).findAll('[data-testid="history-row"]').map((one) => one.text())
    expect(rows[0]).toContain('Променети дозволи на член')
    expect(rows[0]).toContain('За: Петар')
    expect(rows[0]).toContain('Додадено: Клиенти: износи и понуди')
    expect(rows[0]).toContain('Тргнато: Клиенти: преглед')
    expect(rows[0]).toContain('Ивана · 31.12.2026, 09:05')
    expect(rows[1]).toContain('Завршен → Архивиран')
    expect(rows[2]).toContain('Додадени 40, дополнети 2, прескокнати 1, одбиени 0')
    expect(rows[3]).toContain('Износ: 30.000')
    expect(rows[3]).toContain('Останува: 50.000')
    expect(rows[4]).toContain('Автоматски')
    expect(rows.join()).not.toMatch(/NEW_KIND|agency:|null|undefined/)
  })

  it('filters by event and period, the last day included, and refuses a period that ends before it starts', async () => {
    auditService.ofAgency.mockResolvedValue(page([]))
    const wrapper = await open()
    expect(wrapper.text()).toContain('Нема промени')
    await wrapper.get('[data-testid="history-event"]').setValue('e1')
    await wrapper.get('[data-testid="history-from"]').setValue('2026-12-10')
    await wrapper.get('[data-testid="history-to"]').setValue('2026-12-12')
    const asked = auditService.ofAgency.mock.lastCall[0]
    expect(asked.eventId).toBe('e1')
    expect(new Date(asked.to) - new Date(asked.from)).toBe(3 * 24 * 3600 * 1000)
    const calls = auditService.ofAgency.mock.calls.length
    await wrapper.get('[data-testid="history-to"]').setValue('2026-12-01')
    expect(auditService.ofAgency.mock.calls.length).toBe(calls)
    expect(wrapper.get('[role="alert"]').text()).toContain('Почетокот е по крајот')
  })

  it('adds older rows without drawing one twice', async () => {
    auditService.ofAgency.mockResolvedValueOnce(page([row(1, 'EVENT_CANCELLED'), row(2, 'EVENT_CANCELLED')], 3))
    const wrapper = await open()
    auditService.ofAgency.mockResolvedValueOnce(page([row(2, 'EVENT_CANCELLED'), row(3, 'EVENT_CANCELLED')], 3))
    await wrapper.get('[data-testid="history-more"]').trigger('click')
    await flushPromises()
    expect(wrapper.findAll('[data-testid="history-row"]')).toHaveLength(3)
    expect(wrapper.find('[data-testid="history-more"]').exists()).toBe(false)
  })
})
