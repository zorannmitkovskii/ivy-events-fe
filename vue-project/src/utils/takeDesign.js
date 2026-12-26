import { DESIGN_PRESETS } from "@/config/designPresets/index.js";
import { isAdultBirthday } from "@/animated/presets.js";
import { getRoles, isAuthenticated } from "@/services/auth.service";
import { draftStore } from "@/store/invitationDraft.store";
import {
  onboardingStore, setInvitationName, setInvitationPath, setSelectedCategory, setSelectedTypeCode,
} from "@/store/onboarding.store";
import { findResumableDraft, startNewEvent } from "@/utils/creationDraft";

/**
 * From a design straight to one's own invitation with it: the editor, then the
 * account when it is saved, then the package. No home page, no earlier steps.
 */

/** Everybody but the accounts that make no invitations: a vendor's and an admin's. */
export function mayTakeDesign() {
  if (!isAuthenticated()) return true;
  return !getRoles().some((role) => ["ADMIN", "VENDOR", "VENDOR_MEMBER"].includes(role));
}

/** The editor with this design as a new invitation. */
export function takeDesignRoute(design, lang) {
  return { name: "weddingInvitation", params: { lang: lang || "mk", design }, query: { edit: "true", new: "1" } };
}

/**
 * What the new invitation is for, from its design. An invitation being made on
 * this device keeps its content; without one the store holds the last saved
 * event, whose names must not open the new one.
 */
export function takeDesign(design) {
  if (!findResumableDraft(onboardingStore, draftStore)) startNewEvent();
  const category = DESIGN_PRESETS[design]?.category || "WEDDING";
  // A design chosen earlier is not the one taken now.
  setInvitationName("");
  setInvitationPath("");
  setSelectedCategory(category);
  setSelectedTypeCode(category === "BIRTHDAY" ? (isAdultBirthday(design) ? "BIRTHDAY_ADULT" : "BIRTHDAY_CHILD") : "");
}
