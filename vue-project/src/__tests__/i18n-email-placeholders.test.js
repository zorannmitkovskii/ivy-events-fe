import { describe, it, expect } from 'vitest'
import i18n from '@/i18n'
import mk from '@/i18n/locales/mk.json'
import en from '@/i18n/locales/en.json'
import sq from '@/i18n/locales/sq.json'

/*
 * vue-i18n reads "@" as a linked message and drops it: the guest form showed
 * "imeemail.com". Every e-mail example has to come out with its "@".
 */
function emailPaths(obj, prefix = '') {
  return Object.entries(obj).flatMap(([k, v]) =>
    typeof v === 'string'
      ? (/[a-z]\W*@?\W*\w*(email|shembull|juaj|primer)\.(com|mk)/i.test(v) && /\.(com|mk)$/.test(v) ? [prefix + k] : [])
      : emailPaths(v, `${prefix}${k}.`))
}

describe('e-mail placeholders keep their @', () => {
  for (const [lang, messages] of Object.entries({ mk, en, sq })) {
    it(lang, () => {
      const paths = emailPaths(messages)
      expect(paths.length).toBeGreaterThan(0)
      for (const path of paths) {
        expect(i18n.global.t(path, {}, { locale: lang }), path).toContain('@')
      }
    })
  }
})
