import { describe, expect, it } from 'vitest'
import { eventDay } from '@/utils/localeDate'

describe('the day of an event', () => {
  it('is the written day at midnight here, whatever the zone', () => {
    for (const written of ['2027-06-12', '2027-06-12T22:30:00Z']) {
      const day = eventDay(written)
      expect([day.getFullYear(), day.getMonth(), day.getDate(), day.getHours()]).toEqual([2027, 5, 12, 0])
    }
  })
  it('of nothing is no date', () => {
    expect(Number.isNaN(eventDay(null).getTime())).toBe(true)
    expect(Number.isNaN(eventDay('утре').getTime())).toBe(true)
  })
})
