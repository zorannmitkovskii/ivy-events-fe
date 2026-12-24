import { describe, it, expect, vi, beforeEach } from 'vitest'
import { mount, flushPromises } from '@vue/test-utils'
import { createI18n } from 'vue-i18n'
import { createRouter, createMemoryHistory } from 'vue-router'
import en from '@/i18n/locales/en.json'
import mk from '@/i18n/locales/mk.json'
import sq from '@/i18n/locales/sq.json'

/**
 * The auth service answers 429 after too many failed attempts (10 in 15
 * minutes) on login, change password, verify e-mail and the password reset.
 * The forms say so, with how long to wait, instead of a generic error. A
 * finished password reset signs every device out and ends on the login page.
 */

const auth = vi.hoisted(() => ({
  loginWithCredentials: vi.fn(),
  changePassword: vi.fn(),
  requestPasswordReset: vi.fn(),
  confirmPasswordReset: vi.fn(),
}))

vi.mock('@/services/auth.service', () => auth)
vi.mock('@/services/googleOAuth', () => ({ resumePendingGoogleSignIn: vi.fn(), startGoogleSignIn: vi.fn() }))
vi.mock('@/composables/useDraftSync', () => ({ resumeDraftAfterAuth: vi.fn(async () => null) }))
vi.mock('@/router/landing', () => ({ landingAfterAuth: vi.fn(async (lang) => `/${lang}/dashboard`) }))

const { ApiError } = await import('@/services/apiError')
const AuthLoginForm = (await import('@/components/auth/AuthLoginForm.vue')).default
const AuthForgotPasswordPage = (await import('@/pages/auth/AuthForgotPasswordPage.vue')).default
const AuthResetPasswordPage = (await import('@/pages/auth/AuthResetPasswordPage.vue')).default

const TOO_MANY = {
  mk: 'Премногу обиди. Обидете се повторно за околу 15 минути.',
  en: 'Too many attempts. Try again in about 15 minutes.',
  sq: 'Shumë përpjekje. Provoni përsëri pas rreth 15 minutash.',
}

const tooMany = () => new ApiError({ status: 429, errorCode: 'TOO_MANY_REQUESTS', message: 'Too many requests' })

const Slots = { template: '<div><slot /><slot name="footer" /></div>' }
const stubs = { AuthShell: Slots, AuthCard: Slots, DraftAuthNotice: true, GoogleButton: true, AuthDivider: true }

async function show(component, path, locale = 'mk') {
  const Stub = { template: '<div />' }
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: '/:lang/auth/login', name: 'login', component: Stub },
      { path: '/:lang/auth/forgot-password', name: 'forgot-password', component: Stub },
      { path: '/:lang/auth/reset-password', name: 'reset-password', component: Stub },
      { path: '/:lang/dashboard', name: 'dashboard', component: Stub },
    ],
  })
  await router.push(path)
  await router.isReady()
  const i18n = createI18n({ legacy: false, locale, messages: { en, mk, sq } })
  const wrapper = mount(component, { global: { plugins: [router, i18n], stubs } })
  return { wrapper, router }
}

beforeEach(() => {
  vi.clearAllMocks()
  sessionStorage.clear()
})

describe('the text', () => {
  it('names the wait in all three languages', () => {
    expect(mk.auth.tooManyAttempts).toBe(TOO_MANY.mk)
    expect(en.auth.tooManyAttempts).toBe(TOO_MANY.en)
    expect(sq.auth.tooManyAttempts).toBe(TOO_MANY.sq)
  })
})

describe('login', () => {
  async function signIn(wrapper) {
    await wrapper.get('input[type="email"]').setValue('ana@example.com')
    await wrapper.get('input[type="password"]').setValue('Lozinka-1!')
    await wrapper.get('form').trigger('submit')
    await flushPromises()
  }

  it.each(['mk', 'en', 'sq'])('says to wait about 15 minutes on 429 (%s)', async (locale) => {
    auth.loginWithCredentials.mockRejectedValue(tooMany())
    const { wrapper } = await show(AuthLoginForm, `/${locale}/auth/login`, locale)

    await signIn(wrapper)

    expect(wrapper.get('.auth-error').text()).toBe(TOO_MANY[locale])
  })

  it('still says "wrong e-mail or password" on 401', async () => {
    auth.loginWithCredentials.mockRejectedValue(new ApiError({ status: 401, errorCode: 'AUTHN_FAILED', message: 'x' }))
    const { wrapper } = await show(AuthLoginForm, '/mk/auth/login')

    await signIn(wrapper)

    expect(wrapper.get('.auth-error').text()).toBe(mk.auth.login.badCredentials)
  })

  it('says the password was changed and every device signed out, only after a reset', async () => {
    const plain = await show(AuthLoginForm, '/mk/auth/login')
    expect(plain.wrapper.find('[data-testid="password-reset-done"]').exists()).toBe(false)

    const after = await show(AuthLoginForm, '/mk/auth/login?reset=1')
    expect(after.wrapper.get('[data-testid="password-reset-done"]').text()).toBe(mk.auth.passwordResetDone)
  })
})

describe('forgot password', () => {
  async function toCodeStep(wrapper) {
    auth.requestPasswordReset.mockResolvedValue({})
    await wrapper.get('input[type="email"]').setValue('ana@example.com')
    await wrapper.get('form').trigger('submit')
    await flushPromises()
  }

  async function confirm(wrapper) {
    await wrapper.get('.code-input').setValue('123456')
    const passwords = wrapper.findAll('input[type="password"]')
    await passwords[0].setValue('Nova-1234!')
    await passwords[1].setValue('Nova-1234!')
    await wrapper.get('form').trigger('submit')
    await flushPromises()
  }

  it('says to wait about 15 minutes when the code was tried too many times (429)', async () => {
    const { wrapper, router } = await show(AuthForgotPasswordPage, '/mk/auth/forgot-password')
    await toCodeStep(wrapper)
    auth.confirmPasswordReset.mockRejectedValue(tooMany())

    await confirm(wrapper)

    expect(wrapper.get('.error').text()).toBe(TOO_MANY.mk)
    expect(router.currentRoute.value.name).toBe('forgot-password')
  })

  it('a wrong code keeps its own text', async () => {
    const { wrapper } = await show(AuthForgotPasswordPage, '/mk/auth/forgot-password')
    await toCodeStep(wrapper)
    auth.confirmPasswordReset.mockRejectedValue(new ApiError({ status: 400, errorCode: 'VAL_X', message: 'x' }))

    await confirm(wrapper)

    expect(wrapper.get('.error').text()).toBe(mk.auth.forgot.invalidCode)
  })

  it('ends on the login page, which says every device was signed out', async () => {
    const { wrapper, router } = await show(AuthForgotPasswordPage, '/mk/auth/forgot-password')
    await toCodeStep(wrapper)
    auth.confirmPasswordReset.mockResolvedValue({})

    await confirm(wrapper)

    expect(auth.confirmPasswordReset).toHaveBeenCalledWith('ana@example.com', '123456', 'Nova-1234!')
    expect(router.currentRoute.value.name).toBe('login')
    expect(router.currentRoute.value.query).toEqual({ reset: '1' })
  })
})

describe('the temporary-password change', () => {
  it('says to wait about 15 minutes on 429', async () => {
    sessionStorage.setItem('temp_email', 'ana@example.com')
    sessionStorage.setItem('temp_password', 'Temp-1234!')
    auth.changePassword.mockRejectedValue(tooMany())
    const { wrapper } = await show(AuthResetPasswordPage, '/en/auth/reset-password?temp=1', 'en')
    await flushPromises()

    const passwords = wrapper.findAll('input[type="password"]')
    await passwords[0].setValue('Nova-1234!')
    await passwords[1].setValue('Nova-1234!')
    await wrapper.get('form').trigger('submit')
    await flushPromises()

    expect(wrapper.get('.auth-error').text()).toBe(TOO_MANY.en)
  })
})
