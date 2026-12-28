import { DESIGN_PRESETS } from "@/config/designPresets/index.js";
import { isAdultBirthday } from "@/animated/presets.js";
import { getRoles, isAuthenticated } from "@/services/auth.service";
import { draftStore } from "@/store/invitationDraft.store";
import {
  onboardingStore, setInvitationName, setInvitationPath, setSelectedCategory, setSelectedTypeCode,
} from "@/store/onboarding.store";
import { basicsTyped, findResumableDraft, startNewEvent } from "@/utils/creationDraft";

/**
 * From a design straight to one's own invitation with it: the editor, then the
 * account when it is saved, then the package. No home page, no earlier steps.
 */

/** Everybody but the accounts that make no invitations: a vendor's and an admin's. */
export function mayTakeDesign() {
  if (!isAuthenticated()) return true;
  return !getRoles().some((role) => ["ADMIN", "VENDOR", "VENDOR_MEMBER"].includes(role));
}

/** The editor with this design as a new invitation, open at the first thing to enter: the names. */
export function takeDesignRoute(design, lang) {
  return { name: "weddingInvitation", params: { lang: lang || "mk", design }, query: { edit: "true", new: "1", fix: "brideName" } };
}

const categoryOf = (design) => DESIGN_PRESETS[design]?.category || "WEDDING";

/** Something of the person's own is in it, not only a design's examples. */
function holdsOwnContent(draft) {
  return !!(draft.name || draft.date || draft.time || draft.hasSettings || draftStore.fullPayload)
    || Object.values(draft.counts).some(Boolean)
    || (!onboardingStore.eventId && basicsTyped(onboardingStore.eventDetails));
}

/**
 * The invitation begun on this device that taking `design` would change, or
 * null: none, this very design, or one still without a design for the same kind
 * of event (choosing it is the next step there).
 *
 * @returns {null | { draft: object, sameEvent: boolean }} sameEvent: the
 *   content stays and only the design changes; else it is replaced
 */
export function draftInTheWay(design) {
  const draft = findResumableDraft(onboardingStore, draftStore);
  if (!draft || !holdsOwnContent(draft)) return null;
  const sameEvent = !draft.category || draft.category === categoryOf(design);
  if (sameEvent && (!draft.design || draft.design === design)) return null;
  return { draft, sameEvent };
}

/** Where that invitation goes on: its design in the editor, or the basics. */
export function resumeDraftRoute(draft, lang) {
  if (draft.design) {
    return { name: "weddingInvitation", params: { lang: lang || "mk", design: draft.design }, query: { edit: "true", new: "1" } };
  }
  return { name: draft.category ? "EventBasicsPage" : "EventCategoryPage", params: { lang: lang || "mk" } };
}

/**
 * What the new invitation is for, from its design. An invitation being made on
 * this device keeps its content; without one the store holds the last saved
 * event, whose names must not open the new one. `replace`: the person agreed to
 * start over (draftInTheWay said the draft is for another kind of event).
 */
export function takeDesign(design, { replace = false } = {}) {
  const draft = replace ? null : findResumableDraft(onboardingStore, draftStore);
  if (!draft || !holdsOwnContent(draft)) startNewEvent({ keepPlan: true });
  const category = categoryOf(design);
  // A design chosen earlier is not the one taken now.
  setInvitationName("");
  setInvitationPath("");
  setSelectedCategory(category);
  setSelectedTypeCode(category === "BIRTHDAY" ? (isAdultBirthday(design) ? "BIRTHDAY_ADULT" : "BIRTHDAY_CHILD") : "");
}
