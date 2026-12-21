import { beforeEach, describe, expect, it } from 'vitest'
import { onboardingStore, setEventDetails, setEventId, setInvitationName, setInvitationPath, setSelectedCategory, setEmail } from '@/store/onboarding.store'
import { getStartChoice, START_CHOICE, startNewEvent } from '@/utils/creationDraft'

/*
  "New event" from a dashboard used to open the wizard on the previous event:
  an agency creating its second wedding found the first couple's names, date,
  venue and design already filled in, and the first two steps ticked.
*/
describe('starting a new event from a dashboard', () => {
  beforeEach(() => {
    localStorage.clear()
    sessionStorage.clear()
    setEmail('agency@ivy.test')
    setEventId('event-1')
    setSelectedCategory('WEDDING')
    setInvitationName('coastal-breeze')
    setInvitationPath('invitations/coastal-breeze')
    setEventDetails({
      brideName: 'Ана', groomName: 'Бојан', title: '', date: '2027-06-12', time: '18:00',
      timezone: 'Europe/Skopje', location: { name: 'Хотел Александар Палас', address: 'Скопје' },
    })
  })

  it('forgets the previous event\'s basics, category and design', () => {
    startNewEvent()

    expect(onboardingStore.eventDetails.brideName).toBe('')
    expect(onboardingStore.eventDetails.date).toBe('')
    expect(onboardingStore.eventDetails.location.name).toBe('')
    expect(onboardingStore.selectedCategory).toBe('')
    expect(onboardingStore.invitationName).toBe('')
    expect(onboardingStore.invitationPath).toBe('')
  })

  it('keeps the account and the selected event', () => {
    startNewEvent()

    expect(onboardingStore.email).toBe('agency@ivy.test')
    expect(onboardingStore.eventId).toBe('event-1')
  })

  it('answers "continue or start new" with new', () => {
    startNewEvent()

    expect(getStartChoice()).toBe(START_CHOICE.NEW)
  })
})
