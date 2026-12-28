import { readFileSync } from 'node:fs'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ANIMATED_DESIGNS } from '@/animated/catalog.js'
import { takesScratch } from '@/animated'
import { withoutDate } from '@/animated/content.js'
import { composePage } from '@/animated/pages.js'
import { dateSeen, rememberDateSeen } from '@/utils/dateSeen'
import { buildEventFullPayload } from '@/utils/buildEventFullPayload'
import en from '@/i18n/locales/en.json'
import mk from '@/i18n/locales/mk.json'
import sq from '@/i18n/locales/sq.json'

/** TD-18 §7 — the date guests scratch off. */

beforeEach(() => localStorage.clear())
afterEach(() => vi.restoreAllMocks())

describe('the date to scratch off', () => {
  it('is offered only in the designs it was checked in', () => {
    const ids = Object.keys(ANIMATED_DESIGNS)
    expect(ids.filter(takesScratch)).toEqual(ids.filter((id) => ANIMATED_DESIGNS[id].scratch === true))
    expect(ids.filter(takesScratch).length).toBeGreaterThan(200)
    expect(takesScratch('my-wedding')).toBe(false)
  })

  it('is saved in the theme only when it is on', () => {
    const save = (scratchDate) => buildEventFullPayload({ config: {}, scratchDate }).theme.scratchDate
    expect(save(true)).toBe(true)
    expect(save(false)).toBeNull()
    expect(save(undefined)).toBeNull()
  })

  it('leaves no trace of the date in the opening', () => {
    const content = {
      bride: 'Ева', groom: 'Петар', venue: 'Вардар', time: '14:00',
      dateISO: '2027-09-18T12:00:00Z', weekday: 'Сабота', day: '18', month: 'септември', monthShort: 'СЕП', year: '2027',
      dateText: 'Сабота · 18 септември 2027', dateNum: '18 · 09 · 2027', rsvpBy: '1 август 2027', program: [{ time: '14:00' }],
    }
    const left = withoutDate(content)
    expect(JSON.stringify(left)).not.toMatch(/2027|септември|СЕП|Сабота|18/)
    expect(left).toMatchObject({ bride: 'Ева', groom: 'Петар', venue: 'Вардар' })
    expect(content.day).toBe('18')
  })

  it('comes into a page only when it is on, after the page’s own script', () => {
    const page = '<script src="../shared/pokana.js"></script>'
    expect(composePage(page, 'RUNTIME')).not.toContain('SCRATCH')
    expect(composePage(page, 'RUNTIME', '', '', 'SCRATCH')).toBe('<script>RUNTIME</script><script>SCRATCH</script>')
  })

  it('is remembered per event, and storage that is refused only means scratching again', () => {
    rememberDateSeen('a')
    expect([dateSeen('a'), dateSeen('b'), dateSeen('')]).toEqual([true, false, false])
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => { throw new Error('refused') })
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new Error('refused') })
    expect(() => rememberDateSeen('a')).not.toThrow()
    expect(dateSeen('a')).toBe(false)
  })

  it('has its texts in mk, sq and en, the editor’s apart from the guests’', () => {
    for (const m of [mk, sq, en]) {
      for (const k of ['hint', 'show', 'first']) expect(m.invitation.scratch[k], k).toBeTruthy()
      for (const k of ['label', 'hint']) expect(m.editSection.scratchDate[k], k).toBeTruthy()
    }
    const guests = readFileSync('vite/guestTexts.js', 'utf8')
    expect(guests).toContain("'invitation'")
    expect(guests).not.toContain('scratchDate')
  })
})
