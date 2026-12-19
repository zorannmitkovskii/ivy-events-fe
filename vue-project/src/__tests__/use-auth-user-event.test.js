import { describe, it, expect, beforeEach } from 'vitest'
import { useAuthUser } from '@/composables/useAuthUser'
import { onboardingStore } from '@/store/onboarding.store'
import { authStore } from '@/store/auth.store'

// The catering, announcements, contributions, approvals, post-event and
// check-in pages take the open event from useAuthUser(). On production they
// all sent eventId=null, because only the user record was read and it never
// carries an event.
describe('useAuthUser().eventId', () => {
  beforeEach(() => {
    onboardingStore.eventId = ''
    authStore.user = null
  })

  it('is the event open in the dashboard', () => {
    onboardingStore.eventId = '8924484d-ff82-43f2-b8e2-405813312db9'
    authStore.user = { email: 'a@b.c' }

    expect(useAuthUser().eventId.value).toBe('8924484d-ff82-43f2-b8e2-405813312db9')
  })

  it('follows a switch to another event', () => {
    onboardingStore.eventId = 'event-a'
    const { eventId } = useAuthUser()

    onboardingStore.eventId = 'event-b'

    expect(eventId.value).toBe('event-b')
  })

  it('falls back to an eventId on the user record', () => {
    authStore.user = { eventId: 'from-user' }

    expect(useAuthUser().eventId.value).toBe('from-user')
  })

  it('is null, never a placeholder, when no event is open', () => {
    expect(useAuthUser().eventId.value).toBeNull()
  })
})
