import { hasPendingDraft, resumeDraftAfterAuth } from '@/composables/useDraftSync'
import { worksInAnAgency } from '@/router/landing'
import { agencyDestination, vendorDestination } from '@/utils/agencyDestination'

/**
 * {@link resumeDraftAfterAuth}, for the people it is meant for: somebody who
 * made an invitation and signed in to keep it.
 *
 * <p>Not on the way to the agency workspace or the vendor panel, and not for anybody who works in
 * an agency (AG-38): the draft would become the agency's event without a
 * question. It stays on the device, and the agency home offers to import it.
 */
export async function resumePersonalDraft(lang, redirect) {
  if (agencyDestination(redirect) || vendorDestination(redirect)) return null
  if (hasPendingDraft() && worksInAnAgency()) return null
  return resumeDraftAfterAuth(lang)
}
