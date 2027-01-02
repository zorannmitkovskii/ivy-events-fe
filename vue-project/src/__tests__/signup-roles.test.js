import { beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { createI18n } from 'vue-i18n'
import { createMemoryHistory, createRouter } from 'vue-router'
import mk from '@/i18n/locales/mk.json'

/** Sign-up by role (UI/UX plan 28.12.2026, tasks 26–28): what is asked first, what each role is told, what is kept. */

const auth = vi.hoisted(() => ({
  register: vi.fn(), loginWithCredentials: vi.fn(), requestPasswordReset: vi.fn(), confirmPasswordReset: vi.fn(),
}))
const draft = vi.hoisted(() => ({ waiting: false }))
const google = vi.hoisted(() => ({ pendingGoogleRedirect: () => '', resumePendingGoogleSignIn: vi.fn(), startGoogleSignIn: vi.fn() }))

vi.mock('@/services/auth.service', () => auth)
vi.mock('@/services/googleOAuth', () => google)
vi.mock('@/router/landing', () => ({ landingAfterAuth: vi.fn() }))
vi.mock('@/composables/useDraftSync', () => ({
  hasPendingDraft: () => draft.waiting, pendingDraftDesign: () => 'elegant-chateau', resumeDraftAfterAuth: vi.fn(async () => null),
}))
vi.mock('@/services/package.service', () => ({
  packageService: {
    listByCategory: async (category) => (category === 'GALLERY'
      ? [{ id: 'g', packageType: 'GALLERY_PREMIUM', name: 'PREMIUM', price: 3000, currency: 'MKD' }]
      : [{ id: 'p', packageType: 'INV_PRO', name: 'Прослава', price: 2490, currency: 'MKD' }]),
  },
}))
vi.mock('@/composables/usePublicCatalog', async () => {
  const { ref } = await import('vue')
  return { useVendorTypes: () => ({ codes: ref(['PHOTOGRAPHY']), load: vi.fn() }) }
})

const { setChosenPackage, setSelectedCategory, putInvitationFirst, initOnboarding, onboardingStore } = await import('@/store/onboarding.store')
const Signup = (await import('@/pages/auth/AuthSignupPage.vue')).default
const Login = (await import('@/pages/auth/AuthLoginPage.vue')).default
const Forgot = (await import('@/pages/auth/AuthForgotPasswordPage.vue')).default

async function show(component, path) {
  const Empty = { template: '<i />' }
  const router = createRouter({
    history: createMemoryHistory(),
    routes: ['login', 'signup', 'forgot-password', 'terms', 'privacy', 'faq', 'contact', 'packages']
      .map((name) => ({ path: `/:lang/${name}`, name, component: Empty }))
      .concat({ path: '/:lang/invitations/:design', component: Empty }),
  })
  await router.push(path)
  const i18n = createI18n({ legacy: false, locale: 'mk', messages: { mk } })
  const wrapper = mount(component, { global: { plugins: [router, i18n] } })
  await flushPromises()
  return { wrapper, router }
}

const testid = (wrapper, id) => wrapper.find(`[data-testid="${id}"]`)
const pick = (wrapper, role) => wrapper.get(`input[type="radio"][value="${role}"]`).setValue(true)

beforeEach(() => {
  vi.clearAllMocks()
  sessionStorage.clear()
  localStorage.clear()
  draft.waiting = false
  setChosenPackage('', '')
  setSelectedCategory('')
})

describe('the role on sign-up', () => {
  it('comes before Google and before the form', async () => {
    const { wrapper } = await show(Signup, '/mk/signup')
    const html = wrapper.html()
    expect(html.indexOf('type="radio"')).toBeLessThan(html.indexOf('class="social"'))
    expect(html.indexOf('class="social"')).toBeLessThan(html.indexOf('<form'))
  })

  it('says that Google does not open an agency, instead of offering it', async () => {
    const { wrapper } = await show(Signup, '/mk/signup')
    await pick(wrapper, 'ORGANIZER')
    expect(testid(wrapper, 'google-not-for-agency').exists()).toBe(true)
    expect(wrapper.find('.social').exists()).toBe(false)

    await pick(wrapper, 'VENDOR')
    expect(testid(wrapper, 'google-for-vendor').exists()).toBe(true)
    await wrapper.get('.social').trigger('click')
    expect(google.startGoogleSignIn).toHaveBeenCalledOnce()
  })

  it('gives each business its own title and next steps, and no couple beside it', async () => {
    const { wrapper } = await show(Signup, '/mk/signup')
    expect(wrapper.find('.authinvite').exists()).toBe(true)
    for (const [role, name] of [['VENDOR', 'vendor'], ['ORGANIZER', 'agency']]) {
      await pick(wrapper, role)
      expect(wrapper.get('h1').text()).toBe(mk.auth.signup[name].title)
      expect(testid(wrapper, `business-intro-${name}`).text()).toContain(mk.auth.signup[name].step2)
      expect(wrapper.find('.authinvite').exists()).toBe(false)
    }
  })

  it('is remembered on the way back, with what was typed but never the password', async () => {
    const first = await show(Signup, '/mk/signup')
    await pick(first.wrapper, 'ORGANIZER')
    await first.wrapper.get('input[autocomplete="organization"]').setValue('Ивена')
    await first.wrapper.get('input[type="password"]').setValue('Lozinka1!')
    await first.wrapper.get('input[type="email"]').setValue('ana@example.com')
    first.wrapper.unmount()

    const second = await show(Signup, '/mk/signup')
    expect(second.wrapper.get('input[value="ORGANIZER"]').element.checked).toBe(true)
    expect(second.wrapper.get('input[autocomplete="organization"]').element.value).toBe('Ивена')
    expect(JSON.stringify({ ...sessionStorage })).not.toMatch(/Lozinka1|ana@example/)
  })

  it('goes from the business to the contact person and back without losing anything', async () => {
    const { wrapper } = await show(Signup, '/mk/signup?type=agency')
    const business = testid(wrapper, 'signup-part-business')
    const contact = testid(wrapper, 'signup-part-contact')
    expect(contact.classes()).toContain('waiting')
    await testid(wrapper, 'signup-next').trigger('click')
    await flushPromises()
    expect(contact.classes()).toContain('waiting')
    expect(wrapper.get('input[autocomplete="organization"]').attributes('aria-invalid')).toBe('true')

    await wrapper.get('input[autocomplete="organization"]').setValue('Ивена')
    await wrapper.get('input[autocomplete="address-level2"]').setValue('Скопје')
    await wrapper.get('input[type="tel"]').setValue('070123456')
    await testid(wrapper, 'signup-next').trigger('click')
    expect(business.classes()).toContain('waiting')
    expect(contact.classes()).not.toContain('waiting')

    await testid(wrapper, 'signup-back').trigger('click')
    expect(business.classes()).not.toContain('waiting')
    expect(wrapper.get('input[type="tel"]').element.value).toBe('070123456')
  })
})

describe('with an invitation waiting', () => {
  beforeEach(() => { draft.waiting = true })

  it('sign-up is about saving it, with the business behind one line', async () => {
    const { wrapper } = await show(Signup, '/mk/signup')
    expect(wrapper.get('h1').text()).toBe('Зачувајте ја вашата покана')
    expect(wrapper.get('.tag').text()).toBe('Избран дизајн: ' + mk.onboarding.invitations.card.names['elegant-chateau'])
    expect(wrapper.find('input[type="radio"]').exists()).toBe(false)

    await testid(wrapper, 'signup-business-toggle').trigger('click')
    expect(wrapper.findAll('input[type="radio"]')).toHaveLength(3)
  })

  it('sign-in says what it is for', async () => {
    const { wrapper } = await show(Login, '/mk/login')
    expect(wrapper.get('h1').text()).toBe('Најавете се за да продолжите со поканата')
    expect(wrapper.get('.tag').text()).toMatch(/^Избран дизајн: /)
  })
})

describe('a package picked after an invitation of another occasion', () => {
  beforeEach(() => {
    draft.waiting = true
    setSelectedCategory('WEDDING')
  })

  it.each([
    ['PROM', 'INV_PRO', /Матур.*Прослава.*2\.490/],
    ['GALLERY', 'GALLERY_PREMIUM', /Самостојна галерија · Premium · 3\.000/],
  ])('%s: sign-up and sign-in are about the package, and the invitation is kept', async (category, type, line) => {
    setChosenPackage(type, category)
    for (const page of [Signup, Login]) {
      const { wrapper } = await show(page, '/mk/signup')
      expect(testid(wrapper, 'chosen-plan').text()).toMatch(line)
      expect(wrapper.get('h1').text()).not.toMatch(/покана/)
      expect(wrapper.text()).not.toContain('Избран дизајн')
      // A gallery on its own has no invitation to speak of to somebody signing up for it.
      const said = category === 'GALLERY' && page === Signup ? 'gallery' : 'kept'
      expect(testid(wrapper, 'draft-auth-notice').text()).toBe(mk.auth.draftNotice[said])
      wrapper.unmount()
    }
  })

  it.each([['PROM', 'INV_PRO', 'package'], ['GALLERY', 'GALLERY_PREMIUM', 'gallery'], ['', '', null]])(
    'without an invitation, %s: only what was picked is spoken of', async (category, type, said) => {
      draft.waiting = false
      setSelectedCategory('')
      setChosenPackage(type, category)
      const { wrapper } = await show(Signup, '/mk/signup')
      const notice = testid(wrapper, 'draft-auth-notice')
      expect(notice.exists() ? notice.text() : null).toBe(said && mk.auth.draftNotice[said])
    })

  it('is still the package after a reload', async () => {
    setChosenPackage('INV_PRO', 'PROM')
    onboardingStore.packagePickedLast = false
    initOnboarding()
    const { wrapper } = await show(Signup, '/mk/signup')
    expect(testid(wrapper, 'chosen-plan').exists()).toBe(true)
  })

  it('is about the invitation again when it is saved from its editor', async () => {
    setChosenPackage('INV_PRO', 'PROM')
    putInvitationFirst()
    const { wrapper } = await show(Signup, '/mk/signup')
    expect(wrapper.get('h1').text()).toBe(mk.auth.signup.draftTitle)
    expect(testid(wrapper, 'chosen-plan').exists()).toBe(false)
  })

  it('a business is told nothing about a private invitation', async () => {
    const { wrapper } = await show(Signup, '/mk/signup?type=agency')
    expect(testid(wrapper, 'draft-auth-notice').exists()).toBe(false)
    expect(testid(wrapper, 'chosen-plan').exists()).toBe(false)
  })
})

describe('a forgotten password', () => {
  async function toCode(path = '/mk/forgot-password') {
    auth.requestPasswordReset.mockResolvedValue({})
    const shown = await show(Forgot, path)
    await shown.wrapper.get('input[type="email"]').setValue('ana@example.com')
    await shown.wrapper.get('form').trigger('submit')
    await flushPromises()
    return shown
  }

  it('takes a code pasted with spaces, and lets the address be changed', async () => {
    const { wrapper } = await toCode()
    await wrapper.get('.code-input').setValue(' 123 456 ')
    expect(wrapper.get('.code-input').element.value).toBe('123456')

    await testid(wrapper, 'forgot-change-email').trigger('click')
    expect(wrapper.get('input[type="email"]').element.value).toBe('ana@example.com')
  })

  it('waits before another code can be asked for', async () => {
    const { wrapper } = await toCode()
    expect(testid(wrapper, 'forgot-resend').element.disabled).toBe(true)
    expect(testid(wrapper, 'forgot-resend').text()).toBe('Испрати повторно за 30 с')
    wrapper.unmount()
  })

  it('ends on the login page with the place they were headed to', async () => {
    const { wrapper, router } = await toCode('/mk/forgot-password?redirect=/mk/dashboard/guests')
    auth.confirmPasswordReset.mockResolvedValue({})
    await wrapper.get('.code-input').setValue('123456')
    for (const input of wrapper.findAll('input[type="password"]')) await input.setValue('Nova-1234!')
    await wrapper.get('form').trigger('submit')
    await flushPromises()
    expect(router.currentRoute.value.fullPath).toBe('/mk/login?reset=1&redirect=/mk/dashboard/guests')
  })
})
