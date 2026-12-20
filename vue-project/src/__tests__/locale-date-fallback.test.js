import { describe, it, expect, beforeAll, afterAll, afterEach } from 'vitest'
import {
  formatLocalDate,
  writeLocalDate,
  needsFallback,
  installLocaleDateFallback,
  __setRuntimeSupport,
} from '@/utils/localeDate'

/*
 * Chrome has no Intl data for mk / sq and answers in English. Node has it, so
 * these tests pretend it does not, the way Chrome behaves.
 */
const day = new Date(2027, 8, 18, 17, 0, 0) // 18 Sep 2027, Saturday, 17:00 local

describe('dates in mk / sq without Intl data', () => {
  beforeAll(() => {
    __setRuntimeSupport('mk', false)
    __setRuntimeSupport('sq', false)
    installLocaleDateFallback()
  })
  afterAll(() => {
    __setRuntimeSupport('mk', undefined)
    __setRuntimeSupport('sq', undefined)
  })

  it('writes the Macedonian month and weekday', () => {
    expect(formatLocalDate(day, 'mk', { day: 'numeric', month: 'long', year: 'numeric' })).toBe('18 септември 2027')
    expect(formatLocalDate(day, 'mk-MK', { day: 'numeric', month: 'short', year: 'numeric' })).toBe('18 сеп. 2027')
    expect(formatLocalDate(day, 'mk', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }))
      .toBe('сабота, 18 септември 2027')
  })

  it('writes the Albanian month', () => {
    expect(formatLocalDate(day, 'sq', { day: 'numeric', month: 'long', year: 'numeric' })).toBe('18 shtator 2027')
    expect(formatLocalDate(day, 'sq-AL', { month: 'long', year: 'numeric' })).toBe('shtator 2027')
  })

  it('reads dateStyle / timeStyle and UTC calendar days', () => {
    expect(formatLocalDate(day, 'mk', { dateStyle: 'medium' })).toBe('18 сеп. 2027')
    expect(formatLocalDate(day, 'mk', { dateStyle: 'medium', timeStyle: 'short' })).toBe('18 сеп. 2027 17:00')
    expect(formatLocalDate('2027-09-18T00:00:00Z', 'mk', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }))
      .toBe('18 септември 2027')
  })

  it('routes the Date methods through it for mk / sq only', () => {
    expect(day.toLocaleDateString('mk', { day: 'numeric', month: 'long', year: 'numeric' })).toBe('18 септември 2027')
    expect(day.toLocaleTimeString('mk-MK', { hour: 'numeric', minute: '2-digit', hour12: false })).toBe('17:00')
    expect(day.toLocaleDateString('mk')).toBe('18.09.2027')
    expect(day.toLocaleDateString('mk', { month: 'long' })).toBe('септември')
    expect(day.toLocaleDateString('en-US', { day: 'numeric', month: 'long', year: 'numeric' })).toBe('September 18, 2027')
  })

  it('returns empty for a missing or broken date', () => {
    expect(formatLocalDate('', 'mk')).toBe('')
    expect(formatLocalDate('nope', 'mk')).toBe('')
  })
})

describe('a runtime that has the data', () => {
  afterEach(() => __setRuntimeSupport('mk', undefined))

  it('leaves it to Intl', () => {
    __setRuntimeSupport('mk', true)
    expect(needsFallback('mk')).toBe(false)
    expect(formatLocalDate(day, 'mk', { day: 'numeric', month: 'long', year: 'numeric' }))
      .toBe(new Intl.DateTimeFormat('mk', { day: 'numeric', month: 'long', year: 'numeric' }).format(day))
  })

  it('never takes over another language', () => {
    expect(needsFallback('en')).toBe(false)
    expect(writeLocalDate(day, 'mk', {}, 'time')).toBe('17:00:00')
  })
})
