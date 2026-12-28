import { describe, it, expect, beforeEach, vi } from 'vitest'

const auth = vi.hoisted(() => ({ signedIn: false, roles: [] }))
vi.mock('@/services/auth.service', async (original) => ({
  ...(await original()),
  isAuthenticated: () => auth.signedIn,
  getRoles: () => auth.roles,
}))
import { onboardingStore, setEventDetails, setEventId, setInvitationPath, setSelectedCategory, setChosenPackage, clearForNewEvent } from '@/store/onboarding.store'
import { startNewEvent } from '@/utils/creationDraft'
import { draftInTheWay, mayTakeDesign, resumeDraftRoute, takeDesign, takeDesignRoute } from '@/utils/takeDesign'

beforeEach(() => {
  auth.signedIn = false
  auth.roles = []
  clearForNewEvent()
  setEventId('')
})

describe('a design taken straight into the editor', () => {
  it('opens as a new invitation', () => {
    expect(takeDesignRoute('ohrid', 'sq')).toEqual({
      name: 'weddingInvitation', params: { lang: 'sq', design: 'ohrid' }, query: { edit: 'true', new: '1', fix: 'brideName' },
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
  it('keeps the package picked on the price list, which an event started from a dashboard does not', () => {
    setChosenPackage('INV_PRO', 'PROM')
    takeDesign('prom-disco')
    expect([onboardingStore.selectedPackageType, onboardingStore.selectedPackageCategory]).toEqual(['INV_PRO', 'PROM'])
    startNewEvent()
    expect(onboardingStore.selectedPackageType).toBe('')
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
  it('asks only when another invitation of the person\'s own is in the way', () => {
    expect(draftInTheWay('ohrid')).toBeNull()
    // Basics typed, no design yet: this one is simply the next step.
    setSelectedCategory('WEDDING')
    setEventDetails({ brideName: 'Ана', groomName: 'Марко' })
    expect(draftInTheWay('ohrid')).toBeNull()
    setInvitationPath('invitations/boho')
    expect(draftInTheWay('boho')).toBeNull()
    expect(draftInTheWay('ohrid')).toMatchObject({ sameEvent: true, draft: { name: 'Ана & Марко', design: 'boho' } })
    expect(draftInTheWay('kids-space')).toMatchObject({ sameEvent: false })
  })
  it('changes nothing by asking; the other kind of event replaces the draft only when told to', () => {
    setSelectedCategory('WEDDING')
    setEventDetails({ brideName: 'Ана', groomName: 'Марко' })
    setInvitationPath('invitations/boho')
    const { draft } = draftInTheWay('kids-space')
    expect(onboardingStore.eventDetails.brideName).toBe('Ана')
    expect(resumeDraftRoute(draft, 'mk')).toEqual({
      name: 'weddingInvitation', params: { lang: 'mk', design: 'boho' }, query: { edit: 'true', new: '1' },
    })
    takeDesign('kids-space', { replace: true })
    expect(onboardingStore.eventDetails.brideName).toBe('')
    expect(onboardingStore.selectedCategory).toBe('BIRTHDAY')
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
