import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import i18n from '@/i18n'

/**
 * A signup is signed in before it confirms its e-mail. The app keeps working;
 * a banner reminds, and only publishing / paying (POST /api/cpay/init) ask for
 * the code — after a correct code the same request goes ahead.
 */

const auth = vi.hoisted(() => ({
  verifyEmail: vi.fn(),
  resendVerificationCode: vi.fn(),
  refreshAccessToken: vi.fn(),
}))
const http = vi.hoisted(() => ({ post: vi.fn(), get: vi.fn() }))

vi.mock('@/services/auth.service', () => auth)
vi.mock('@/services/api', () => ({ api: http, scheduleProactiveRefresh: vi.fn() }))
vi.mock('@/services/backendApi', () => ({ default: { get: vi.fn(), post: vi.fn() } }))

const {
  ensureEmailVerified, isEmailUnverified, settleEmailVerification, emailVerificationState,
} = await import('@/composables/useEmailVerification')
const { cpayService } = await import('@/services/cpay.service')
const { ApiError, getErrorMessage } = await import('@/services/apiError')
const EmailVerifyDialog = (await import('@/components/auth/EmailVerifyDialog.vue')).default
const EmailVerifyBanner = (await import('@/components/auth/EmailVerifyBanner.vue')).default

function tokenWith(claims) {
  const b64 = (o) => btoa(JSON.stringify(o)).replace(/=+$/, '').replace(/\+/g, '-').replace(/\//g, '_')
  return `${b64({ alg: 'none' })}.${b64({ sub: 'kc-1', email: 'ana@example.com', ...claims })}.sig`
}
const signIn = (claims) => localStorage.setItem('access_token', tokenWith(claims))

const mountOpts = { attachTo: document.body, global: { plugins: [i18n], stubs: { teleport: true, transition: true } } }
let wrappers = []
const mountIt = (c) => { const w = mount(c, mountOpts); wrappers.push(w); return w }
const dialog = () => document.querySelector('[data-testid="email-verify-dialog"]')
const click = (testId) => document.querySelector(`[data-testid="${testId}"]`).click()
async function typeCode(value) {
  const input = document.querySelector('[data-testid="email-verify-code"]')
  input.value = value
  input.dispatchEvent(new Event('input'))
  await flushPromises()
}

const notVerified = () => new ApiError({ status: 403, errorCode: 'EMAIL_NOT_VERIFIED', message: 'x' })

beforeEach(() => {
  vi.clearAllMocks()
  localStorage.clear()
  i18n.global.locale.value = 'mk'
  auth.verifyEmail.mockResolvedValue({ tokenType: 'verified' })
  auth.resendVerificationCode.mockResolvedValue({})
  // A refresh after the code brings a token that carries the new claim.
  auth.refreshAccessToken.mockImplementation(async () => signIn({ email_verified: true }))
  http.post.mockResolvedValue({ paymentUrl: 'https://cpay', fields: {} })
})

afterEach(() => {
  settleEmailVerification(false)
  wrappers.forEach((w) => w.unmount())
  wrappers = []
})

describe('whether the e-mail is confirmed', () => {
  it('reads the token claim; only an explicit false counts as unconfirmed', () => {
    expect(isEmailUnverified()).toBe(false)
    signIn({ email_verified: false })
    expect(isEmailUnverified()).toBe(true)
    signIn({ email_verified: true })
    expect(isEmailUnverified()).toBe(false)
    signIn({})
    expect(isEmailUnverified()).toBe(false)
  })

  it('a confirmed account goes ahead without a dialog', async () => {
    signIn({ email_verified: true })
    expect(await ensureEmailVerified()).toBe(true)
    expect(emailVerificationState.open).toBe(false)
  })
})

describe('the banner in the dashboard', () => {
  it('shows for an unconfirmed account and offers the code and a new e-mail', async () => {
    signIn({ email_verified: false })
    const w = mountIt(EmailVerifyBanner)
    expect(w.find('[data-testid="email-verify-banner"]').exists()).toBe(true)
    expect(w.text()).toContain('ana@example.com')

    await w.get('[data-testid="email-verify-banner-resend"]').trigger('click')
    await flushPromises()
    expect(auth.resendVerificationCode).toHaveBeenCalledWith('ana@example.com')
    expect(w.get('[data-testid="email-verify-banner-resend"]').element.disabled).toBe(true)

    await w.get('[data-testid="email-verify-banner-enter"]').trigger('click')
    expect(emailVerificationState.open).toBe(true)
  })

  it('is not there for a confirmed account, and goes away after the code', async () => {
    signIn({ email_verified: true })
    expect(mountIt(EmailVerifyBanner).find('[data-testid="email-verify-banner"]').exists()).toBe(false)

    signIn({ email_verified: false })
    const banner = mountIt(EmailVerifyBanner)
    mountIt(EmailVerifyDialog)
    await banner.get('[data-testid="email-verify-banner-enter"]').trigger('click')
    await flushPromises()
    await typeCode('123456')
    click('email-verify-confirm')
    await flushPromises()
    expect(banner.find('[data-testid="email-verify-banner"]').exists()).toBe(false)
  })
})

describe('publishing and paying wait for the code', () => {
  it('asks for the code first, then sends the same payment request', async () => {
    signIn({ email_verified: false })
    mountIt(EmailVerifyDialog)

    const pending = cpayService.initPayment({ eventId: 'ev-1', packageType: 'INV_PRO' })
    await flushPromises()
    expect(dialog()).not.toBeNull()
    expect(http.post).not.toHaveBeenCalled()

    await typeCode('123456')
    click('email-verify-confirm')
    await flushPromises()

    expect(auth.verifyEmail).toHaveBeenCalledWith('123456', 'ana@example.com')
    expect(auth.refreshAccessToken).toHaveBeenCalled()
    expect(await pending).toEqual({ paymentUrl: 'https://cpay', fields: {} })
    expect(http.post).toHaveBeenCalledWith('/api/cpay/init', { eventId: 'ev-1', packageType: 'INV_PRO' }, expect.anything())
  })

  it('a wrong code keeps the dialog open with a message, and nothing is sent', async () => {
    signIn({ email_verified: false })
    auth.verifyEmail.mockRejectedValue(Object.assign(new Error('bad'), { response: { status: 400 } }))
    mountIt(EmailVerifyDialog)

    cpayService.initPayment({ eventId: 'ev-1' }).catch(() => {})
    await flushPromises()
    await typeCode('000000')
    click('email-verify-confirm')
    await flushPromises()

    expect(document.querySelector('[data-testid="email-verify-error"]').textContent)
      .toBe(i18n.global.t('auth.verify.badCode'))
    expect(emailVerificationState.open).toBe(true)
    expect(http.post).not.toHaveBeenCalled()
  })

  it('too many wrong codes (429) says to wait about 15 minutes', async () => {
    signIn({ email_verified: false })
    auth.verifyEmail.mockRejectedValue(new ApiError({ status: 429, errorCode: 'TOO_MANY_REQUESTS', message: 'x' }))
    mountIt(EmailVerifyDialog)

    cpayService.initPayment({ eventId: 'ev-1' }).catch(() => {})
    await flushPromises()
    await typeCode('000000')
    click('email-verify-confirm')
    await flushPromises()

    expect(document.querySelector('[data-testid="email-verify-error"]').textContent)
      .toBe(i18n.global.t('auth.tooManyAttempts'))
    expect(emailVerificationState.open).toBe(true)
  })

  it('closing the dialog stops the payment with a message that names the reason', async () => {
    signIn({ email_verified: false })
    mountIt(EmailVerifyDialog)

    const pending = cpayService.initPayment({ eventId: 'ev-1' })
    await flushPromises()
    click('email-verify-cancel')

    const err = await pending.catch((e) => e)
    expect(err.errorCode).toBe('EMAIL_NOT_VERIFIED')
    expect(getErrorMessage(err)).toBe(i18n.global.t('errors.codes.EMAIL_NOT_VERIFIED'))
    expect(http.post).not.toHaveBeenCalled()
  })

  it('a server refusal (stale token) also opens the dialog, then retries once', async () => {
    signIn({ email_verified: true })
    http.post.mockRejectedValueOnce(notVerified())
    mountIt(EmailVerifyDialog)

    const pending = cpayService.initPayment({ eventId: 'ev-1' })
    await flushPromises()
    expect(emailVerificationState.open).toBe(true)

    await typeCode('123456')
    click('email-verify-confirm')
    await flushPromises()

    expect(await pending).toEqual({ paymentUrl: 'https://cpay', fields: {} })
    expect(http.post).toHaveBeenCalledTimes(2)
  })

  it('a confirmed account pays straight away', async () => {
    signIn({ email_verified: true })
    await cpayService.initPayment({ eventId: 'ev-1' })
    expect(http.post).toHaveBeenCalledOnce()
    expect(emailVerificationState.open).toBe(false)
  })
})
