import { describe, expect, it } from 'vitest'
import { overlaps, retimed, spanOf } from '@/utils/programme'

const line = (id, startsAt, endsAt, more = {}) => ({ id, startsAt, endsAt, nextDay: false, visibility: 'TEAM', ...more })
const times = (lines) => lines.map((one) => `${one.id} ${one.startsAt}-${one.endsAt ?? ''}${one.nextDay ? '+' : ''}`)

describe('the time of an activity', () => {
  it('goes past midnight when it ends before it starts, and starts there when it says so', () => {
    expect(spanOf(line('a', '22:00', '01:00'))).toEqual({ from: 1320, to: 1500 })
    expect(spanOf(line('a', '00:30', null, { nextDay: true }))).toEqual({ from: 1470, to: null })
  })
})

describe('activities at the same time', () => {
  it('meet over a person, a space, a vendor or the guests', () => {
    const a = line('a', '22:00', '01:00', { responsible: 'Ивана', space: 'Сала' })
    const b = line('b', '00:30', '00:45', { nextDay: true, responsible: ' ивана ', space: 'Градина' })
    expect(overlaps([a, b]).map((one) => one.kind)).toEqual(['responsible'])
    expect(overlaps([{ ...a, visibility: 'PUBLIC' }, { ...b, visibility: 'PUBLIC', responsible: '' }]).map((one) => one.kind)).toEqual(['guests'])
  })
  it('do not when one follows the other, nor when nothing is shared', () => {
    expect(overlaps([line('a', '17:00', '18:00', { space: 'Сала' }), line('b', '18:00', '19:00', { space: 'Сала' })])).toEqual([])
    expect(overlaps([line('a', '17:00', '18:00'), line('b', '17:30', '19:00')])).toEqual([])
  })
})

describe('a new order', () => {
  const day = [line('a', '17:00', '18:00'), line('b', '18:15', '18:45'), line('c', '19:00', '20:00')]
  it('keeps the start, the lengths and the pauses, and leaves the rest alone', () => {
    const next = retimed(day, ['b', 'a', 'c'])
    expect(times(next)).toEqual(['b 17:00-17:30', 'a 17:45-18:45', 'c 19:00-20:00'])
    expect(next.map((one) => one.changed)).toEqual([true, true, false])
    expect(next[0].was).toBe('18:15')
  })
  it('gives an activity without an end the time until the next one', () => {
    expect(times(retimed([line('a', '17:00', null), line('b', '18:00', null)], ['b', 'a']))).toEqual(['b 17:00-', 'a 17:30-'])
  })
  it('crosses midnight', () => {
    expect(times(retimed([line('a', '23:00', '23:30'), line('b', '23:30', '00:30')], ['b', 'a']))).toEqual(['b 23:00-00:00', 'a 00:00-00:30+'])
  })
  it('that is the old one changes nothing', () => {
    expect(retimed(day, ['a', 'b', 'c']).some((one) => one.changed)).toBe(false)
  })
})
