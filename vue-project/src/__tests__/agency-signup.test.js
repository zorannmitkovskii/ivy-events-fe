import { beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { createI18n } from 'vue-i18n'
import en from '@/i18n/locales/en.json'

/**
 * Signing up as an agency, and where the new account lands.
 *
 * <p>The form used to send accountType AGENCY_MEMBER — an Ivy staff role, not
 * an account type — which zm-iam-service refused, so no agency could sign up.
 * And a verified account always went to the couple's first step, agencies
 * included.
 */

const auth = vi.hoisted(() => ({
  register: vi.fn(),
  verifyEmail: vi.fn(),
  exchangeOAuthCode: vi.fn(),
  assignRole: vi.fn(),
  refreshAccessToken: vi.fn(),
  loginWithCredentials: vi.fn(),
  isAuthenticated: vi.fn(() => true),
  hasRole: vi.fn(() => false),
}))
const landing = vi.hoisted(() => ({ landingAfterAuth: vi.fn() }))
const route = vi.hoisted(() => ({ params: { lang: 'mk' }, query: {} }))
const push = vi.hoisted(() => vi.fn())

const registry = vi.hoisted(() => ({
  agencyRegistryService: { apply: vi.fn(), mine: vi.fn(async () => ({ success: true, data: null })) },
  stashApplication: vi.fn(),
  sendStashedApplication: vi.fn(async () => null),
  unwrap: (r) => (r && 'success' in r ? r.data : r),
}))

vi.mock('@/services/auth.service', () => auth)
vi.mock('@/services/agencyRegistry.service', () => registry)
vi.mock('@/router/landing', () => landing)
vi.mock('@/composables/useDraftSync', () => ({ syncDraftToBackend: vi.fn(async () => null), resumeDraftAfterAuth: vi.fn(async () => null), hasPendingDraft: () => false, pendingDraftDesign: () => 'my-wedding' }))
vi.mock('@/services/googleOAuth', () => ({
  resumePendingGoogleSignIn: vi.fn(),
  startGoogleSignIn: vi.fn(),
  takeGoogleIntent: vi.fn(),
  takeGoogleRedirect: vi.fn(() => ''),
  pendingGoogleRedirect: () => '',
}))
vi.mock('vue-router', async () => ({
  ...(await vi.importActual('vue-router')),
  useRoute: () => route,
  useRouter: () => ({ push, replace: push }),
}))

const onboarding = await import('@/store/onboarding.store')
const AuthSignupPage = (await import('@/pages/auth/AuthSignupPage.vue')).default
const AuthVerifyEmailPage = (await import('@/pages/auth/AuthVerifyEmailPage.vue')).default

const i18n = createI18n({ legacy: false, locale: 'en', messages: { en }, missingWarn: false, fallbackWarn: false })
const stubs = { AuthShell: { template: '<div><slot /></div>' }, RouterLink: { template: '<a><slot /></a>' } }

beforeEach(() => {
  vi.clearAllMocks()
  localStorage.clear()
  sessionStorage.clear()
  route.params.lang = 'mk'
})

async function fill(wrapper, { accountType, organizationName }) {
  await wrapper.find(`input[type="radio"][value="${accountType}"]`).setValue(true)
  const inputs = () => wrapper.findAll('input:not([type="radio"]):not([type="checkbox"])')
  let offset = 0
  if (organizationName !== undefined) {
    await inputs()[0].setValue(organizationName)
    await inputs()[1].setValue('Скопје')
    await inputs()[2].setValue('070 123 456')
    await inputs()[3].setValue('@ivena.weddings')
    offset = 4
  }
  await inputs()[offset].setValue('Ана')
  await inputs()[offset + 1].setValue('Ристеска')
  await inputs()[offset + 2].setValue('ana@agencija.mk')
  await inputs()[offset + 3].setValue('Lozinka1!')
  await inputs()[offset + 4].setValue('Lozinka1!')
  await wrapper.find('input[type="checkbox"]').setValue(true)
}

describe('the account type on the signup form', () => {
  it('names the agency option in Macedonian instead of showing a raw key', () => {
    const wrapper = mount(AuthSignupPage, { global: { plugins: [i18n], stubs } })

    const labels = wrapper.findAll('.segment-title').map((label) => label.text())
    expect(labels).toEqual(['Личен', 'Агенција', 'Vendor'])
  })

  it('registers an agency as an ordinary account and sends its details as an application', async () => {
    auth.register.mockResolvedValue({ username: 'ana' })
    registry.agencyRegistryService.apply.mockResolvedValue({ success: true, data: { status: 'PENDING' } })
    const wrapper = mount(AuthSignupPage, { global: { plugins: [i18n], stubs } })

    await fill(wrapper, { accountType: 'ORGANIZER', organizationName: 'Ивена Агенција' })
    await wrapper.find('form').trigger('submit')
    await flushPromises()

    expect(auth.register).toHaveBeenCalledOnce()
    expect(auth.register.mock.calls[0][0].accountType).toBe('PERSONAL')
    expect(registry.agencyRegistryService.apply).toHaveBeenCalledWith({
      name: 'Ивена Агенција',
      country: 'MK',
      city: 'Скопје',
      phone: '070 123 456',
      website: '@ivena.weddings',
      ownerEmail: 'ana@agencija.mk',
      ownerFirstName: 'Ана',
      ownerLastName: 'Ристеска',
    })
    // Signed in straight away with the password just chosen; no code page.
    expect(auth.loginWithCredentials).toHaveBeenCalledWith('ana@agencija.mk', 'Lozinka1!')
    expect(push).not.toHaveBeenCalledWith(expect.objectContaining({ name: 'AuthVerifyEmailPage' }))
  })

  it('keeps the application for later when it cannot be sent, and still goes on to verification', async () => {
    auth.register.mockResolvedValue({ username: 'ana' })
    registry.agencyRegistryService.apply.mockRejectedValue(new Error('offline'))
    const wrapper = mount(AuthSignupPage, { global: { plugins: [i18n], stubs } })

    await fill(wrapper, { accountType: 'ORGANIZER', organizationName: 'Ивена Агенција' })
    await wrapper.find('form').trigger('submit')
    await flushPromises()

    expect(registry.stashApplication).toHaveBeenCalledWith(expect.objectContaining({ name: 'Ивена Агенција' }))
    expect(auth.loginWithCredentials).toHaveBeenCalledOnce()
  })

  it('does not send an agency application for a personal account', async () => {
    auth.register.mockResolvedValue({ username: 'ana' })
    const wrapper = mount(AuthSignupPage, { global: { plugins: [i18n], stubs } })

    await fill(wrapper, { accountType: 'PERSONAL' })
    await wrapper.find('form').trigger('submit')
    await flushPromises()

    expect(auth.register.mock.calls[0][0]).toMatchObject({ accountType: 'PERSONAL' })
    expect(registry.agencyRegistryService.apply).not.toHaveBeenCalled()
  })
})

describe('right after signup', () => {
  it('is signed in at once and lands where the role belongs, without waiting for the code', async () => {
    auth.register.mockResolvedValue({ username: 'ana' })
    auth.loginWithCredentials.mockResolvedValue({ accessToken: 't' })
    landing.landingAfterAuth.mockResolvedValue('/mk/event-category')
    const wrapper = mount(AuthSignupPage, { global: { plugins: [i18n], stubs } })

    await fill(wrapper, { accountType: 'PERSONAL' })
    await wrapper.find('form').trigger('submit')
    await flushPromises()

    expect(auth.loginWithCredentials).toHaveBeenCalledWith('ana@agencija.mk', 'Lozinka1!')
    expect(push).toHaveBeenLastCalledWith('/mk/event-category')
    expect(onboarding.getTempPassword()).toBe('')
  })

  it('falls back to the code page when the sign-in is refused', async () => {
    auth.register.mockResolvedValue({ username: 'ana' })
    auth.loginWithCredentials.mockRejectedValue(new Error('401'))
    const wrapper = mount(AuthSignupPage, { global: { plugins: [i18n], stubs } })

    await fill(wrapper, { accountType: 'PERSONAL' })
    await wrapper.find('form').trigger('submit')
    await flushPromises()

    expect(push).toHaveBeenLastCalledWith(expect.objectContaining({ name: 'AuthVerifyEmailPage' }))
    expect(landing.landingAfterAuth).not.toHaveBeenCalled()
  })
})

describe('the last name', () => {
  it('is needed for either kind of account: Keycloak refuses the sign-in without one', async () => {
    for (const details of [{ accountType: 'PERSONAL' }, { accountType: 'ORGANIZER', organizationName: 'Ивена Агенција' }]) {
      const wrapper = mount(AuthSignupPage, { global: { plugins: [i18n], stubs } })
      await fill(wrapper, details)
      const submit = wrapper.find('button[type="submit"]')
      const lastName = wrapper.findAll('input').find((input) => input.element.value === 'Ристеска')
      await lastName.setValue('   ')
      auth.register.mockClear()
      await submit.trigger('submit')
      await flushPromises()
      expect(auth.register).not.toHaveBeenCalled()
      expect(lastName.attributes('aria-invalid')).toBe('true')
      expect(wrapper.find(`#${lastName.attributes('aria-describedby')}`).exists()).toBe(true)
    }
  })
})

describe('landing after the email is verified', () => {
  it('goes where the role belongs — an agency to its workspace', async () => {
    onboarding.setEmail('ana@agencija.mk')
    onboarding.setTempPassword('Lozinka1!')
    landing.landingAfterAuth.mockResolvedValue('/mk/agency/dashboard')
    const wrapper = mount(AuthVerifyEmailPage, { global: { plugins: [i18n], stubs } })

    await wrapper.find('input').setValue('123456')
    await wrapper.find('form').trigger('submit')
    await flushPromises()

    expect(landing.landingAfterAuth).toHaveBeenCalledWith('mk', undefined)
    expect(push).toHaveBeenLastCalledWith('/mk/agency/dashboard')
  })
})
