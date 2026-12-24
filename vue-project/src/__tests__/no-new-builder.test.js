import { beforeEach, describe, expect, it } from 'vitest'
import { startsNewBuilder } from '@/router/knownDesigns'
import { onboardingStore } from '@/store/onboarding.store'
import { clearDraft, setDraftFullPayload, setDraftTheme } from '@/store/invitationDraft.store'

// TD-07 §5: "Build your own" is not offered for new invitations; the ones that
// exist, and drafts begun with it, keep working.
const to = (query = {}, design = 'my-wedding') => ({ params: { lang: 'mk', design }, query })

describe('startsNewBuilder', () => {
  beforeEach(() => {
    localStorage.clear()
    clearDraft()
    onboardingStore.eventId = ''
    onboardingStore.invitationPath = ''
  })

  it('a new one is turned away, also with another event in this browser', () => {
    expect(startsNewBuilder(to({ edit: 'true' }))).toBe(true)
    onboardingStore.eventId = 'e1'
    expect(startsNewBuilder(to({ edit: 'true', new: '1' }))).toBe(true)
  })

  it('an existing event opens, by its address or as the event in this browser', () => {
    expect(startsNewBuilder(to({ edit: 'true', eventId: 'e1' }))).toBe(false)
    onboardingStore.eventId = 'e1'
    expect(startsNewBuilder(to({ edit: 'true' }))).toBe(false)
  })

  it('a draft begun with it opens', () => {
    onboardingStore.invitationPath = 'invitations/my-wedding'
    expect(startsNewBuilder(to({ edit: 'true', new: '1' }))).toBe(false)
    onboardingStore.invitationPath = ''
    setDraftTheme({ design: 'my-wedding' })
    expect(startsNewBuilder(to({ edit: 'true', new: '1' }))).toBe(false)
  })

  it('a draft waiting to be saved: its own design decides, an unreadable one is let through', () => {
    setDraftFullPayload({ invitationName: 'invitations/my-wedding' })
    expect(startsNewBuilder(to({ edit: 'true' }))).toBe(false)
    setDraftFullPayload({ invitationName: '../evil' })
    expect(startsNewBuilder(to({ edit: 'true' }))).toBe(false)
    setDraftFullPayload({ invitationName: 'invitations/persian-wedding' })
    expect(startsNewBuilder(to({ edit: 'true' }))).toBe(true)
  })

  it('guests and the other designs are never affected', () => {
    expect(startsNewBuilder(to({}))).toBe(false)
    expect(startsNewBuilder(to({ g: 'code' }))).toBe(false)
    expect(startsNewBuilder(to({ edit: 'true', new: '1' }, 'ohrid'))).toBe(false)
  })
})
