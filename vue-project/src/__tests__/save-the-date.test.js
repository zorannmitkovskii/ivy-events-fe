import { describe, it, expect, beforeEach, vi } from 'vitest'
import i18n from '@/i18n'
import {
  STD_DESIGNS, emptyStd, forgetStdDraft, keepStdDraft, pendingStdPath, readStdDraft, stdCalendar, stdContent, stdProblems,
} from '@/utils/saveTheDate'
import { ANIMATED_DESIGNS } from '@/animated'
import { coverStrip } from '@/animated/foot.js'
import { withoutGiftKey } from '@/composables/useSiteAnalytics'

const TODAY = '2026-12-29'
const good = { ...emptyStd('mk'), firstName: 'Ана', secondName: 'Марко', date: '2027-09-18', city: 'Скопје' }

describe('Save the Date', () => {
  beforeEach(() => { localStorage.clear(); vi.useRealTimers() })

  it('offers six designs that exist, each with an opening of its own', () => {
    expect(STD_DESIGNS).toHaveLength(6)
    for (const { id, intro, opens } of STD_DESIGNS) {
      expect(ANIMATED_DESIGNS[id].intros, id).toContain(intro)
      if (opens === 'scratch') expect(ANIMATED_DESIGNS[id].scratch, id).toBe(true)
    }
  })

  it('says what is missing or not allowed', () => {
    expect(stdProblems(good, TODAY)).toEqual({})
    expect(stdProblems(emptyStd(), TODAY)).toEqual({ firstName: 'required', secondName: 'required', city: 'required', date: 'required' })
    expect(stdProblems({ ...good, date: '2026-12-28' }, TODAY).date).toBe('past')
    expect(stdProblems({ ...good, date: TODAY }, TODAY)).toEqual({})
    expect(stdProblems({ ...good, date: '2031-12-29' }, TODAY)).toEqual({})
    expect(stdProblems({ ...good, date: '2031-12-30' }, TODAY).date).toBe('tooFar')
    expect(stdProblems({ ...good, message: 'види www.nesto' }, TODAY).message).toBe('link')
    expect(stdProblems({ ...good, message: 'nesto.com/abc' }, TODAY).message).toBe('link')
    expect(stdProblems({ ...good, message: 'Се гледаме! 18.09.2027, ќе биде убаво...' }, TODAY)).toEqual({})
    expect(stdProblems({ ...good, city: 'а'.repeat(81) }, TODAY).city).toBe('tooLong')
  })

  it('fills the design with the names, the day and the city only', () => {
    const content = stdContent(good, 'mk', i18n.global.t)
    expect(content).toMatchObject({ bride: 'Ана', groom: 'Марко', day: '18', year: '2027', place: 'Скопје', rsvpBy: '', program: [], story: [] })
    expect(content.dateText).toContain('2027')
  })

  it('makes a calendar entry for the whole day, over the end of a month too', () => {
    const file = stdCalendar({ ...good, date: '2027-12-31', city: 'Скопје, Центар' }, 'Ана и Марко', 'abc')
    expect(file).toContain('DTSTART;VALUE=DATE:20271231')
    expect(file).toContain('DTEND;VALUE=DATE:20280101')
    expect(file).toContain('LOCATION:Скопје\\, Центар')
    expect(file).toContain('UID:abc@ivyevents.mk')
  })

  it('keeps the draft, and brings back only somebody who was about to share', () => {
    expect(pendingStdPath('mk')).toBeNull()
    keepStdDraft(good, 'r1')
    expect(readStdDraft()).toMatchObject({ requestId: 'r1', form: { firstName: 'Ана' } })
    expect(pendingStdPath('mk')).toBeNull()
    keepStdDraft(good, 'r1', true)
    expect(pendingStdPath('sq')).toBe('/sq/save-the-date')
    vi.useFakeTimers({ now: Date.now() + 25 * 3600 * 1000 })
    expect(pendingStdPath('sq')).toBeNull()
    forgetStdDraft()
    expect(readStdDraft()).toBeNull()
    localStorage.setItem('std_draft_v1', '{broken')
    expect(readStdDraft()).toBeNull()
  })

  it('draws its words under the cover once', () => {
    const doc = document.implementation.createHTMLDocument('')
    expect(coverStrip(doc)).toBeNull()
    document.body.innerHTML = '<header data-sec="hero"><p data-k="dateText">x</p></header>'
    coverStrip(document)
    coverStrip(document)
    expect(document.querySelectorAll('[data-ivy-note]')).toHaveLength(1)
    expect(document.querySelector('header').nextElementSibling.hasAttribute('data-ivy-note')).toBe(true)
  })

  it('is counted without its code', () => {
    expect(withoutGiftKey('/mk/std/AbC-123')).toBe('/mk/std/{id}')
    expect(withoutGiftKey('/mk/gift/tok')).toBe('/mk/gift/{id}')
  })
})
