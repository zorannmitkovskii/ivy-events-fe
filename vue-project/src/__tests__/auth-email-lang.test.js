import { describe, it, expect, vi, beforeEach } from 'vitest'

/**
 * Zoran, 20.12: password and verification codes arrived in English whatever
 * the screen said. Every call that makes IAM send a code now says which
 * language the person was reading.
 */

const post = vi.fn(async () => ({ data: {} }))
vi.mock('@/services/iamApi', () => ({ default: { post: (...a) => post(...a) } }))

const i18n = (await import('@/i18n')).default
const { setLocale } = await import('@/i18n')
const auth = await import('@/services/auth.service')

beforeEach(() => post.mockClear())

describe('the language of code emails', () => {
  it.each(['mk', 'sq', 'en'])('sends %s with signup, resend and password reset', async (lang) => {
    setLocale(lang)
    await auth.register({ email: 'a@b.mk', password: 'Password1!' })
    await auth.resendVerificationCode('a@b.mk')
    await auth.requestPasswordReset('a@b.mk')

    expect(post.mock.calls.map(([, body]) => body.lang)).toEqual([lang, lang, lang])
  })

  it('falls back to English for a locale it does not know', () => {
    i18n.global.locale.value = 'de'
    expect(auth.emailLang()).toBe('en')
  })
})
