import { decodeJwtPayload } from "@/services/jwt";
import { refreshAccessToken } from "@/services/auth.service";
import { vendorApplicationService } from "@/services/vendorDirectory.service";
import { useVendorProfile } from "@/composables/useVendorProfile";
import { usePrivileges } from "@/composables/usePrivileges";

/**
 * Signing up as a vendor (FD-05).
 *
 * <p>The account is an ordinary one. What the person typed about their
 * business waits here until they are signed in, because only then can the
 * server open the draft for them — the owner comes from the token, never from
 * the request. It survives a reload, a failed call and the trip to Google.
 */

const DRAFT_KEY = "ivy_vendor_signup";

/** The four things a vendor profile starts with. */
export const VENDOR_BASICS = ["name", "type", "city", "phone"];
const PHONE = /^\+?\d{6,15}$/;

export function emptyVendorBasics() {
  return { name: "", type: "", city: "", phone: "" };
}

/** The same number however it was typed; no country code is made up (VD-04). */
export function cleanPhone(typed) {
  const bare = String(typed ?? "").replace(/[\s()./\-–]/g, "");
  return bare.startsWith("00") ? `+${bare.slice(2)}` : bare;
}

export const isPhone = (typed) => PHONE.test(cleanPhone(typed));

/** What is still missing or wrong, by field: the key of the text to say under it. */
export function vendorBasicsProblems(basics) {
  const problems = {};
  for (const key of VENDOR_BASICS) {
    if (!String(basics?.[key] ?? "").trim()) problems[key] = key === "type" ? "auth.signup.chooseType" : "auth.signup.required";
  }
  if (!problems.phone && !isPhone(basics.phone)) problems.phone = "vendorJoin.badPhone";
  return problems;
}

export const vendorBasicsComplete = (basics) => !Object.keys(vendorBasicsProblems(basics)).length;

/** @param email null while it is not known: the person is on their way to Google */
export function stashVendorDraft(basics, email, lang) {
  const draft = { email: email ? email.trim().toLowerCase() : null, lang };
  VENDOR_BASICS.forEach((key) => { draft[key] = String(basics[key] ?? "").trim(); });
  try {
    localStorage.setItem(DRAFT_KEY, JSON.stringify(draft));
  } catch {
    /* storage full or blocked: "Become a vendor" asks for the same again */
  }
}

export function clearVendorDraft() {
  try {
    localStorage.removeItem(DRAFT_KEY);
  } catch {
    /* nothing stored, then */
  }
}

/**
 * What the signed-in person left behind at signup, or null. Somebody else's
 * draft on a shared computer is not theirs: the address must match, and one
 * without an address counts only straight after coming back from Google.
 */
export function pendingVendorDraft({ fromGoogle = false } = {}) {
  try {
    const draft = JSON.parse(localStorage.getItem(DRAFT_KEY) || "null");
    if (!draft) return null;
    if (!draft.email) return fromGoogle ? draft : null;
    return draft.email === signedInEmail() ? draft : null;
  } catch {
    return null;
  }
}

function signedInEmail() {
  const email = decodeJwtPayload(localStorage.getItem("access_token"))?.email;
  return email ? String(email).toLowerCase() : null;
}

/** Opens the draft on the server and brings the role it gives into the token. */
export async function startVendor(basics, lang) {
  const request = { lang };
  VENDOR_BASICS.forEach((key) => { request[key] = String(basics[key] ?? "").trim(); });
  await vendorApplicationService.start(request);
  clearVendorDraft();
  await refreshAccessToken();
  // Both were read, if at all, for the account as it was before.
  useVendorProfile().reset();
  await usePrivileges().load({ force: true });
}

/**
 * Finishes a vendor signup after signing in.
 *
 * @returns where to go, or null when there is nothing to finish. A start that
 *   fails goes to the short form with what was typed, never to a dead end.
 */
export async function resumeVendorSignup(lang, options) {
  const draft = pendingVendorDraft(options);
  if (!draft) return null;

  // From here the draft is this person's, also when the start below fails.
  if (!draft.email) stashVendorDraft(draft, signedInEmail(), draft.lang);
  if (!vendorBasicsComplete(draft)) return `/${lang}/become-vendor`;
  try {
    await startVendor(draft, draft.lang || lang);
    return `/${lang}/vendor/home`;
  } catch {
    return `/${lang}/become-vendor?retry=1`;
  }
}
