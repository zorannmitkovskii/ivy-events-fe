import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import i18n from '@/i18n'
import mk from '@/i18n/locales/mk.json'
import en from '@/i18n/locales/en.json'
import sq from '@/i18n/locales/sq.json'
import { ApiError, getErrorMessage } from '@/services/apiError'

const at = (locale) => { i18n.global.locale.value = locale }
const api = (errorCode, status, detail = null, message = 'Technical') => new ApiError({ errorCode, status, detail, message })
const axiosError = (status, data) => Object.assign(new Error(`Request failed with status code ${status}`), { isAxiosError: true, response: { status, data } })

let before
beforeEach(() => { before = i18n.global.locale.value })
afterEach(() => { i18n.global.locale.value = before })

describe('what a person reads when something fails', () => {
  it('shows the server sentence only to somebody who reads its language', () => {
    const refusal = api('BR_VALIDATION_FAILED', 422, 'Понудата истече. Направи нова верзија.')
    at('mk')
    expect(getErrorMessage(refusal)).toBe('Понудата истече. Направи нова верзија.')
    at('en')
    expect(getErrorMessage(refusal)).toBe(en.errors.invalid)
    at('sq')
    expect(getErrorMessage(refusal)).toBe(sq.errors.invalid)
  })

  it('never shows a technical message', () => {
    at('mk')
    expect(getErrorMessage(axiosError(500))).toBe(mk.errors.server)
    expect(getErrorMessage(axiosError(413))).toBe(mk.errors.tooLarge)
    expect(getErrorMessage(axiosError(429))).toBe(mk.errors.tooMany)
    expect(getErrorMessage(Object.assign(new Error('Network Error'), { isAxiosError: true, code: 'ERR_NETWORK' }))).toBe(mk.errors.network)
    expect(getErrorMessage(new TypeError("Cannot read properties of undefined (reading 'id')"))).toBe(mk.errors.unknown)
    expect(getErrorMessage(new Error('Missing eventId'))).toBe(mk.errors.unknown)
    expect(getErrorMessage(null)).toBe(mk.errors.unknown)
    expect(getErrorMessage(api('INTERNAL_SERVER_ERROR', 500, 'org.hibernate.LazyInitializationException'))).toBe(mk.errors.server)
  })

  it('reads the server contract out of a plain axios error too', () => {
    at('mk')
    const body = { success: false, data: { errorCode: 'AUTHZ_ACCESS_DENIED', status: 403, message: 'Access denied' } }
    expect(getErrorMessage(axiosError(403, body))).toBe(mk.errors.codes.AUTHZ_ACCESS_DENIED)
  })

  it('lets a form say what a status means there', () => {
    at('mk')
    expect(getErrorMessage(api('AUTHN_FAILED', 401), { 401: mk.auth.login.badCredentials })).toBe('Погрешна е-пошта или лозинка.')
    expect(getErrorMessage(api('DUPLICATE_RESOURCE', 409, null, "A user with email 'a@b.mk' already exists in realm 'x'"))).toBe(mk.errors.codes.CONFLICT_OBJECT_ALREADY_EXISTS)
  })

  it('has every text in all three languages', () => {
    const keys = (o, p = '') => Object.entries(o).flatMap(([k, v]) => typeof v === 'object' ? keys(v, `${p}${k}.`) : [`${p}${k}`]).sort()
    expect(keys(en.errors)).toEqual(keys(mk.errors))
    expect(keys(sq.errors)).toEqual(keys(mk.errors))
  })
})
