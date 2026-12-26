import { describe, it, expect, beforeEach, vi } from 'vitest'

const auth = vi.hoisted(() => ({ signedIn: false, roles: [] }))
vi.mock('@/services/auth.service', async (original) => ({
  ...(await original()),
  isAuthenticated: () => auth.signedIn,
  getRoles: () => auth.roles,
}))
import { onboardingStore, setEventDetails, setEventId, setInvitationPath, setSelectedCategory, clearForNewEvent } from '@/store/onboarding.store'
import { mayTakeDesign, takeDesign, takeDesignRoute } from '@/utils/takeDesign'

beforeEach(() => {
  auth.signedIn = false
  auth.roles = []
  clearForNewEvent()
  setEventId('')
})

describe('a design taken straight into the editor', () => {
  it('opens as a new invitation', () => {
    expect(takeDesignRoute('ohrid', 'sq')).toEqual({
      name: 'weddingInvitation', params: { lang: 'sq', design: 'ohrid' }, query: { edit: 'true', new: '1' },
    })
  })
  it.each([
    ['ohrid', 'WEDDING', ''], ['coastal-breeze', 'WEDDING', ''], ['corp-classic', 'CORPORATE', ''], ['prom-disco', 'PROM', ''],
    ['grad-gala', 'GRADUATION', ''], ['kids-space', 'BIRTHDAY', 'BIRTHDAY_CHILD'], ['bday-vinyl', 'BIRTHDAY', 'BIRTHDAY_ADULT'],
  ])('%s is for its own kind of event', (design, category, type) => {
    setSelectedCategory('WEDDING')
    takeDesign(design)
    expect([onboardingStore.selectedCategory, onboardingStore.selectedTypeCode]).toEqual([category, type])
  })
  it('does not open on the last saved event\'s names', () => {
    setEventDetails({ brideName: 'Ана', groomName: 'Марко' })
    setEventId('e-1')
    takeDesign('ohrid')
    expect(onboardingStore.eventDetails.brideName).toBe('')
  })
  it('keeps what was typed for an invitation not saved yet, and forgets its other design', () => {
    setEventDetails({ brideName: 'Ана', groomName: 'Марко' })
    setInvitationPath('invitations/boho')
    takeDesign('ohrid')
    expect(onboardingStore.eventDetails.brideName).toBe('Ана')
    expect(onboardingStore.invitationPath).toBe('')
  })
  it('is not for a vendor or an admin', () => {
    expect(mayTakeDesign()).toBe(true)
    auth.signedIn = true
    auth.roles = ['USER']
    expect(mayTakeDesign()).toBe(true)
    auth.roles = ['USER', 'VENDOR']
    expect(mayTakeDesign()).toBe(false)
  })
})
