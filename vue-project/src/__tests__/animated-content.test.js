import { describe, it, expect } from 'vitest'
import { buildContent, buildProgram, clock, greetingFor, hiddenParts, onlyEntered } from '@/animated/content.js'

const t = (key) => key
const config = {
  brideName: 'Ана', groomName: 'Марко',
  weddingDateTime: '2027-09-18T17:00:00', eventTimezone: 'Europe/Skopje',
  venue: 'Ресторан Вардар', location: 'Скопје', locationMapUrl: 'https://maps.example/venue',
}
const church = { type: 'CHURCH', time: '16:00', location: { venueName: 'Св. Климент', latitude: 41.9, longitude: 21.4 } }
const party = { type: 'RECEPTION', time: '19:00', location: null }

describe('the content of an animated invitation', () => {
  it("has the couple's initials, or one person's name and surname", () => {
    const of = (brideName, groomName = '') => buildContent({ config: { ...config, brideName, groomName }, t }).initials
    expect(of('Ива', 'Петар')).toEqual(['И', 'П'])
    expect(of('Ана Петровска')).toEqual(['А', 'П'])
    expect(of('Дипломирање на Ана')).toEqual(['Д'])
  })

  it('writes the date in the language of the invitation', () => {
    const mk = buildContent({ config, details: [], agenda: [], lang: 'mk', t })
    expect(mk).toMatchObject({ weekday: 'Сабота', day: '18', month: 'септември', year: '2027', dateNum: '18 · 09 · 2027' })
    // Some ICU versions write the "г." after the year.
    expect(mk.dateText).toMatch(/^Сабота · 18 септември 2027( г\.)?$/)
    // 17:00 in Skopje, in summer time.
    expect(mk.dateISO).toBe('2027-09-18T15:00:00.000Z')
    expect(buildContent({ config, lang: 'en', t }).dateText).toBe('Saturday · September 18, 2027')
    expect(buildContent({ config, lang: 'sq', t }).month).toBe('shtator')
  })

  it('takes initials and a single name of a title-only event', () => {
    const c = buildContent({ config: { ...config, brideName: 'ѓорѓи', groomName: '' }, lang: 'mk', t })
    expect(c.initials).toEqual(['Ѓ'])
    expect(c.groom).toBe('')
  })

  it('has the child\'s name and the time, and an age only when there is one', () => {
    const birthday = { ...config, brideName: 'Мила', groomName: '' }
    expect(buildContent({ config: birthday, lang: 'mk', t })).toMatchObject({ name: 'Мила', time: '17:00', age: '' })
    expect(buildContent({ config: { ...birthday, celebratedAge: 5 }, lang: 'mk', t }).age).toBe('5')
  })

  it('leaves the date out when there is none', () => {
    const c = buildContent({ config: { ...config, weddingDateTime: '' }, lang: 'mk', t })
    expect(c).toMatchObject({ dateISO: '', dateText: '', dateNum: '', weekday: '', rsvpBy: '' })
    expect(hiddenParts(c)).toContain('count')
  })

  it('has stories with a year, a title or a text only', () => {
    const c = buildContent({ config, lang: 'mk', t, stories: [
      { date: '2019-05-04', title: 'Средба', description: 'Во Охрид' }, { date: '2020', title: '', description: '' },
    ] })
    expect(c.story).toEqual([{ yr: '2019', title: 'Средба', text: 'Во Охрид' }])
  })
})

describe('the programme', () => {
  it('joins an agenda entry with the detail of the same kind and sorts by time', () => {
    const rows = buildProgram({ config, t, details: [party, church], agenda: [
      { type: 'FIRST_DANCE', time: '21:00', title: 'Прв танц', description: '' },
      { type: 'CHURCH', time: '16:00', title: 'Црква', description: 'Носете насмевка' },
      { type: 'START_BRIDE', time: '14:30', title: 'Невеста', description: 'Дома' },
    ] })
    expect(rows.map((r) => [r.time, r.item])).toEqual([['14:30', 'agenda'], ['16:00', 'details'], ['19:00', 'details'], ['21:00', 'agenda']])
    expect(rows[1]).toMatchObject({ where: 'Св. Климент', text: 'Носете насмевка', s: '20270918T140000Z', e: '20270918T160000Z' })
    expect(rows[1].map).toContain('41.9')
    expect(rows[3].map).toBe('')
  })

  it('keeps an entry of the same kind at another time', () => {
    const rows = buildProgram({ config, t, details: [church], agenda: [{ type: 'CHURCH', time: '12:00', title: 'Црква' }] })
    expect(rows).toHaveLength(2)
  })

  it('says when and where an event without details is', () => {
    expect(buildProgram({ config, t })).toEqual([expect.objectContaining({
      time: '17:00', where: 'Ресторан Вардар, Скопје', map: 'https://maps.example/venue', item: 'info',
    })])
    expect(buildProgram({ config: { weddingDateTime: '' }, t })).toEqual([])
  })

  it('has no calendar entry without a time', () => {
    const [row] = buildProgram({ config, t, details: [{ ...church, time: '' }] })
    expect(row).toMatchObject({ time: '', s: '', e: '' })
  })

  it('reads times as they are saved', () => {
    expect([clock('9:05'), clock('2:30 PM'), clock('12:00 AM'), clock('14:30:00'), clock('наскоро'), clock(null)])
      .toEqual(['09:05', '14:30', '00:00', '14:30', '', ''])
  })
})

describe('what is left out', () => {
  it('is every part with nothing in it, and a reply that is switched off', () => {
    const empty = buildContent({ config: { weddingDateTime: '' }, lang: 'mk', t })
    expect(hiddenParts(empty, { rsvp: false })).toEqual(['count', 'story', 'program', 'speakers', 'gallery', 'info', 'rsvp'])
    const full = buildContent({ config, details: [church], stories: [{ title: 'А' }], lang: 'mk', t })
    expect(hiddenParts(full, { photos: ['a.jpg'] })).toEqual(['speakers', 'info'])
    const companyInfo = { company: ' Вардар Тек ', kind: 'Конференција', tagline: '', speakers: [{ name: 'Ана' }, { name: ' ' }] }
    const corporate = buildContent({ config: { ...config, companyInfo }, lang: 'mk', t })
    expect(corporate).toMatchObject({
      company: 'Вардар Тек', kind: 'Конференција', tagline: '', speakers: [{ name: 'Ана', role: '', text: '' }],
    })
    expect(hiddenParts(corporate)).not.toContain('speakers')
  })
})

describe('what guests see of an event that is not filled in', () => {
  it('has no day and no place, not the example ones', () => {
    const seen = buildContent({ config: onlyEntered(config, { event: { coupleNames: {} } }), lang: 'mk', t })
    expect(seen).toMatchObject({ dateText: '', place: '', venue: '', program: [], bride: 'Ана' })
    expect(hiddenParts(seen)).toContain('count')
  })
  it('has what was entered, and a place without an address keeps to its name', () => {
    expect(onlyEntered(config, { event: { startDate: 1 }, location: { venueName: 'Ресторан Вардар' } })).toEqual(config)
    expect(onlyEntered(config, { event: { startDate: 1 }, location: { city: 'Скопје' } })).toMatchObject({ venue: '', location: 'Скопје' })
  })
  it('leaves the design\'s own demo as it is', () => {
    expect(onlyEntered(config, {})).toBe(config)
  })
})

describe('the greeting', () => {
  const people = (...names) => names.map((name) => ({ name }))
  it('names the people on the personal link by their first names', () => {
    expect(greetingFor(people('Елена Стојанова'), 'mk')).toBe('Драги Елена,')
    expect(greetingFor(people('Ана А', 'Марко А'), 'mk')).toBe('Драги Ана и Марко,')
    expect(greetingFor(people('Ана', 'Марко', 'Петар'), 'en')).toBe('Dear Ана, Марко and Петар,')
    expect(greetingFor(people('Agim Aliu'), 'sq')).toBe('I/E dashur Agim,')
    expect(greetingFor(people('A', 'B', 'C', 'D', 'E'), 'sq')).toBe('Të dashur A, B, C…')
  })
  it('is formal for a company\'s event', () => {
    const formal = { formal: true }
    expect(greetingFor(people('Елена Стојанова'), 'mk', formal)).toBe('Почитуван/а Елена Стојанова,')
    expect(greetingFor(people('Ана А', 'Марко Б'), 'sq', formal)).toBe('Të nderuar Ана А dhe Марко Б,')
    expect([greetingFor([], 'mk', formal), greetingFor([], 'sq', formal), greetingFor([], 'en', formal)])
      .toEqual(['Почитувани,', 'Të nderuar,', 'Dear guests,'])
  })
  it('is for the friends at a child\'s birthday', () => {
    const friends = { friends: true }
    expect(['mk', 'sq', 'en', 'de'].map((l) => greetingFor([], l, friends)))
      .toEqual(['Драги другарчиња,', 'Të dashur miq,', 'Dear friends,', 'Dear friends,'])
    expect(greetingFor(people('Елена Стојанова'), 'mk', friends)).toBe('Драги Елена,')
  })

  it('is for the friends at a grown-up\'s birthday', () => {
    const friends = { friends: 'adults' }
    expect(['mk', 'sq', 'en', 'de'].map((l) => greetingFor([], l, friends)))
      .toEqual(['Драги пријатели,', 'Të dashur miq,', 'Dear friends,', 'Dear friends,'])
    expect(greetingFor(people('Елена Стојанова'), 'mk', friends)).toBe('Драги Елена,')
  })
  it('is for the guests on the shared link', () => {
    expect([greetingFor([], 'mk'), greetingFor([], 'sq'), greetingFor([], 'en')]).toEqual(['Драги гости,', 'Të dashur mysafirë,', 'Dear guests,'])
  })
})
