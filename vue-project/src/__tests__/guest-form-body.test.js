import { describe, it, expect, vi } from 'vitest'

/**
 * The guest form in the server's words (QA 19.12.2026).
 *
 * <p>The form sent `phone` and `{ value }`; the server reads `phoneNumber`
 * and `{ name }`, and on an edit `names` and `dieatary`. So a phone number and
 * a dietary choice were dropped on every save and a rename on every edit,
 * with a 200 each time.
 */

vi.mock('@/services/baseUrl', () => ({ baseUrl: 'http://api.test' }))

const { guestCreateBody, guestUpdateBody } = await import('@/services/guests.service')

const FORM = {
  name: 'Ана Петрова',
  phone: '070111222',
  email: 'ana@example.com',
  note: 'доаѓа со пријател',
  allergies: 'ореви',
  inviteStatus: 'CONFIRMED',
  isChild: false,
  dietary: { name: 'OTHER', description: 'без лук' },
}

describe('guestCreateBody', () => {
  it('sends the phone and dietary choice under the names the server reads', () => {
    expect(guestCreateBody(FORM, 'event-1')).toEqual({
      eventId: 'event-1',
      guests: [{ name: 'Ана Петрова', isChild: false }],
      phoneNumber: '070111222',
      email: 'ana@example.com',
      note: 'доаѓа со пријател',
      allergies: 'ореви',
      inviteStatus: 'CONFIRMED',
      isChild: false,
      numOfGuests: 1,
      dietaryPreferences: { name: 'OTHER', description: 'без лук' },
    })
  })

  it('sends nothing for an empty field', () => {
    const body = guestCreateBody({ name: 'Марко', inviteStatus: 'PENDING', dietary: null }, 'event-1')

    expect(body.phoneNumber).toBeNull()
    expect(body.email).toBeNull()
    expect(body.dietaryPreferences).toBeNull()
  })
})

describe('guestUpdateBody', () => {
  it('sends the name as names, and the dietary choice as dieatary', () => {
    const body = guestUpdateBody(FORM)

    expect(body.names).toEqual(['Ана Петрова'])
    expect(body.allergies).toBe('ореви')
    expect(body.phoneNumber).toBe('070111222')
    expect(body.dieatary).toEqual({ name: 'OTHER', description: 'без лук' })
    expect(body).not.toHaveProperty('phone')
    expect(body).not.toHaveProperty('dietaryPreferences')
  })

  it('clears emptied fields and "no restrictions" instead of leaving the old ones', () => {
    const body = guestUpdateBody({ name: 'Ана', inviteStatus: 'PENDING', phone: null, email: null, note: null, dietary: null })

    expect(body.phoneNumber).toBe('')
    expect(body.email).toBe('')
    expect(body.note).toBe('')
    expect(body.dieatary).toEqual({ name: null, description: null })
  })
})
