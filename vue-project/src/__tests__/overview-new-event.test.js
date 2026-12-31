import { describe, it, expect, vi, beforeEach } from 'vitest'
import { defineComponent, h, nextTick } from 'vue'
import { mount, flushPromises } from '@vue/test-utils'

/*
 * Production, a brand-new event: the overview showed "Подготвеност 85%", the
 * demo's "Next milestone is final fitting", "0 Adults · 0 Children" and a
 * budget in euros. The server sends the completion as `percent`; the page
 * read `completionPercent`, never found it and kept the demo.
 */
vi.mock('@/services/events.service', () => ({
  eventsService: { getById: vi.fn(async () => ({ name: 'Ана & Марко', status: 'DRAFT', date: '2027-09-18T17:00:00' })) },
}))
vi.mock('@/services/tasks.service', () => ({
  tasksService: {
    getUpcoming: vi.fn(async () => [{ id: 't1', title: 'Резервирај сала', dueDate: null }]),
    getCompletionPercent: vi.fn(async () => ({ percent: 0 })),
  },
}))
vi.mock('@/services/guests.service', () => ({
  guestsService: {
    getStatusCounts: vi.fn(async () => ({ confirmed: 1 })),
    getCount: vi.fn(async () => ({ total: 1, adults: 1, children: 0 })),
  },
}))
vi.mock('@/services/budgets.service', () => ({
  budgetsService: { list: vi.fn(async () => [{ amount: 500000, remainAmount: 500000, expensesByCategory: [] }]) },
}))
vi.mock('@/services/tables.service', () => ({ tablesService: { getTables: vi.fn(async () => []) } }))
vi.mock('@/services/media.service', () => ({ mediaService: { list: vi.fn(async () => []) } }))

const { onboardingStore } = await import('@/store/onboarding.store')
const { useOverview, formatDue } = await import('@/composables/useOverview')
const i18n = (await import('@/i18n')).default

function run() {
  let state
  const C = defineComponent({ setup() { state = useOverview(); return () => h('div') } })
  mount(C, { global: { plugins: [i18n] } })
  return () => state
}

describe('overview of a new event', () => {
  beforeEach(() => {
    i18n.global.locale.value = 'mk'
    onboardingStore.eventId = '830bcc55-a50a-4f5f-a013-be1d74581d5a'
  })

  it('starts from zero, never from the demo', () => {
    const state = run()()
    expect(state.overview.value.progress).toBe(0)
    expect(state.overview.value.progressMessage).not.toMatch(/final fitting|85/)
    expect(state.event.value.name).not.toMatch(/Eleanor/)
  })

  it('reads the server\'s `percent`, in Macedonian, with denars', async () => {
    const get = run()
    await flushPromises(); await nextTick()
    const { overview } = get()
    expect(overview.value.progress).toBe(0)
    expect(overview.value.progressMessage).toBe('Завршени се 0% од задачите.')
    expect(overview.value.guestsMeta.map((m) => m.label)).toEqual(['возрасни', 'деца'])
    expect(overview.value.budget.currency).toBe('MKD')
  })

  it('writes the task deadlines in the page language', () => {
    const noonIn = (days) => { const d = new Date(); d.setDate(d.getDate() + days); d.setHours(12, 0, 0, 0); return d.toISOString() }
    expect(formatDue(noonIn(3))).toBe('Рок за 3 дена')
    // By the day, whatever the hour is now.
    expect(formatDue(noonIn(0))).toBe('Рок: денес')
    expect(formatDue(noonIn(1))).toBe('Рок: утре')
    expect(formatDue(new Date(Date.now() - 86400000 * 2).toISOString())).toBe('Задоцнето')
  })
})
