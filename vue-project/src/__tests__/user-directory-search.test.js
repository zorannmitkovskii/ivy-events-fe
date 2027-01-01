import RowMenu from '@/components/admin/RowMenu.vue'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { createI18n } from 'vue-i18n'
import UserDirectory from '@/components/users/UserDirectory.vue'
import ListPager from '@/components/ui/ListPager.vue'
import en from '@/i18n/locales/en.json'

/** The server searches and pages; the editor stays closed until the user has arrived. */

const svc = vi.hoisted(() => ({
  getAdminUsersPage: vi.fn(), getAdminUser: vi.fn(), createAdminUser: vi.fn(),
  updateAdminUser: vi.fn(), deleteUser: vi.fn(), getAllAgencies: vi.fn(),
}))
vi.mock('@/services/userService', () => svc)
vi.mock('@/services/events.service', () => ({ eventsService: { getAll: () => Promise.resolve([]) } }))

const i18n = createI18n({ legacy: false, locale: 'en', messages: { en } })
const people = (from, count) => Array.from({ length: count }, (_, i) => ({
  id: `u${from + i}`, firstName: `Name${from + i}`, lastName: 'X', email: `u${from + i}@x.mk`, roles: ['USER'],
}))
const later = () => { let resolve, reject; const promise = new Promise((a, b) => { resolve = a; reject = b }); return { promise, resolve, reject } }

let wrapper
async function open() {
  wrapper = mount(UserDirectory, {
    props: { title: 'Users', roleOptions: ['ADMIN', 'USER'] }, global: { plugins: [i18n] },
  })
  await flushPromises()
  return wrapper
}
const type = (text) => wrapper.find('input[type="text"], input[type="search"]').setValue(text)

beforeEach(() => {
  sessionStorage.clear()
  vi.clearAllMocks()
  vi.useFakeTimers()
  svc.getAdminUsersPage.mockResolvedValue({ items: people(1, 2), nextFirst: 2, hasMore: false })
})
afterEach(() => { wrapper?.unmount(); vi.useRealTimers() })

/** Runs one action of a row's menu. */
const act = async (row, key) => {
  wrapper.findAllComponents(RowMenu)[row].props('actions').find((action) => action.key === key).run()
  await wrapper.vm.$nextTick()
}

describe('searching users', () => {
  it('asks the server once, after the typing stops', async () => {
    await open()
    await type('an'); await type('ana ')
    expect(svc.getAdminUsersPage).toHaveBeenCalledTimes(1)
    vi.advanceTimersByTime(300)
    await flushPromises()
    expect(svc.getAdminUsersPage).toHaveBeenCalledTimes(2)
    expect(svc.getAdminUsersPage).toHaveBeenLastCalledWith({ search: 'ana' }, 0)
  })

  it('drops a slow answer to an earlier search', async () => {
    await open()
    const slow = later()
    svc.getAdminUsersPage.mockReturnValueOnce(slow.promise)
      .mockResolvedValueOnce({ items: people(50, 1), nextFirst: 1, hasMore: false })
    await type('a'); vi.advanceTimersByTime(300)
    await type('b'); vi.advanceTimersByTime(300)
    await flushPromises()
    slow.resolve({ items: people(90, 1), nextFirst: 1, hasMore: false })
    await flushPromises()
    expect(wrapper.text()).toContain('Name50')
    expect(wrapper.text()).not.toContain('Name90')
  })

  it('loads the next part only when somebody pages past what is loaded', async () => {
    svc.getAdminUsersPage.mockResolvedValueOnce({ items: people(1, 20), nextFirst: 100, hasMore: true })
      .mockResolvedValueOnce({ items: people(21, 5), nextFirst: 105, hasMore: false })
    await open()
    const pager = wrapper.findComponent(ListPager)
    expect(pager.props()).toMatchObject({ totalPages: 3, total: 20, more: true })
    expect(pager.text()).toContain('20+')

    pager.vm.$emit('update:page', 2)
    await flushPromises()
    expect(svc.getAdminUsersPage).toHaveBeenCalledTimes(1)

    pager.vm.$emit('update:page', 3)
    await flushPromises()
    expect(svc.getAdminUsersPage).toHaveBeenLastCalledWith({}, 100)
    expect(wrapper.text()).toContain('Name21')
    expect(wrapper.findComponent(ListPager).props()).toMatchObject({ totalPages: 3, total: 25, more: false })
  })
})

describe('editing before the user has loaded', () => {
  it('keeps the fields and Save closed until the roles are known', async () => {
    const answer = later()
    svc.getAdminUser.mockReturnValue(answer.promise)
    await open()
    await act(0, 'edit')
    expect(wrapper.find('.dialog fieldset').element.disabled).toBe(true)
    expect(wrapper.find('.btn-save').element.disabled).toBe(true)

    answer.resolve({ id: 'u1', firstName: 'Name1', lastName: 'X', email: 'u1@x.mk', roles: ['ADMIN'] })
    await flushPromises()
    expect(wrapper.find('.dialog fieldset').element.disabled).toBe(false)
    expect(wrapper.find('.dialog input[value="ADMIN"]').element.checked).toBe(true)
    await wrapper.find('.btn-save').trigger('click')
    await flushPromises()
    expect(svc.updateAdminUser).toHaveBeenCalledWith('u1', expect.objectContaining({ roles: ['ADMIN'] }))
  })

  it('stays closed when the user could not be loaded', async () => {
    svc.getAdminUser.mockRejectedValue(new Error('down'))
    await open()
    await act(0, 'edit')
    await flushPromises()
    expect(wrapper.find('.form-error').text()).toBe(en.userDirectory.loadUserFailed)
    expect(wrapper.find('.btn-save').element.disabled).toBe(true)
  })

  it('ignores the answer for somebody else when another user was opened meanwhile', async () => {
    const first = later()
    svc.getAdminUser.mockReturnValueOnce(first.promise)
      .mockResolvedValueOnce({ id: 'u2', firstName: 'Second', lastName: 'X', email: 'u2@x.mk', roles: ['USER'] })
    await open()
    await act(0, 'edit')
    await wrapper.find('.dialog-close').trigger('click')
    await act(1, 'edit')
    await flushPromises()
    first.resolve({ id: 'u1', firstName: 'First', lastName: 'X', email: 'u1@x.mk', roles: ['ADMIN'] })
    await flushPromises()
    expect(wrapper.find('.dialog .form-input').element.value).toBe('Second')
  })
})
