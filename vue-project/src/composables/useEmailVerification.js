import { reactive, readonly } from "vue";
import { decodeJwtPayload } from "@/services/jwt";
import { verifyEmail, resendVerificationCode, refreshAccessToken } from "@/services/auth.service";
import { ApiError } from "@/services/apiError";

/**
 * An e-mail signup is signed in before it confirms its address (zm-iam-service,
 * `unverified-login-realms`). It can use the whole app; only publishing an
 * invitation and paying wait for the code. This module is the one place that
 * knows whether the address is confirmed, and draws the code dialog
 * (`EmailVerifyDialog.vue` in App.vue) when an action needs it:
 *
 *   if (!(await ensureEmailVerified())) return;   // cancelled
 *
 * The answer comes from the access token's `email_verified` claim. After a
 * correct code the token is refreshed, so the server sees the new claim too.
 */
const state = reactive({
  /** The code dialog is on screen. */
  open: false,
  /** Bumped when the token changes here, so computed reads of the claim follow. */
  version: 0,
});
let answer = null;

function claims() {
  void state.version;
  return decodeJwtPayload(localStorage.getItem("access_token"));
}

/** The signed-in account's address. */
export function accountEmail() {
  return claims()?.email || "";
}

/**
 * True only when the token says so explicitly. Google sign-ins and accounts
 * that entered the code carry `true`; no token at all is not "unverified".
 */
export function isEmailUnverified() {
  const c = claims();
  return !!c && (c.email_verified === false || c.email_verified === "false");
}

/** Opens the code dialog; resolves true after a correct code, false when closed. */
export function requestEmailVerification() {
  // A second request replaces the first, which counts as cancelled.
  answer?.(false);
  state.open = true;
  return new Promise((resolve) => {
    answer = resolve;
  });
}

/** Resolves true at once when the address is confirmed, otherwise asks for the code. */
export async function ensureEmailVerified() {
  if (!isEmailUnverified()) return true;
  return requestEmailVerification();
}

/**
 * Checks the code, then refreshes the token so it carries email_verified=true.
 * Throws what the server answered for a wrong or expired code.
 */
export async function confirmEmailCode(code) {
  await verifyEmail(String(code).trim(), accountEmail());
  try {
    await refreshAccessToken();
  } catch (e) {
    // The address is confirmed either way; the next scheduled refresh brings the claim.
    console.warn("[email-verify] token refresh after the code failed:", e?.message);
  }
  state.version++;
  settleEmailVerification(true);
}

/** "Send again": a fresh code to the signed-in address. */
export function resendEmailCode() {
  return resendVerificationCode(accountEmail());
}

export function settleEmailVerification(verified) {
  state.open = false;
  answer?.(verified);
  answer = null;
}

/** The server refused because the address is not confirmed (403 EMAIL_NOT_VERIFIED). */
export function isEmailNotVerifiedError(error) {
  const code = error?.errorCode ?? error?.response?.data?.data?.errorCode ?? error?.response?.data?.errorCode;
  return code === "EMAIL_NOT_VERIFIED";
}

/**
 * Runs `action` (a request that needs a confirmed address). Asks for the code
 * first when the token says it is needed, and once more if the server refuses
 * with EMAIL_NOT_VERIFIED anyway (a token issued before the claim changed);
 * after a correct code the same action is sent again. Cancelling throws an
 * error whose errorCode is EMAIL_NOT_VERIFIED, so callers show their usual
 * message.
 */
export async function withVerifiedEmail(action) {
  if (!(await ensureEmailVerified())) throw cancelled();
  try {
    return await action();
  } catch (e) {
    if (!isEmailNotVerifiedError(e)) throw e;
    if (!(await requestEmailVerification())) throw cancelled();
    return action();
  }
}

/** Shaped like the server's refusal, so getErrorMessage() names the reason in every language. */
function cancelled() {
  const err = new ApiError({ status: 403, errorCode: "EMAIL_NOT_VERIFIED", message: "EMAIL_NOT_VERIFIED" });
  err.cancelled = true;
  return err;
}

export const emailVerificationState = readonly(state);
