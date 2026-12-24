import { beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import i18n from '@/i18n'
import mk from '@/i18n/locales/mk.json'
import sq from '@/i18n/locales/sq.json'
import en from '@/i18n/locales/en.json'
import { passwordProblems } from '@/utils/passwordRules'

const { account, auth, replace } = vi.hoisted(() => ({
  account: { get: vi.fn(), update: vi.fn(), deletionPreview: vi.fn(), delete: vi.fn() },
  auth: {
    changeOwnPassword: vi.fn(),
    refreshAccessToken: vi.fn(),
    logout: vi.fn(),
    emailLang: () => 'mk',
  },
  replace: vi.fn(),
}))

vi.mock('@/services/account.service', () => ({ accountService: account }))
vi.mock('@/services/auth.service', () => auth)
vi.mock('vue-router', async (original) => ({
  ...(await original()),
  useRoute: () => ({ params: { lang: 'mk' } }),
  useRouter: () => ({ replace }),
}))

import ProfileForm from '@/components/account/ProfileForm.vue'
import PasswordForm from '@/components/account/PasswordForm.vue'
import DeleteAccountSection from '@/components/account/DeleteAccountSection.vue'

const EMAIL = 'ana@example.com'
const person = (over = {}) => ({
  firstName: 'Ана', lastName: 'Петрова', email: EMAIL, language: 'mk', hasPassword: true, ...over,
})
const show = (component, props) => mount(component, {
  props,
  global: { plugins: [i18n], stubs: { teleport: true, transition: false } },
})
const at = (wrapper, id) => wrapper.find(`[data-testid="${id}"]`)

beforeEach(() => {
  vi.clearAllMocks()
  i18n.global.locale.value = 'mk'
  auth.refreshAccessToken.mockResolvedValue({})
})

describe('own details', () => {
  it('saves the name and takes a fresh token, which is where the sidebar reads it', async () => {
    account.update.mockResolvedValue(person({ firstName: 'Јана' }))
    const w = show(ProfileForm, { account: person() })
    await at(w, 'account-first-name').setValue('Јана')
    await w.find('form').trigger('submit')
    await flushPromises()

    expect(account.update).toHaveBeenCalledWith(expect.objectContaining({ firstName: 'Јана', language: 'mk' }))
    expect(auth.refreshAccessToken).toHaveBeenCalled()
    expect(w.text()).toContain('Зачувано')
  })

  it('is still saved when the token cannot be refreshed', async () => {
    account.update.mockResolvedValue(person())
    auth.refreshAccessToken.mockRejectedValue(new Error('x'))
    const w = show(ProfileForm, { account: person() })
    await w.find('form').trigger('submit')
    await flushPromises()
    expect(w.text()).toContain('Зачувано')
  })

  it('needs both names', async () => {
    const w = show(ProfileForm, { account: person() })
    await at(w, 'account-last-name').setValue('  ')
    expect(at(w, 'account-save').attributes('disabled')).toBeDefined()
  })
})

describe('password', () => {
  const fill = async (w, current, next, repeat) => {
    await at(w, 'password-current').setValue(current)
    await at(w, 'password-next').setValue(next)
    await at(w, 'password-repeat').setValue(repeat)
  }

  it('has nothing to change for somebody who signs in with Google', () => {
    const w = show(PasswordForm, { account: person({ hasPassword: false }) })
    expect(at(w, 'account-google').text()).toBe('Се најавувате преку Google')
    expect(w.find('form').exists()).toBe(false)
  })

  it('waits for a strong password typed twice', async () => {
    const w = show(PasswordForm, { account: person() })
    await fill(w, 'old', 'weak', 'weak')
    expect(at(w, 'password-save').attributes('disabled')).toBeDefined()
    await fill(w, 'old', 'Nova-1234!', 'Nova-1234')
    expect(at(w, 'password-save').attributes('disabled')).toBeDefined()
    await fill(w, 'old', 'Nova-1234!', 'Nova-1234!')
    expect(at(w, 'password-save').attributes('disabled')).toBeUndefined()
  })

  it('sends it in the language of their messages and empties the fields', async () => {
    auth.changeOwnPassword.mockResolvedValue()
    const w = show(PasswordForm, { account: person({ language: 'sq' }) })
    await fill(w, 'old', 'Nova-1234!', 'Nova-1234!')
    await w.find('form').trigger('submit')
    await flushPromises()
    expect(auth.changeOwnPassword).toHaveBeenCalledWith(
      { email: EMAIL, currentPassword: 'old', newPassword: 'Nova-1234!', lang: 'sq' })
    expect(w.text()).toContain('Лозинката е променета')
    expect(at(w, 'password-current').element.value).toBe('')
  })

  it('says when the current one is wrong', async () => {
    auth.changeOwnPassword.mockRejectedValue({ status: 401 })
    const w = show(PasswordForm, { account: person() })
    await fill(w, 'old', 'Nova-1234!', 'Nova-1234!')
    await w.find('form').trigger('submit')
    await flushPromises()
    expect(w.text()).toContain('Тековната лозинка не е точна.')
  })

  it('says to wait about 15 minutes after too many attempts (429)', async () => {
    auth.changeOwnPassword.mockRejectedValue({ status: 429 })
    const w = show(PasswordForm, { account: person() })
    await fill(w, 'old', 'Nova-1234!', 'Nova-1234!')
    await w.find('form').trigger('submit')
    await flushPromises()
    expect(w.text()).toContain('Премногу обиди. Обидете се повторно за околу 15 минути.')
  })

  it('names every rule a password breaks', () => {
    expect(passwordProblems('')).toEqual(['length', 'uppercase', 'lowercase', 'digit', 'special'])
    expect(passwordProblems('Nova-1234!')).toEqual([])
    expect(passwordProblems('nova1234')).toEqual(['uppercase', 'special'])
  })
})

describe('deleting', () => {
  const preview = (over = {}) => ({
    events: 2, guests: 120, agencyName: null, vendorName: null, detachedEvents: 0,
    keptPayments: 1, activeEvents: [], blockedBy: null, ...over,
  })
  const open = async (over) => {
    account.deletionPreview.mockResolvedValue(preview(over))
    const w = show(DeleteAccountSection, { email: EMAIL })
    await at(w, 'account-delete').trigger('click')
    await flushPromises()
    return w
  }

  it('says exactly what goes, and opens only once the address matches', async () => {
    account.delete.mockResolvedValue()
    const w = await open()
    expect(w.text()).toContain('настани: 2, со гостите (вкупно 120)')
    expect(at(w, 'delete-confirm').attributes('disabled')).toBeDefined()
    await at(w, 'delete-email').setValue('nekoj@example.com')
    expect(at(w, 'delete-confirm').attributes('disabled')).toBeDefined()
    await at(w, 'delete-email').setValue(' Ana@Example.com ')
    await at(w, 'delete-confirm').trigger('click')
    await flushPromises()

    expect(account.delete).toHaveBeenCalledTimes(1)
    expect(auth.logout).toHaveBeenCalledTimes(1)
    expect(replace.mock.invocationCallOrder[0]).toBeLessThan(auth.logout.mock.invocationCallOrder[0])
    expect(replace).toHaveBeenCalledWith({ name: 'accountDeleted', params: { lang: 'mk' } })
  })

  it('warns about a paid event still to come', async () => {
    const w = await open({ activeEvents: [{ name: 'Ана и Марко', date: '2027-06-12' }] })
    expect(at(w, 'delete-active').text()).toContain('Ана и Марко, 12.06.2027')
  })

  it.each(['AGENCY_HAS_MEMBERS', 'VENDOR_HAS_BOOKINGS', 'PLATFORM_ADMIN'])('explains %s instead of a button', async (blockedBy) => {
    const w = await open({ blockedBy })
    expect(at(w, 'delete-blocked').text()).toBe(mk.account.delete.blocked[blockedBy])
    expect(at(w, 'delete-confirm').exists()).toBe(false)
  })

  it('stays, signed in, when the server refuses', async () => {
    account.delete.mockRejectedValue(new Error('Бришењето веќе е во тек.'))
    const w = await open()
    await at(w, 'delete-email').setValue(EMAIL)
    await at(w, 'delete-confirm').trigger('click')
    await flushPromises()
    expect(w.text()).toContain('Бришењето веќе е во тек.')
    expect(auth.logout).not.toHaveBeenCalled()
  })
})

it('has the same texts in three languages', () => {
  const keys = (value, path = '') => (typeof value === 'string' ? [path]
    : Object.entries(value).flatMap(([key, inner]) => keys(inner, `${path}.${key}`)))
  expect(keys(sq.account)).toEqual(keys(mk.account))
  expect(keys(en.account)).toEqual(keys(mk.account))
})
