import { describe, it, expect, vi, beforeEach } from 'vitest'
import { mount, flushPromises } from '@vue/test-utils'
import { createI18n } from 'vue-i18n'
import AdminAuditLogPage from '@/pages/adminDashboard/AdminAuditLogPage.vue'
import { ADMIN_SECTIONS } from '@/components/layout/adminSections.js'
import { AUDIT_ACTIONS, AUDIT_ENTITIES, actionKey } from '@/config/auditActions'
import en from '@/i18n/locales/en.json'
import mk from '@/i18n/locales/mk.json'
import sq from '@/i18n/locales/sq.json'

/**
 * The administrator's view of the audit log (IVA-8.3): the list, the server's
 * filters, paging and the details of one entry.
 */

const { getMock } = vi.hoisted(() => ({ getMock: vi.fn() }))

vi.mock('@/services/api', () => ({ api: { get: getMock } }))

const EVENT = '7b0c9d2e-1f3a-4b5c-8d6e-9f0a1b2c3d4e'

const ROW = {
  id: 'r1',
  occurredAt: '2026-12-23T10:00:00Z',
  actorId: 'user-42',
  actorRole: 'ADMIN,default-roles-event-app,offline_access,uma_authorization',
  action: 'PAYMENT_MARKED_PAID',
  entityType: 'Payment',
  entityId: 'pay-7',
  eventId: EVENT,
  details: { note: 'paid in the portal', amount: 1500 },
  ip: '203.0.113.9',
}

function answer(content = [ROW], { page = 0, totalPages = 1, totalElements = content.length } = {}) {
  return { success: true, message: null, data: { content, page, size: 50, totalElements, totalPages } }
}

function mountPage(locale = 'mk') {
  const i18n = createI18n({ legacy: false, locale, messages: { en, mk, sq } })
  return mount(AdminAuditLogPage, { global: { plugins: [i18n] } })
}

const lastParams = () => getMock.mock.calls.at(-1)[1].params

beforeEach(() => {
  getMock.mockReset()
})

describe('the audit log page', () => {
  it('asks for the first page without any blank filter', async () => {
    getMock.mockResolvedValue(answer())

    mountPage()
    await flushPromises()

    expect(getMock).toHaveBeenCalledWith('/admin/audit', { params: { page: 0, size: 50 } })
  })

  it('says a row in words, and keeps the codes and whole ids for its details', async () => {
    getMock.mockResolvedValue(answer())

    const page = mountPage()
    await flushPromises()

    const row = page.get('[data-testid="audit-row-r1"]').text()
    for (const part of ['Плаќање означено како платено', 'Плаќање', 'Администратор']) expect(row).toContain(part)
    for (const code of ['PAYMENT_MARKED_PAID', 'offline_access', EVENT]) expect(row).not.toContain(code)

    await page.get('[data-testid="audit-toggle-r1"]').trigger('click')
    const details = page.get('[data-testid="audit-details-r1"]').text()
    for (const part of ['user-42', 'offline_access', 'PAYMENT_MARKED_PAID', 'pay-7', EVENT, '203.0.113.9']) expect(details).toContain(part)
  })

  it('tells a person from the system, and marks an unreadable account the same way each time', async () => {
    const ana = '11111111-2222-4333-8444-555555555555'
    getMock.mockResolvedValue(answer([
      { ...ROW, id: 'a', actorId: ana, actorName: 'Ана Пример' }, { ...ROW, id: 'b', actorId: ana, actorName: null },
      { ...ROW, id: 'c', actorId: 'system:payment-reconciliation', actorName: null, action: 'PAYMENT_EXPIRED' },
      { ...ROW, id: 'd', actorId: null }, { ...ROW, id: 'e', action: 'SOMETHING_NEW', entityType: 'Thing' },
    ]))
    const page = mountPage()
    await flushPromises()
    const cells = (id) => page.get(`[data-testid="audit-row-${id}"]`).findAll('td').map((cell) => cell.text())
    expect(cells('a')[3]).toContain('Ана Пример')
    expect(cells('b')[3]).toContain('Сметка 11111111')
    expect(cells('c').slice(1, 4)).toEqual(['Истечено плаќање', 'Плаќање', 'Систем'])
    expect(cells('d')[3]).toContain('Без сметка')
    expect(cells('e').slice(1, 3)).toEqual(['SOMETHING_NEW', 'Thing'])
  })

  it('has a name for every action and kind, in each language', () => {
    for (const { auditLog } of [en, mk, sq]) {
      expect(AUDIT_ACTIONS.filter((code) => !auditLog.actions[actionKey(code)])).toEqual([])
      expect(AUDIT_ENTITIES.filter((code) => !auditLog.entities[code])).toEqual([])
    }
  })

  it('says it is loading, then says so when nothing matches', async () => {
    getMock.mockResolvedValue(answer([]))

    const page = mountPage()
    expect(page.find('[data-testid="audit-loading"]').exists()).toBe(true)
    await flushPromises()

    expect(page.find('[data-testid="audit-loading"]').exists()).toBe(false)
    expect(page.get('[data-testid="audit-empty"]').text()).toBe('Нема записи за овие филтри.')
    expect(page.find('[data-testid="audit-table"]').exists()).toBe(false)
  })

  it('sends the filters that are filled in, the period as instants with the last day included', async () => {
    getMock.mockResolvedValue(answer())

    const page = mountPage()
    await flushPromises()
    await page.get('[data-testid="filter-eventId"]').setValue(` ${EVENT} `)
    await page.get('[data-testid="filter-action"]').setValue('PAYMENT_MARKED_PAID')
    await page.get('[data-testid="filter-entityType"]').setValue('payment')
    await page.get('[data-testid="filter-from"]').setValue('2026-12-01')
    await page.get('[data-testid="filter-to"]').setValue('2026-12-23')
    await page.get('[data-testid="audit-filters"]').trigger('submit')
    await flushPromises()

    expect(lastParams()).toEqual({
      page: 0,
      size: 50,
      eventId: EVENT,
      action: 'PAYMENT_MARKED_PAID',
      entityType: 'payment',
      from: new Date(2026, 11, 1).toISOString(),
      to: new Date(2026, 11, 24).toISOString(),
    })
  })

  it('refuses a period that ends before it starts, without asking the server', async () => {
    getMock.mockResolvedValue(answer())

    const page = mountPage()
    await flushPromises()
    await page.get('[data-testid="filter-from"]').setValue('2026-12-23')
    await page.get('[data-testid="filter-to"]').setValue('2026-12-01')
    await page.get('[data-testid="audit-filters"]').trigger('submit')
    await flushPromises()

    expect(getMock).toHaveBeenCalledTimes(1)
    expect(page.find('[data-testid="filter-error"]').exists()).toBe(true)
  })

  it('filters by an event from a click on its id', async () => {
    getMock.mockResolvedValue(answer())

    const page = mountPage()
    await flushPromises()
    await page.get('[data-testid="audit-toggle-r1"]').trigger('click')
    await page.get('[data-testid="audit-event-r1"]').trigger('click')
    await flushPromises()

    expect(lastParams()).toEqual({ page: 0, size: 50, eventId: EVENT })
    expect(page.get('[data-testid="filter-eventId"]').element.value).toBe(EVENT)
  })

  it('moves between pages and keeps the filters', async () => {
    getMock
      .mockResolvedValueOnce(answer([ROW], { totalPages: 3, totalElements: 120 }))
      .mockResolvedValueOnce(answer([ROW], { totalPages: 3, totalElements: 120 }))
      .mockResolvedValueOnce(answer([{ ...ROW, id: 'r2' }], { page: 1, totalPages: 3, totalElements: 120 }))

    const page = mountPage('en')
    await flushPromises()
    await page.get('[data-testid="filter-actorId"]').setValue('user-42')
    await page.get('[data-testid="audit-filters"]').trigger('submit')
    await flushPromises()

    expect(page.get('[data-testid="audit-prev"]').attributes('disabled')).toBeDefined()
    await page.get('[data-testid="audit-next"]').trigger('click')
    await flushPromises()

    expect(lastParams()).toEqual({ page: 1, size: 50, actorId: 'user-42' })
    expect(page.get('[data-testid="audit-page"]').text()).toBe('Page 2 of 3 · 120 in total')
    expect(page.find('[data-testid="audit-row-r2"]').exists()).toBe(true)
  })

  it('opens and closes the details of an entry as JSON', async () => {
    getMock.mockResolvedValue(answer([ROW, { ...ROW, id: 'r2', details: {} }]))

    const page = mountPage()
    await flushPromises()

    expect(page.find('[data-testid="audit-details-r1"]').exists()).toBe(false)
    await page.get('[data-testid="audit-toggle-r2"]').trigger('click')
    expect(page.get('[data-testid="audit-details-r2"]').find('pre').exists()).toBe(false)

    await page.get('[data-testid="audit-toggle-r1"]').trigger('click')
    expect(JSON.parse(page.get('[data-testid="audit-details-r1"] pre').text())).toEqual(ROW.details)

    await page.get('[data-testid="audit-toggle-r1"]').trigger('click')
    expect(page.find('[data-testid="audit-details-r1"]').exists()).toBe(false)
  })

  it('says so when the log cannot be read, instead of showing an empty one', async () => {
    getMock.mockRejectedValue(new Error('offline'))

    const page = mountPage()
    await flushPromises()

    expect(page.find('[role="alert"]').exists()).toBe(true)
    expect(page.find('[data-testid="audit-empty"]').exists()).toBe(false)
  })

  it('is in the admin navigation under the privilege the backend knows', () => {
    const item = ADMIN_SECTIONS.flatMap((section) => section.items).find((entry) => entry.path === 'audit-log')
    expect(item.privilege).toBe('admin:audit-log')
    for (const messages of [en, mk, sq]) expect(messages.admin.sidebar[item.key]).toBeTruthy()
  })
})
