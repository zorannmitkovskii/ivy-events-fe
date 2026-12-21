import { hasRole } from "@/services/auth.service";
import { EventCategoryEnum } from "@/enums/EventCategory";

/**
 * Whether to offer "Publish" for an event: a saved invitation that is still a
 * draft. Not for a gallery (it has no invitation), and not for agency staff —
 * the package is not theirs to buy (the same rule as the sidebar's offer).
 */
export function canOfferPublish({ status, category, hasInvitation = true } = {}) {
  if (String(status || "").toUpperCase() !== "DRAFT") return false;
  if (!hasInvitation || category === EventCategoryEnum.GALLERY) return false;
  return !hasRole("AGENCY") && !hasRole("AGENCY_MEMBER");
}
