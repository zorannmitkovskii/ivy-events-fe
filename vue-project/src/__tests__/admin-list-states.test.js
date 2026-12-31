import { beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { createI18n } from 'vue-i18n'
import mk from '@/i18n/locales/mk.json'
import { useToast } from '@/composables/useToast'

/**
 * AD-16 and AD-19: the admin lists name what each button does and to what, and
 * tell "nothing yet", "nothing for this filter" and "could not be loaded" apart.
 */

const services = vi.hoisted(() => Object.fromEntries(['contact', 'emailTemplate', 'invitationTemplate', 'faq', 'feedback'].map((name) => [name, { listAll: vi.fn(), update: vi.fn(), remove: vi.fn(), create: vi.fn() }])))
vi.mock('@/services/contact.service', () => ({ contactService: services.contact }))
vi.mock('@/services/emailTemplate.service', () => ({ emailTemplateService: services.emailTemplate }))
vi.mock('@/services/invitationTemplate.service', () => ({ invitationTemplateService: services.invitationTemplate }))
vi.mock('@/services/faq.service', () => ({ faqService: services.faq }))
vi.mock('@/services/feedback.service', () => ({ feedbackService: services.feedback }))
vi.mock('vue-router', async () => ({ ...(await vi.importActual('vue-router')), useRoute: () => ({ params: { lang: 'mk' }, query: {} }) }))
vi.mock('@/composables/useConfirm', () => ({ confirmDialog: async () => true }))

const pages = {
  contacts: ['contact', (await import('@/pages/adminDashboard/AdminContactsPage.vue')).default],
  emailTemplates: ['emailTemplate', (await import('@/pages/adminDashboard/AdminEmailTemplatesPage.vue')).default],
  invitationTemplates: ['invitationTemplate', (await import('@/pages/adminDashboard/AdminInvitationTemplatesPage.vue')).default],
  reviews: ['feedback', (await import('@/pages/adminDashboard/AdminReviewsPage.vue')).default],
  faq: ['faq', (await import('@/pages/adminDashboard/AdminFaqPage.vue')).default],
}

async function show(component) {
  const i18n = createI18n({ legacy: false, locale: 'mk', messages: { mk } })
  const wrapper = mount(component, { global: { plugins: [i18n], stubs: { teleport: true } } })
  await flushPromises()
  return wrapper
}
const labels = (wrapper) => wrapper.findAll('tbody .actions button').map((button) => button.attributes('aria-label'))

beforeEach(() => { vi.resetAllMocks(); vi.spyOn(console, 'error').mockImplementation(() => {}); useToast().clear() })

describe.each(Object.entries(pages))('the list of %s', (key, [service, component]) => {
  const { listAll } = services[service]

  it('with nothing in it says so, and offers no filter to clear', async () => {
    listAll.mockResolvedValue([])
    const wrapper = await show(component)
    expect(wrapper.get('[data-testid=list-empty]').text()).toContain(mk.admin[key].none)
    expect(wrapper.find('[data-testid=list-no-match]').exists()).toBe(false)
  })

  it('gives the whole list back with one press after a search that fits nothing', async () => {
    listAll.mockResolvedValue([{ id: '1', name: 'Ана', question: 'Ана', guestName: 'Ана' }])
    const wrapper = await show(component)
    await wrapper.get('input').setValue('нема такво')
    await wrapper.get('[data-testid=list-no-match] button').trigger('click')
    expect(wrapper.findAll('tbody tr')).toHaveLength(1)
    expect(wrapper.get('input').element.value).toBe('')
  })

  it('does not show a failed load as an empty list, and loads again', async () => {
    listAll.mockRejectedValueOnce(new Error('down')).mockResolvedValue([{ id: '1', name: 'Ана' }])
    const wrapper = await show(component)
    expect(wrapper.find('[data-testid=list-empty]').exists()).toBe(false)
    expect(wrapper.get('[role=alert]').text()).toContain(mk.adminList.failed)
    await wrapper.get('[data-testid=list-failed] button').trigger('click')
    await flushPromises()
    expect(wrapper.findAll('tbody tr')).toHaveLength(1)
  })
})

describe('the actions of a row', () => {
  it('are named with the row they are for', async () => {
    services.contact.listAll.mockResolvedValue([{ id: '1', name: 'Ана', status: 'IN_REVIEW' }, { id: '2', email: 'b@test.mk', status: 'RESOLVED' }])
    expect(labels(await show(pages.contacts[1]))).toEqual([
      'Прегледај ја пораката од Ана', 'Означи како решена: Ана', 'Прегледај ја пораката од b@test.mk', 'Врати во преглед: b@test.mk'])
    services.emailTemplate.listAll.mockResolvedValue([{ id: '1', name: 'Добредојде' }])
    expect(labels(await show(pages.emailTemplates[1]))).toEqual([
      'Прегледај „Добредојде“', 'Уреди „Добредојде“', 'Замени ја HTML датотеката на „Добредојде“', 'Избриши „Добредојде“'])
    services.invitationTemplate.listAll.mockResolvedValue([{ id: '1', name: 'Garden' }])
    expect(labels(await show(pages.invitationTemplates[1]))).toEqual(['Уреди „Garden“', 'Избриши „Garden“'])
  })

  it('leave the state as it was when the change fails, and say so', async () => {
    services.contact.listAll.mockResolvedValue([{ id: '1', name: 'Ана', status: 'IN_REVIEW' }])
    services.contact.update.mockRejectedValue(new Error('down'))
    const wrapper = await show(pages.contacts[1])
    await wrapper.get('[data-testid=toggle-status]').trigger('click')
    await flushPromises()
    expect(labels(wrapper)[1]).toBe('Означи како решена: Ана')
    expect(useToast().toasts.map((toast) => toast.message)).toEqual(['Статусот на „Ана“ не се смени. Обидете се повторно.'])
  })

  it('keep the filtered list and its count in step, also on the last page', async () => {
    services.contact.listAll.mockResolvedValue(Array.from({ length: 11 }, (_, i) => ({ id: `${i}`, name: `Лице ${i}`, status: 'IN_REVIEW' })))
    services.contact.update.mockResolvedValue({})
    const wrapper = await show(pages.contacts[1])
    await wrapper.get('select').setValue('IN_REVIEW')
    await wrapper.findAll('.pg-btn').find((button) => button.text() === '2').trigger('click')
    expect(wrapper.findAll('tbody tr')).toHaveLength(1)
    await wrapper.get('[data-testid=toggle-status]').trigger('click')
    await flushPromises()
    // The only row of page 2 left the filter: page 1 is shown, not an empty page.
    expect(wrapper.findAll('tbody tr')).toHaveLength(10)
    expect(wrapper.text()).toContain('Прикажани 1–10 од 10')
  })
})
