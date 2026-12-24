import { describe, it, expect } from 'vitest'
import mk from '@/i18n/locales/mk.json'
import en from '@/i18n/locales/en.json'
import sq from '@/i18n/locales/sq.json'

/**
 * Each language is fetched on its own (IVA-16.1) and the fallback language is
 * NOT fetched with it. So a key that exists only in Macedonian would show as a
 * raw key to an English or Albanian reader: the files have to carry the same
 * keys.
 */
function keys(obj, prefix = '', out = []) {
  for (const [k, v] of Object.entries(obj)) {
    if (v && typeof v === 'object' && !Array.isArray(v)) keys(v, `${prefix}${k}.`, out)
    else out.push(prefix + k)
  }
  return out
}

describe('locale files carry the same keys', () => {
  const mkKeys = keys(mk)
  const all = { en: new Set(keys(en)), sq: new Set(keys(sq)) }

  for (const [code, set] of Object.entries(all)) {
    it(`${code}.json has every key of mk.json`, () => {
      expect(mkKeys.filter((k) => !set.has(k))).toEqual([])
    })
  }

  it('mk.json has every key of en.json', () => {
    const mkSet = new Set(mkKeys)
    expect([...all.en].filter((k) => !mkSet.has(k))).toEqual([])
  })
})
