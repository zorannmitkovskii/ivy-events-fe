import { readFileSync } from 'node:fs'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { mount } from '@vue/test-utils'
import { createI18n } from 'vue-i18n'
import { ANIMATED_DESIGNS } from '@/animated/catalog.js'
import { takesSign } from '@/animated'
import { initialsOf } from '@/animated/content.js'
import { composePage } from '@/animated/pages.js'
import { BEST_DESIGNS } from '@/config/bestDesigns.js'
import { SIGN_LOOKS, signOfTheme } from '@/config/signLooks.js'
import { buildEventFullPayload } from '@/utils/buildEventFullPayload'
import SignPicker from '@/components/invitations/shared/SignPicker.vue'
import en from '@/i18n/locales/en.json'
import mk from '@/i18n/locales/mk.json'
import sq from '@/i18n/locales/sq.json'

/** TD-18 §6 — the couple's sign. */

beforeEach(() => {
  // jsdom has no canvas: letters of one size are enough here.
  const metrics = { actualBoundingBoxLeft: 0, actualBoundingBoxRight: 60, actualBoundingBoxAscent: 70 }
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue({ measureText: () => metrics })
})

const i18n = createI18n({ legacy: false, locale: 'en', messages: { en } })
const picker = (props) => mount(SignPicker, { props, global: { plugins: [i18n] } })

describe('the couple’s sign', () => {
  it('is offered in the ten premium designs and the twelve best, and nowhere else', () => {
    const premium = Object.keys(ANIMATED_DESIGNS).filter((id) => ANIMATED_DESIGNS[id].premium)
    expect(Object.keys(ANIMATED_DESIGNS).filter(takesSign).sort()).toEqual([...premium, ...BEST_DESIGNS].sort())
    expect(takesSign('ohrid')).toBe(false)
    expect(takesSign('my-wedding')).toBe(false)
  })

  it('is saved in the theme; an unknown one is the design’s own initials', () => {
    const save = (signLook) => buildEventFullPayload({ config: {}, signLook }).theme.sign
    expect(save('wreath')).toBe('wreath')
    expect(save('')).toBeNull()
    expect(signOfTheme({ sign: 'wreath' })).toBe('wreath')
    for (const theme of [null, {}, { sign: null }, { sign: 'star' }]) expect(signOfTheme(theme)).toBe('')
  })

  it('has every look drawn and named in mk, sq and en', () => {
    expect(globalThis.ZNAK.LOOKS).toEqual(SIGN_LOOKS)
    for (const m of [mk, sq, en]) for (const look of ['none', ...SIGN_LOOKS]) expect(m.sign.looks[look], look).toBeTruthy()
  })

  it('shows the six looks with the couple’s own letters, and says which is chosen', async () => {
    const w = picker({ current: 'seal', initials: initialsOf('Ева', 'Петар') })
    expect(w.findAll('svg')).toHaveLength(6)
    expect(w.findAll('svg').every((s) => /Е[\s\S]*П/.test(s.text()))).toBe(true)
    expect(w.findAll('[aria-pressed="true"]').map((b) => b.attributes('data-sign'))).toEqual(['seal'])
    await w.get('[data-sign="oval"]').trigger('click')
    await w.get('[data-sign="none"]').trigger('click')
    expect(w.emitted('select')).toEqual([['oval'], ['']])
  })

  it('has one letter for one name, none without names, and what is typed never becomes markup', () => {
    expect(picker({ initials: initialsOf('Ана', '') }).get('[data-sign="circle"] svg').text()).toBe('А')
    const none = picker({ initials: initialsOf('', '') })
    expect(none.find('svg').exists()).toBe(false)
    expect(none.text()).toContain(en.sign.needsNames)
    expect(picker({ initials: ['<', '&'] }).get('[data-sign="circle"] svg').text()).toBe('<&')
  })

  it('comes into a page only when it is chosen, before the page’s own script', () => {
    const page = '<script src="../shared/pokana.js"></script>'
    expect(composePage(page, 'RUNTIME')).not.toContain('SIGN')
    expect(composePage(page, 'RUNTIME', '', 'SIGN')).toBe('<script>SIGN</script><script>RUNTIME</script>')
  })

  it('has its texts apart from the guests’ ones', () => {
    expect(readFileSync('vite/guestTexts.js', 'utf8')).not.toContain("'sign'")
  })
})
