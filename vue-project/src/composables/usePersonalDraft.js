import { hasPendingDraft, resumeDraftAfterAuth } from '@/composables/useDraftSync'
import { worksInAnAgency } from '@/router/landing'
import { hasRole } from '@/services/auth.service'
import { agencyDestination, vendorDestination } from '@/utils/agencyDestination'

/**
 * {@link resumeDraftAfterAuth}, for the people it is meant for: somebody who
 * made an invitation and signed in to keep it.
 *
 * <p>Not on the way to the agency workspace or the vendor panel, and not for anybody who works in
 * an agency (AG-38): the draft would become the agency's event without a
 * question. It stays on the device, and the agency home offers to import it.
 *
 * <p>A vendor's account opens the vendor panel (VD-03). Only on the way back to
 * their own invitation is the draft what they came for.
 */
export async function resumePersonalDraft(lang, redirect) {
  if (agencyDestination(redirect) || vendorDestination(redirect)) return null
  if (hasPendingDraft() && worksInAnAgency()) return null
  if (!redirect && (hasRole('VENDOR') || hasRole('VENDOR_MEMBER'))) return null
  return resumeDraftAfterAuth(lang)
}
