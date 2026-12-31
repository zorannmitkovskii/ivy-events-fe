import { beforeEach, describe, expect, it, vi } from 'vitest'
import { checkAccount, goTo, rememberAccount } from '@/services/accountWatch'
import { onAccountChange } from '@/services/accountState'
import { claimDraftFor, markDraftOwner } from '@/services/draftOwner'
import { endSession } from '@/services/session'
import { onboardingStore, setEventId } from '@/store/onboarding.store'

const token = (claims) => `h.${btoa(JSON.stringify(claims))}.s`
const signIn = (sub, orgId, ...roles) => localStorage.setItem('access_token', token({ sub, orgId, realm_access: { roles } }))

/** AG-125: nothing of one account or agency is left on the next one's screen. */
describe('the account changes under an open page', () => {
  const reset = vi.fn()
  onAccountChange(reset)

  beforeEach(() => {
    localStorage.clear()
    sessionStorage.clear()
    window.history.replaceState(null, '', '/mk/agency/events')
    goTo.replace = vi.fn()
    signIn('a', 'org-1', 'AGENCY')
    rememberAccount()
    reset.mockClear()
  })

  it('leaves a refreshed token of the same person alone', () => {
    signIn('a', 'org-1', 'AGENCY')
    expect(checkAccount()).toBe(false)
    expect(reset).not.toHaveBeenCalled()
  })

  it('starts over when another person signed in from another tab', () => {
    sessionStorage.setItem('typed', 'x')
    signIn('b', 'org-1', 'AGENCY')
    expect(checkAccount()).toBe(true)
    expect(reset).toHaveBeenCalled()
    expect(sessionStorage.getItem('typed')).toBeNull()
    expect(goTo.replace).toHaveBeenCalledWith('/mk/auth/login')
  })

  it('starts over without the selected event when the agency changed or was left', () => {
    setEventId('e-1')
    signIn('a', 'org-2', 'AGENCY_MEMBER')
    expect(checkAccount()).toBe(true)
    expect(onboardingStore.eventId).toBe('')
    signIn('a', undefined, 'USER')
    expect(checkAccount()).toBe(true)
  })

  it('somebody who has just joined an agency stays where they are', () => {
    signIn('a', undefined, 'USER')
    rememberAccount()
    signIn('a', 'org-1', 'USER', 'AGENCY_MEMBER')
    expect(checkAccount()).toBe(false)
    expect(reset).toHaveBeenCalled()
  })

  it('does not take a public page away', () => {
    window.history.replaceState(null, '', '/mk/invitations')
    localStorage.removeItem('access_token')
    expect(checkAccount()).toBe(false)
    expect(goTo.replace).not.toHaveBeenCalled()
  })

  it('drops what is remembered, and an unsent agency application, on signing out', () => {
    localStorage.setItem('ivy_pending_agency_application', '{}')
    endSession({ reason: 'expired' })
    expect(reset).toHaveBeenCalled()
    expect(localStorage.getItem('ivy_pending_agency_application')).toBeNull()
  })
})

describe('the invitation kept on the device', () => {
  const draft = (updatedAt) => localStorage.setItem('invitation_draft_v1', JSON.stringify({ updatedAt }))
  const kept = () => localStorage.getItem('invitation_draft_v1') !== null
  beforeEach(() => localStorage.clear())

  it('goes when another account signs in, and stays for its own', () => {
    draft('1'); markDraftOwner('a')
    expect(claimDraftFor('a')).toBe(false)
    expect(kept()).toBe(true)
    markDraftOwner('a')
    expect(claimDraftFor('b')).toBe(true)
    expect(kept()).toBe(false)
  })

  it('made after they left belongs to whoever signs in', () => {
    draft('1'); markDraftOwner('a')
    draft('2')
    expect(claimDraftFor('b')).toBe(false)
    expect(kept()).toBe(true)
  })
})
