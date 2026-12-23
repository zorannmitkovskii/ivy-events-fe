import { describe, it, expect, vi, beforeEach } from 'vitest'

/**
 * QA 23.12: "Open example" in the designs catalogue showed the signed-in
 * person's own last event ("QA2 Ива & QA2 Петар") under the design's name,
 * because the page fell back to the event kept in this browser whenever the
 * address had no ?eventId. That event stands in only for the editor
 * (?edit=true); a plain design address is the design's demo.
 */

const route = { query: {}, params: { design: 'persian-wedding', lang: 'mk' } }
vi.mock('vue-router', () => ({ useRoute: () => route, useRouter: () => ({}) }))
vi.mock('@/services/auth.service', () => ({
  isAuthenticated: () => true,
  getUsername: () => null,
}))

const { setEventId } = await import('@/store/onboarding.store')
const { useInvitationData } = await import('@/composables/useInvitationData')
const { useInvitationEditMode } = await import('@/composables/useInvitationEditMode')

beforeEach(() => {
  localStorage.clear()
  setEventId('my-event')
})

describe('a design opened from the catalogue', () => {
  it('shows the demo, not the event kept in this browser', () => {
    route.query = {}
    expect(useInvitationData().eventId).toBe('')
    expect(useInvitationEditMode().eventId.value).toBe(null)
  })

  it('a guest preview without ?eventId is not the stored event either', () => {
    route.query = { preview: '1' }
    expect(useInvitationData().eventId).toBe('')
    expect(useInvitationEditMode().eventId.value).toBe(null)
  })
})

describe('the editor', () => {
  it('still opens the stored event without ?eventId', () => {
    route.query = { edit: 'true' }
    expect(useInvitationData().eventId).toBe('my-event')
    expect(useInvitationEditMode().eventId.value).toBe('my-event')
  })

  it('a new invitation (?new=1) never takes the stored event', () => {
    route.query = { edit: 'true', new: '1' }
    expect(useInvitationData().eventId).toBe('')
    expect(useInvitationEditMode().eventId.value).toBe(null)
  })

  it('an explicit ?eventId always wins', () => {
    route.query = { eventId: 'other' }
    expect(useInvitationData().eventId).toBe('other')
    expect(useInvitationEditMode().eventId.value).toBe('other')
  })
})
