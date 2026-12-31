import { clearDraft } from '@/store/invitationDraft.store'

/**
 * Whose invitation the device holds (AG-125).
 *
 * <p>A draft made before signing in belongs to whoever signs in next, that is
 * what it is for. One that was there while somebody was signed in is theirs,
 * and must not become an event of the next account on the same browser. It is
 * marked when they leave, with the draft's own time: a draft made or changed
 * after that is again nobody's.
 */
const DRAFT_KEY = 'invitation_draft_v1'
const OWNER_KEY = 'invitation_draft_owner_v1'

function draftTime() {
  const draft = JSON.parse(localStorage.getItem(DRAFT_KEY) || 'null')
  return draft ? draft.updatedAt || 'undated' : null
}

export function markDraftOwner(owner) {
  try {
    const updatedAt = draftTime()
    const already = JSON.parse(localStorage.getItem(OWNER_KEY) || 'null')
    if (!owner || !updatedAt || already?.updatedAt === updatedAt) return
    localStorage.setItem(OWNER_KEY, JSON.stringify({ owner, updatedAt }))
  } catch { /* unreadable or no storage: as before */ }
}

/** @returns true when somebody else's draft was dropped */
export function claimDraftFor(userId) {
  try {
    const kept = JSON.parse(localStorage.getItem(OWNER_KEY) || 'null')
    localStorage.removeItem(OWNER_KEY)
    if (!kept || !userId || kept.owner === userId || kept.updatedAt !== draftTime()) return false
    clearDraft()
    return true
  } catch {
    return false
  }
}
