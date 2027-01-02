import { beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { createI18n } from 'vue-i18n'
import mk from '@/i18n/locales/mk.json'

/** A file read for one agency is not written for another (AST-01). */
const api = vi.hoisted(() => ({ get: vi.fn(async () => ({ data: {} })), post: vi.fn() }))
vi.mock('@/services/api', () => ({ api, default: api }))

import GuestImportModal from '@/components/dashboard/guests/GuestImportModal.vue'
import ClientImportDialog from '@/components/agency/ClientImportDialog.vue'
import { checkAccount, goTo, rememberAccount } from '@/services/accountWatch'
import { wasImportInterrupted } from '@/services/importGuard'

const signIn = (sub, orgId) => localStorage.setItem('access_token', `h.${btoa(JSON.stringify({ sub, orgId, realm_access: { roles: ['AGENCY'] } }))}.s`)
const PREVIEWS = {
  guests: { context: 'c-1', newCount: 1, existingCount: 0, errorCount: 0, rows: [{ rowNumber: 2, name: 'Гостин од А', email: '', phone: '', tableName: '', child: null, status: 'NEW', issues: [] }] },
  clients: { context: 'c-2', hasName: true, columns: [], rows: [{ row: 2, name: 'Клиент од А', kind: 'PERSON', contacts: [], status: 'NEW', issues: [], by: [], missing: 0 }] },
}
const SCREENS = {
  guests: { component: GuestImportModal, props: { eventId: 'ev-1' }, text: mk.guestImport.errors.CONTEXT_CHANGED, sent: 'confirm' },
  clients: { component: ClientImportDialog, props: {}, text: mk.clientFiles.errors.CONTEXT_CHANGED, sent: 'confirm' },
}

let wrapper
async function previewed(kind) {
  const answers = { preview: { data: PREVIEWS[kind] }, confirm: { data: { created: 1, filled: 0, unchanged: 0, rejected: 0, skipped: 0, people: 0 } } }
  api.post.mockImplementation(async (url) => {
    const answer = answers[url.split('/').pop()]
    if (answer instanceof Error) throw answer
    return answer
  })
  wrapper = mount(SCREENS[kind].component, {
    props: { open: true, ...SCREENS[kind].props },
    global: { plugins: [createI18n({ legacy: false, locale: 'mk', messages: { mk } })], stubs: { teleport: true } },
  })
  const input = wrapper.find('input[type="file"]')
  Object.defineProperty(input.element, 'files', { value: [new File(['x'], 'lista.csv')], configurable: true })
  await input.trigger('change')
  await flushPromises()
  expect(wrapper.text()).toContain(PREVIEWS[kind].rows[0].name)
  return answers
}
const confirms = () => api.post.mock.calls.filter(([url]) => url.endsWith('/confirm'))
async function confirm() {
  const buttons = wrapper.findAll('button').filter((one) => /^Увези|^Додади/.test(one.text()))
  await buttons.at(-1).trigger('click')
  await flushPromises()
}

beforeEach(() => {
  wrapper?.unmount()
  localStorage.clear()
  sessionStorage.clear()
  api.post.mockReset()
  window.history.replaceState(null, '', '/mk/agency/clients')
  goTo.replace = vi.fn()
  signIn('a', 'org-a')
  rememberAccount()
})

describe.each(['guests', 'clients'])('%s', (kind) => {
  it('are confirmed with the context of their preview', async () => {
    await previewed(kind)
    await confirm()
    expect(confirms()).toHaveLength(1)
    expect(confirms()[0][1].get('context')).toBe(PREVIEWS[kind].context)
  })

  it('send nothing and show nothing once another agency is signed in', async () => {
    await previewed(kind)
    signIn('a', 'org-b')
    await confirm()
    expect(confirms()).toHaveLength(0)
    expect(wrapper.text()).toContain(SCREENS[kind].text)
    expect(wrapper.text()).not.toContain(PREVIEWS[kind].rows[0].name)
  })

  it('say so too when it is the server that noticed', async () => {
    const answers = await previewed(kind)
    answers.confirm = Object.assign(new Error('x'), { errorCode: 'CONFLICT_IMPORT_CHANGED' })
    await confirm()
    expect(wrapper.text()).toContain(SCREENS[kind].text)
    expect(wrapper.text()).not.toContain(PREVIEWS[kind].rows[0].name)
  })

  it('tell whoever was importing why the page started over, once', async () => {
    await previewed(kind)
    signIn('b', 'org-b')
    expect(checkAccount()).toBe(true)
    expect(wasImportInterrupted()).toBe(true)
    expect(wasImportInterrupted()).toBe(false)
  })
})

it('a switch with no preview open says nothing', () => {
  signIn('b', 'org-b')
  expect(checkAccount()).toBe(true)
  expect(wasImportInterrupted()).toBe(false)
})
