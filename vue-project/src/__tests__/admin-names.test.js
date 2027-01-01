import { describe, expect, it } from 'vitest'
import { mount } from '@vue/test-utils'
import { createI18n } from 'vue-i18n'
import mk from '@/i18n/locales/mk.json'
import { dayText, momentDayText, momentText, readable, useAdminNames } from '@/composables/useAdminNames'

/** What the admin reads instead of codes (AD-12). */
function names(locale = 'mk') {
  let found
  mount({ template: '<i />', setup() { found = useAdminNames(); return {} } },
    { global: { plugins: [createI18n({ legacy: false, locale, messages: { mk } })] } })
  return found
}

describe('the admin in Macedonian (AD-12)', () => {
  it('names kinds, statuses and packages', () => {
    const { kindName, eventStatus, packageName, packageNames } = names()
    expect(kindName('WEDDING')).toBe('Свадба')
    expect(eventStatus('DRAFT')).toBe('Нацрт')
    expect(packageName('INV_PRO')).toBe('Покана Pro')
    // What a payment bought is codes and an extra service's own name together.
    expect(packageNames(['VENDOR_PLAN:BASIC:YEAR', 'VENDOR_PLAN:FEATURED:MONTH', 'AGENCY_PLAN:YEAR'])).toBe('План за добавувач, годишно, Истакнато место, месечно, Пакет за агенција, годишно')
    expect(packageNames(['INV_PRO', 'Дополнителен простор'])).toBe('Покана Pro, Дополнителен простор')
  })

  it('never leaves an empty badge', () => {
    const { eventStatus, packageName, packageNames } = names()
    expect(eventStatus('ON_HOLD')).toBe('On hold')
    expect(packageName(null)).toBe('—')
    expect(packageNames([])).toBe('—')
    expect(readable('PRO')).toBe('Pro')
  })

  it('keeps a day where it is, and puts a moment in Skopje', () => {
    expect(dayText('2026-02-24', 'mk')).toBe('24.02.2026')
    expect(dayText('2026-02-24', 'en')).toBe('24/02/2026')
    // Written by the server in UTC, with and without saying so.
    expect(momentText('2026-02-24T23:30:00', 'mk')).toBe('25.02.2026, 00:30')
    expect(momentText('2026-07-24T23:30:00Z', 'mk')).toBe('25.07.2026, 01:30')
    expect(momentText('2026-02-24T13:05:09+01:00', 'mk', { seconds: true })).toBe('24.02.2026, 13:05:09')
    expect(momentDayText('2026-02-24T23:30:00', 'mk')).toBe('25.02.2026')
    expect(momentText(null, 'mk')).toBe('—')
    expect(dayText('', 'mk')).toBe('—')
  })
})
