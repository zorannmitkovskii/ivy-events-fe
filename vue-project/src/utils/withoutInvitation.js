import { EventCategoryEnum } from '@/enums/EventCategory'
import { hasRole } from '@/services/auth.service'
import { designOfEvent } from '@/utils/invitationEditorLink'

/**
 * An agency plans this event without a digital invitation (AG-08): there is
 * nothing to edit, to share or to answer through, and one can still be added.
 *
 * <p>Said only of an event that was read. A gallery never has an invitation,
 * and a couple's own event is on its way to one.
 *
 * @param event the event as the server sent it; null while it is not known
 */
export function plannedWithoutInvitation(event) {
  if (!event || !(hasRole('AGENCY') || hasRole('AGENCY_MEMBER'))) return false
  return event.categoryType !== EventCategoryEnum.GALLERY && !designOfEvent(event)
}
