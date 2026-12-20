import { describe, it, expect } from 'vitest'
import source from '@/pages/auth/AuthForgotPasswordPage.vue?raw'
import mk from '@/i18n/locales/mk.json'
import en from '@/i18n/locales/en.json'
import sq from '@/i18n/locales/sq.json'

/**
 * Production 20.12: the code step of "Forgot password" showed
 * "auth.forgot.codeTitle" and "AUTH.FORGOT.CODELABEL", and the page promised
 * a link while the e-mail carries a code.
 */
const keys = [...new Set([...source.matchAll(/\$?t\(\s*['"]([\w.]+)['"]/g)].map((m) => m[1]))]
const get = (o, path) => path.split('.').reduce((a, k) => a?.[k], o)

describe('the forgot-password page', () => {
  it('uses keys', () => expect(keys.length).toBeGreaterThan(10))

  for (const [lang, messages] of Object.entries({ mk, en, sq })) {
    it(`has every text in ${lang}`, () => {
      expect(keys.filter((k) => typeof get(messages, k) !== 'string')).toEqual([])
    })
  }

  it('speaks of a code, not a link', () => {
    for (const k of ['subtitle', 'cta', 'sentSubtitle']) {
      expect(get(mk, `auth.forgot.${k}`)).not.toMatch(/линк/i)
      expect(get(en, `auth.forgot.${k}`)).not.toMatch(/link/i)
    }
  })
})
