import { DESIGN_PRESETS } from "@/config/designPresets/index.js";
import { BUILDER_DESIGN_ID } from "@/utils/designSwitch";
import { designSlug } from "@/utils/creationDraft";
import { onboardingStore } from "@/store/onboarding.store";
import { getDraftFullPayload, getDraftTheme } from "@/store/invitationDraft.store";

/**
 * Whether an invitation address names a design the app can render: one of the
 * presets, or the free-form builder.
 */
export function isKnownDesign(design) {
  if (typeof design !== "string" || design === "") return false;
  return design === BUILDER_DESIGN_ID || Object.hasOwn(DESIGN_PRESETS, design);
}

/** The invitation being made on this device already is a "build your own" one. */
function draftIsBuilder() {
  if (designSlug(onboardingStore.invitationPath) === BUILDER_DESIGN_ID) return true;
  if (getDraftTheme()?.design === BUILDER_DESIGN_ID) return true;
  // A draft waiting to be saved whose design cannot be read reopens in the
  // builder (pendingDraftDesign): never turn it away.
  const waiting = getDraftFullPayload();
  if (!waiting) return false;
  const design = designSlug(waiting.invitationName);
  return !design || design === BUILDER_DESIGN_ID;
}

/**
 * Whether an address would start a new "build your own" invitation, which is no
 * longer offered (TD-07 §5). An event that has one, and a draft begun with it,
 * open in the editor as before; so does the page guests see.
 */
export function startsNewBuilder({ params = {}, query = {} } = {}) {
  if (params.design !== BUILDER_DESIGN_ID || query.edit !== "true") return false;
  if (query.eventId) return false;
  if (query.new !== "1" && onboardingStore.eventId) return false;
  return !draftIsBuilder();
}
