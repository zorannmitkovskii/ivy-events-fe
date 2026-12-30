import { describe, it, expect, vi, beforeEach } from 'vitest'
import { mount, flushPromises } from '@vue/test-utils'
import { createI18n } from 'vue-i18n'
import mk from '@/i18n/locales/mk.json'
import sq from '@/i18n/locales/sq.json'
import en from '@/i18n/locales/en.json'

/** Importing a guest list from a spreadsheet (FD-01, TD-01). */

const api = vi.hoisted(() => ({ get: vi.fn(), post: vi.fn() }))
vi.mock('@/services/api', () => ({ api, default: api }))

import GuestImportModal from '@/components/dashboard/guests/GuestImportModal.vue'
import GuestImportPreview from '@/components/dashboard/guests/GuestImportPreview.vue'
import GuestsToolbar from '@/components/dashboard/guests/GuestsToolbar.vue'
import GuestsPage from '@/pages/dashboard/GuestsPage.vue'
import { useToast } from '@/composables/useToast'
import { onboardingStore } from '@/store/onboarding.store'

const plugin = (locale = 'mk') => createI18n({ legacy: false, locale, messages: { mk, sq, en } })

const row = (rowNumber, status, extra = {}) => ({
  rowNumber, name: `Гостин ${rowNumber}`, email: '', phone: '', tableName: '', child: null, status, issues: [], ...extra,
})
const PREVIEW = {
  newCount: 2, existingCount: 1, errorCount: 1,
  rows: [
    row(2, 'NEW'),
    row(3, 'EXISTS'),
    row(4, 'NEW', { issues: [{ code: 'SHARED_CONTACT', params: { name: 'Ана', row: 2 } }] }),
    row(5, 'ERROR', { name: '', issues: [{ code: 'NAME_MISSING', params: {} }] }),
  ],
}

const xlsx = (name = 'gosti.xlsx', size = 10) => {
  const file = new File(['x'], name)
  Object.defineProperty(file, 'size', { value: size })
  return file
}

const answers = (byStep) => api.post.mockImplementation((url) => {
  const answer = byStep[url.split('/').pop()]
  return answer instanceof Error ? Promise.reject(answer) : Promise.resolve(answer)
})

function openDialog(locale) {
  return mount(GuestImportModal, {
    props: { open: true, eventId: 'ev-1' },
    global: { plugins: [plugin(locale)], stubs: { teleport: true } },
  })
}

async function pick(wrapper, file) {
  const input = wrapper.find('[data-testid="import-file"]')
  Object.defineProperty(input.element, 'files', { value: [file], configurable: true })
  await input.trigger('change')
  await flushPromises()
}

const find = (wrapper, id) => wrapper.find(`[data-testid="${id}"]`)

beforeEach(() => {
  api.get.mockReset()
  api.get.mockResolvedValue(null)
  api.post.mockReset()
  useToast().clear()
})

describe('the import dialog', () => {
  it('sends the file as a form, not as JSON, in the language of the screen', async () => {
    answers({ preview: { data: PREVIEW } })
    const file = xlsx()
    await pick(openDialog('sq'), file)

    const [url, body, config] = api.post.mock.calls[0]
    expect(url).toBe('/events/ev-1/guests/import/preview')
    expect(body.get('file')).toBeInstanceOf(File)
    expect(config.params).toEqual({ lang: 'sq' })
    expect(config.headers).toEqual({ 'Content-Type': undefined })
  })

  it('shows what would happen, then imports and reports the counts', async () => {
    answers({ preview: { data: PREVIEW }, confirm: { data: { created: 2, filled: 1, unchanged: 0, rejected: 1 } } })
    const wrapper = openDialog()
    await pick(wrapper, xlsx())

    expect(find(wrapper, 'import-summary').text()).toBe('2 нови · 1 постојат · 1 со грешка')
    expect(find(wrapper, 'import-confirm').text()).toBe('Увези 3 гости')
    expect(wrapper.emitted('imported')).toBeUndefined()

    await find(wrapper, 'import-confirm').trigger('click')
    await flushPromises()

    expect(wrapper.emitted('imported')[0][0]).toMatchObject({ created: 2, filled: 1 })
    expect(wrapper.emitted('close')).toHaveLength(1)
  })

  it('cannot import a file with nothing to import', async () => {
    answers({ preview: { data: { newCount: 0, existingCount: 0, errorCount: 1, rows: [PREVIEW.rows[3]] } } })
    const wrapper = openDialog()
    await pick(wrapper, xlsx())

    expect(find(wrapper, 'import-confirm').attributes('disabled')).toBeDefined()
    expect(find(wrapper, 'import-errors').exists()).toBe(true)
  })

  it('says why the server refused the file', async () => {
    answers({ preview: Object.assign(new Error('x'), { validationErrors: { file: 'NO_NAME_COLUMN' } }) })
    const wrapper = openDialog()
    await pick(wrapper, xlsx())

    expect(find(wrapper, 'import-error').text()).toBe(mk.guestImport.errors.NO_NAME_COLUMN)
    expect(find(wrapper, 'import-file').exists()).toBe(true)
  })

  it('refuses a wrong type or a huge file without sending it', async () => {
    const wrapper = openDialog()
    await pick(wrapper, xlsx('gosti.pdf'))
    expect(find(wrapper, 'import-error').text()).toBe(mk.guestImport.errors.TYPE_UNSUPPORTED)
    await pick(wrapper, xlsx('gosti.xlsx', 6 * 1024 * 1024))
    expect(find(wrapper, 'import-error').text()).toBe(mk.guestImport.errors.TOO_LARGE)
    expect(api.post).not.toHaveBeenCalled()
  })

  it('asks only about columns nobody recognised, and sends the choice with every step (AG-09)', async () => {
    const columns = [
      { index: 0, header: 'Кој', field: null, sample: 'Ана' },
      { index: 1, header: 'Е-пошта', field: 'EMAIL', sample: 'a@b.mk' },
      { index: 2, header: 'Моб. тел', field: null, sample: '070111222' },
    ]
    answers({ preview: { data: { ...PREVIEW, rows: [], newCount: 0, existingCount: 0, errorCount: 0, hasName: false, columns } } })
    const wrapper = openDialog()
    await pick(wrapper, xlsx())

    expect(find(wrapper, 'import-columns').text()).toContain(mk.guestImport.columns.needName)
    expect(find(wrapper, 'import-column-1').exists()).toBe(false)
    expect(find(wrapper, 'import-summary').exists()).toBe(false)
    expect(find(wrapper, 'import-confirm').attributes('disabled')).toBeDefined()
    const offered = find(wrapper, 'import-column-0').findAll('option').map((o) => o.element.value)
    expect(offered).toContain('NAME')
    expect(offered).not.toContain('EMAIL')

    const named = columns.map((c) => (c.index === 0 ? { ...c, field: 'NAME' } : c))
    answers({
      preview: { data: { ...PREVIEW, hasName: true, columns: named } },
      confirm: { data: { created: 2, filled: 1, unchanged: 0, rejected: 1 } },
    })
    await find(wrapper, 'import-column-0').setValue('NAME')
    await flushPromises()
    expect(api.post.mock.calls.at(-1)[2].params).toEqual({ lang: 'mk', column: '0:NAME' })
    expect(find(wrapper, 'import-column-0').element.value).toBe('NAME')
    expect(find(wrapper, 'import-columns').text()).toContain(mk.guestImport.columns.body)

    await find(wrapper, 'import-confirm').trigger('click')
    await flushPromises()
    expect(api.post.mock.calls.at(-1)[2].params).toEqual({ lang: 'mk', column: '0:NAME' })
    expect(wrapper.emitted('imported')).toHaveLength(1)
  })

  it('asks about possible duplicates and sends what was decided, once for each confirmation (AG-10)', async () => {
    const asks = (n, choice, code) => row(n, choice === 'ADD' ? 'NEW' : 'EXISTS', { choice, issues: [{ code, params: { name: 'Ана' } }] })
    answers({
      preview: { data: { newCount: 1, existingCount: 2, errorCount: 0, rows: [row(2, 'NEW'), asks(3, 'SKIP', 'NAME_ONLY'), asks(4, 'SKIP', 'NAME_ONLY'), asks(5, 'ADD', 'NAMESAKE')] } },
      confirm: new Error('network'),
    })
    const wrapper = openDialog()
    await pick(wrapper, xlsx())
    expect(find(wrapper, 'import-confirm').text()).toBe('Увези 2 гости')
    expect(find(wrapper, 'import-summary').text().replace(/\s+/g, ' ')).toBe('2 нови · 0 постојат · 0 со грешка · 2 се прескокнуваат')

    const sent = () => { const body = api.post.mock.calls.at(-1)[1]; return [body.get('decision'), body.get('importId')] }
    await find(wrapper, 'import-all-LINK').trigger('click')
    await find(wrapper, 'import-choice-5').setValue('ADD')
    expect(find(wrapper, 'import-confirm').text()).toBe('Увези 4 гости')
    await find(wrapper, 'import-confirm').trigger('click')
    await flushPromises()
    const [decision, id] = sent()
    expect(decision).toBe('3:LINK,4:LINK,5:ADD')
    expect(id).toBeTruthy()

    await find(wrapper, 'import-confirm').trigger('click')
    await flushPromises()
    expect(sent()).toEqual([decision, id])

    await find(wrapper, 'import-choice-3').setValue('SKIP')
    await find(wrapper, 'import-confirm').trigger('click')
    await flushPromises()
    expect(sent()[0]).toBe('3:SKIP,4:LINK,5:ADD')
    expect(sent()[1]).not.toBe(id)
  })

  it('says what the agency package allows apart from the limit of a file (AG-09)', async () => {
    api.get.mockResolvedValue({ data: { state: 'DRAFT', used: 2, limit: 5 } })
    const wrapper = openDialog()
    await flushPromises()
    expect(find(wrapper, 'import-places').text()).toContain('Активни настани: 2 од 5')
    expect(find(wrapper, 'import-places').text()).toContain(mk.guestImport.places.draft)
    expect(wrapper.text()).toContain('5.000')

    api.get.mockResolvedValue({ data: { state: null, used: 0, limit: null } })
    const couple = openDialog()
    await flushPromises()
    expect(find(couple, 'import-places').exists()).toBe(false)
  })

  it('stays open with the preview when the import fails', async () => {
    answers({ preview: { data: PREVIEW }, confirm: new Error('network') })
    const wrapper = openDialog()
    await pick(wrapper, xlsx())
    await find(wrapper, 'import-confirm').trigger('click')
    await flushPromises()

    expect(find(wrapper, 'import-error').text()).toBe(mk.guestImport.errors.IMPORT_FAILED)
    expect(find(wrapper, 'import-confirm').attributes('disabled')).toBeUndefined()
    expect(wrapper.emitted('close')).toBeUndefined()
  })

  it('does not close or import twice while importing', async () => {
    let finish
    api.post.mockResolvedValueOnce({ data: PREVIEW })
      .mockImplementationOnce(() => new Promise((resolve) => { finish = resolve }))
    const wrapper = openDialog()
    await pick(wrapper, xlsx())
    await find(wrapper, 'import-confirm').trigger('click')
    await find(wrapper, 'import-confirm').trigger('click')
    await wrapper.find('.ivy-modal__close').trigger('click')

    expect(api.post).toHaveBeenCalledTimes(2)
    expect(wrapper.emitted('close')).toBeUndefined()
    finish({ data: { created: 2, filled: 0, unchanged: 1, rejected: 1 } })
    await flushPromises()
    expect(wrapper.emitted('close')).toHaveLength(1)
  })
})

describe('the preview', () => {
  const mountPreview = (preview) => mount(GuestImportPreview, { props: { preview }, global: { plugins: [plugin()] } })

  it('puts the errors first and explains each row', () => {
    const rows = mountPreview(PREVIEW).findAll('[data-testid="import-row"]')
    expect(rows.map((r) => r.find('.num').text().replace(/\D/g, ''))).toEqual(['5', '2', '3', '4'])
    expect(rows[0].text()).toContain('Нема име')
    expect(rows[3].text()).toContain('Ист контакт како Ана (ред 2)')
  })

  it('shows companions, the reply and the group, and says why (AG-09)', () => {
    const text = mountPreview({ newCount: 1, existingCount: 0, errorCount: 0, rows: [row(2, 'NEW', {
      companions: 2, reply: 'CONFIRMED', householdName: 'Кумови',
      issues: [{ code: 'NAMESAKE', params: { name: 'Ана', row: 4 } }],
    })] }).text()
    for (const part of ['+2 придружници', 'Потврден', 'Кумови', 'Можен дупликат: Ана е и во ред 4']) expect(text).toContain(part)
  })

  it('filters by status and shows fifty rows a page', async () => {
    const rows = Array.from({ length: 120 }, (_, i) => row(i + 2, i < 60 ? 'NEW' : 'EXISTS'))
    const wrapper = mountPreview({ rows, newCount: 60, existingCount: 60, errorCount: 0 })
    expect(wrapper.findAll('[data-testid="import-row"]')).toHaveLength(50)
    await find(wrapper, 'import-filter-ERROR').trigger('click')
    expect(wrapper.findAll('[data-testid="import-row"]')).toHaveLength(0)
    await find(wrapper, 'import-filter-EXISTS').trigger('click')
    expect(wrapper.findAll('[data-testid="import-row"]')).toHaveLength(50)
  })
})

describe('the guests page', () => {
  it('offers the import only where there is an event', () => {
    const toolbar = (canImport) => mount(GuestsToolbar, {
      props: { modelValue: { q: '', rsvp: 'all', table: 'all' }, hasGuests: true, canImport }, global: { plugins: [plugin()] },
    })
    expect(find(toolbar(true), 'guests-import').text()).toBe('Увези гости')
    expect(find(toolbar(false), 'guests-import').exists()).toBe(false)
  })

  it('offers it on an empty list, says what was imported and reloads', async () => {
    onboardingStore.eventId = 'ev-1'
    api.get.mockResolvedValue([])
    const { createRouter, createMemoryHistory } = await import('vue-router')
    const router = createRouter({
      history: createMemoryHistory(),
      routes: [
        { path: '/', component: { template: '<div />' } },
        { path: '/links', name: 'dashboard.invitation-links', component: { template: '<div />' } },
      ],
    })
    const wrapper = mount(GuestsPage, { global: { plugins: [plugin(), router], stubs: { teleport: true } } })
    await flushPromises()

    await find(wrapper, 'guests-empty-import').trigger('click')
    expect(find(wrapper, 'guest-import').exists()).toBe(true)

    const loads = api.get.mock.calls.length
    wrapper.findComponent(GuestImportModal).vm.$emit('imported', { created: 120, filled: 8, unchanged: 2, skipped: 3 })
    await flushPromises()

    expect(useToast().toasts.at(-1).message).toBe('Додадени 120, поврзани 10, прескокнати 3.')
    expect(api.get.mock.calls.length).toBeGreaterThan(loads)
    onboardingStore.eventId = ''
  })
})

describe('the texts', () => {
  const keys = (o, p = '') => Object.entries(o).flatMap(([k, v]) => (typeof v === 'object' ? keys(v, `${p}${k}.`) : [p + k]))
  it('exist in all three languages', () => {
    expect(keys(sq.guestImport)).toEqual(keys(mk.guestImport))
    expect(keys(en.guestImport)).toEqual(keys(mk.guestImport))
  })
})
