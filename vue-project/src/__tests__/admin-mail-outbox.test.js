import { describe, it, expect, vi, beforeEach } from 'vitest'
import { mount, flushPromises } from '@vue/test-utils'
import { createI18n } from 'vue-i18n'
import AdminMailOutboxPage from '@/pages/adminDashboard/AdminMailOutboxPage.vue'
import en from '@/i18n/locales/en.json'
import mk from '@/i18n/locales/mk.json'
import sq from '@/i18n/locales/sq.json'

/**
 * The administrator's view of the mail queue (IVA-1.5): how much waits, what
 * failed and why, and "send again" for one failed mail.
 */

const { overviewMock, retryMock } = vi.hoisted(() => ({ overviewMock: vi.fn(), retryMock: vi.fn() }))

vi.mock('@/services/mailOutbox.service', () => ({
  mailOutboxService: { overview: overviewMock, retry: retryMock },
}))

const KINDS = ['RSVP_REMINDER', 'ANNOUNCEMENT', 'POST_EVENT', 'INQUIRY_REMINDER', 'NOTIFICATION', 'VIDEO_READY', 'VIDEO_FAILED', 'RSVP_RECEIVED', 'GIFT', 'VENDOR_PLAN', 'SAVE_THE_DATE', 'MARKETING']
const CAUSES = ['ADDRESS', 'ACCESS', 'BUSY', 'DOWN', 'NO_ANSWER', 'OTHER']
const STATUSES = ['PENDING', 'SENT', 'FAILED', 'SKIPPED']

const FAILED = {
  id: 'a1',
  kind: 'RSVP_REMINDER',
  to: 'z***@example.com',
  cause: 'ADDRESS',
  reason: 'ZeptoMail 400: Invalid address',
  attempts: 1,
  createdAt: '2026-12-23T10:00:00Z',
}

function overview(failed = [FAILED]) {
  return { data: { counts: { PENDING: 3, SENT: 120, FAILED: failed.length, SKIPPED: 2 }, failed } }
}

function mountPage(locale = 'mk') {
  const i18n = createI18n({ legacy: false, locale, messages: { en, mk, sq } })
  return mount(AdminMailOutboxPage, { global: { plugins: [i18n] } })
}

beforeEach(() => {
  overviewMock.mockReset()
  retryMock.mockReset()
})

describe('the mail queue page', () => {
  it('shows how many mails are in each status', async () => {
    overviewMock.mockResolvedValue(overview())

    const page = mountPage()
    await flushPromises()

    expect(page.get('[data-testid="count-PENDING"]').text()).toContain('3')
    expect(page.get('[data-testid="count-SENT"]').text()).toContain('120')
    expect(page.get('[data-testid="count-FAILED"]').text()).toContain('1')
    expect(page.get('[data-testid="count-SKIPPED"]').text()).toContain('2')
  })

  it('lists a failed mail with its kind in words, the masked recipient and the reason', async () => {
    overviewMock.mockResolvedValue(overview())

    const page = mountPage()
    await flushPromises()

    const row = page.get('tbody tr').text()
    expect(row).toContain('Потсетник за одговор')
    expect(row).toContain('z***@example.com')
    expect(row).toContain('најчесто поради погрешна адреса')
    expect(row).toContain('ZeptoMail 400: Invalid address')
  })

  it('says what „Испратени“ counts and since when, and offers no retry that would be skipped (AD-14)', async () => {
    overviewMock.mockResolvedValue(overview([{ ...FAILED, expired: true }]))

    const page = mountPage()
    await flushPromises()

    expect(page.get('[data-testid="count-SENT"]').text()).toMatch(/Предадени на сервисот.*30 дена/)
    expect(page.find('tbody button').exists()).toBe(false)
    expect(page.get('tbody').text()).toContain('Постара од 48 часа')
  })

  it('"Прати пак" asks for that mail again and reloads the list', async () => {
    overviewMock.mockResolvedValueOnce(overview()).mockResolvedValueOnce(overview([]))
    retryMock.mockResolvedValue({})

    const page = mountPage()
    await flushPromises()
    await page.get('tbody button').trigger('click')
    await flushPromises()

    expect(retryMock).toHaveBeenCalledWith('a1')
    expect(overviewMock).toHaveBeenCalledTimes(2)
    expect(page.find('tbody').exists()).toBe(false)
    expect(page.text()).toContain('Нема пропаднати пораки.')
  })

  it('says so when the queue cannot be read, instead of showing an empty one', async () => {
    overviewMock.mockRejectedValue(new Error('offline'))

    const page = mountPage()
    await flushPromises()

    expect(page.find('[role="alert"]').exists()).toBe(true)
    expect(page.find('[data-testid="count-PENDING"]').exists()).toBe(false)
  })

  it('has every status and kind worded in all three languages', () => {
    for (const messages of [en, mk, sq]) {
      for (const status of STATUSES) expect(messages.mailOutbox.status[status], status).toBeTruthy()
      for (const status of STATUSES) expect(messages.mailOutbox.means[status], status).toBeTruthy()
      for (const cause of CAUSES) expect(messages.mailOutbox.cause[cause], cause).toBeTruthy()
      for (const kind of KINDS) expect(messages.mailOutbox.kind[kind], kind).toBeTruthy()
    }
  })
})
