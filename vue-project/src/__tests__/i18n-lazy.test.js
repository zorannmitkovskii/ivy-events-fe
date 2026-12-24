import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import i18n, { setLocale, loadLocaleMessages, isLocaleLoaded, initialLocale } from '@/i18n'

const read = (p) => readFileSync(resolve(process.cwd(), p), 'utf8')

describe('languages are loaded on demand (IVA-16.1)', () => {
  it('the app-side message source imports no language statically', () => {
    const src = read('src/i18n/messages.js')
    expect(src).not.toMatch(/^import .*locales\//m)
    for (const code of ['mk', 'en', 'sq']) {
      expect(src).toContain(`import("./locales/${code}.json")`)
    }
    // And the i18n module itself goes through that source only.
    expect(read('src/i18n/index.js')).not.toMatch(/locales\/\w+\.json/)
  })

  it('tests get every language synchronously', () => {
    for (const code of ['mk', 'en', 'sq']) expect(isLocaleLoaded(code)).toBe(true)
    setLocale('en')
    expect(i18n.global.locale.value).toBe('en')
    setLocale('mk')
    expect(i18n.global.locale.value).toBe('mk')
    expect(document.documentElement.lang).toBe('mk')
  })

  it('setLocale resolves, and refuses a language the site does not have', async () => {
    await expect(setLocale('sq')).resolves.toBe(true)
    expect(i18n.global.locale.value).toBe('sq')
    await expect(setLocale('de')).resolves.toBe(false)
    expect(i18n.global.locale.value).toBe('sq')
    await expect(loadLocaleMessages('de')).resolves.toBe(false)
  })

  it('reads the first language from the address', () => {
    window.history.replaceState({}, '', '/sq/i/ana-marko')
    expect(initialLocale()).toBe('sq')
    window.history.replaceState({}, '', '/')
  })
})
