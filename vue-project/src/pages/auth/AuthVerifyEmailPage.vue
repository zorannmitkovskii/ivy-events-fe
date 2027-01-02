<template>
  <!-- Keycloak came back with an error instead of a code: say so, never the verify form -->
  <AuthShell v-if="oauthError">
    <AuthCard>
      <AuthBrand />
      <AuthCardTitle :title="$t('auth.google.failedTitle')" :subtitle="$t('auth.google.failedText')" />
      <p class="oauth-detail" data-testid="oauth-error">{{ oauthError }}</p>
      <ButtonMain :label="$t('auth.google.back')" variant="main" class="w-100" type="button" @click="backFromFailedGoogle" />
    </AuthCard>
  </AuthShell>

  <!-- Google OAuth callback: show only a spinner, never the verify form -->
  <AuthShell v-else-if="isOAuthCallback">
    <AuthCard>
      <div class="oauth-loading">
        <div class="spinner"></div>
        <p v-if="error" class="oauth-error">{{ error }}</p>
      </div>
    </AuthCard>
  </AuthShell>

  <!-- Normal email verification flow -->
  <AuthShell v-else>
    <AuthCard>
      <AuthBrand />

      <AuthCardTitle
        :title="$t('auth.verify.title')"
        :subtitle="$t('auth.verify.subtitle', { email })"
      />
      <p v-if="nextForRole" class="next-for-role" data-testid="verify-next-role">{{ $t(nextForRole) }}</p>
      <form class="auth-form" @submit.prevent="onVerify">
        <AuthInput
          :model-value="code"
          :label="$t('auth.verify.codeLabel')"
          inputmode="numeric"
          autocomplete="one-time-code"
          @update:model-value="code = $event.replace(/\s+/g, '')"
          @complete="onVerify"
        />

        <p v-if="error" class="error">{{ error }}</p>
        <p v-if="resendInfo" class="resend-info" role="status" data-testid="verify-resend-info">{{ resendInfo }}</p>

        <ButtonMain
          :label="$t('auth.verify.cta')"
          variant="main"
          class="w-100"
          :disabled="!code || loading"
          :loading="loading"
          type="submit"
        />
      </form>

      <div class="auth-links">
        <button
          class="link"
          type="button"
          data-testid="verify-resend"
          :disabled="resending || resendCooldown > 0 || !email"
          @click="onResend"
        >
          {{ resendCooldown > 0 ? $t('auth.verify.resendIn', { s: resendCooldown }) : $t('auth.verify.resend') }}
        </button>

        <button class="link" type="button" @click="onChangeEmail">
          {{ $t('auth.verify.changeEmail') }}
        </button>

        <!-- The sign-up answer does not say whether the address had an account (IVA-3.4). -->
        <p v-if="!signedIn" class="have-account" data-testid="verify-have-account">
          {{ $t('auth.verify.haveAccount') }}
          <button class="link" type="button" data-testid="verify-sign-in" @click="onSignIn">
            {{ $t('auth.verify.signIn') }}
          </button>
        </p>
      </div>
    </AuthCard>
  </AuthShell>
</template>

<script setup>
import { getErrorMessage } from "@/services/apiError";
import { ref, computed, onMounted, onUnmounted } from "vue";
import { decodeJwtPayload } from "@/services/jwt";
import { useRouter, useRoute } from "vue-router";
import ButtonMain from "@/components/generic/ButtonMain.vue";
import AuthShell from "@/components/auth/AuthShell.vue";
import AuthCardTitle from "@/components/auth/AuthCardTitle.vue";
import AuthCard from "@/components/auth/AuthCard.vue";
import AuthBrand from "@/components/auth/AuthBrand.vue";
import AuthInput from "@/components/auth/AuthInput.vue";
import { onboardingStore, setEmailVerified, getTempPassword, clearTempCredentials } from "@/store/onboarding.store";
import { useI18n } from "vue-i18n";
import { resendVerificationCode, verifyEmail, exchangeOAuthCode, assignRole, refreshAccessToken, loginWithCredentials, isAuthenticated } from "@/services/auth.service";
import { landingAfterAuth } from "@/router/landing";
import { pendingInvitePath } from "@/services/agencyInvite.service";
import { takeGoogleIntent, takeGoogleRedirect } from "@/services/googleOAuth";
import { trackStep } from "@/composables/useSiteAnalytics";
import { resumePersonalDraft } from "@/composables/usePersonalDraft";
import { agencyDestination, vendorDestination } from "@/utils/agencyDestination";
import { internalRedirect } from "@/utils/internalRedirect";
import { resumeVendorSignup } from "@/services/vendorOnboarding.service";
import { forgetSignupForm, rememberedSignupForm } from "@/store/signupForm.store";

const router = useRouter();
const route = useRoute();
const lang = computed(() => route.params.lang || "mk");

const email = computed(() => onboardingStore.email || "");
const code = ref("");
/** Signed-in accounts come here for the code only; they know they have one. */
const signedIn = isAuthenticated();
/** A business hears what happens after the code; the two are reviewed differently. */
const NEXT_FOR_ROLE = { VENDOR: "auth.verify.nextVendor", ORGANIZER: "auth.verify.nextAgency" };
const nextForRole = NEXT_FOR_ROLE[rememberedSignupForm().accountType];
const loading = ref(false);
const error = ref("");

// Detect OAuth callback synchronously so template never shows the verify form.
// By the code alone: Keycloak does not always send session_state, and a
// callback taken for a signup left the user on an empty code form.
const isOAuthCallback = computed(() => !!route.query.code);

/** Keycloak refused the sign-in (e.g. a misconfigured client) and says why. */
const oauthError = computed(() => (route.query.error ? String(route.query.error_description || route.query.error) : ""));

function backFromFailedGoogle() {
  const intent = takeGoogleIntent();
  const query = internalRedirect({ redirect: takeGoogleRedirect() });
  router.replace({ name: intent === "signup" ? "signup" : "login", params: { lang: lang.value }, query });
}

// Handle Google OAuth callback — exchange code and redirect to category page
onMounted(async () => {
  if (!isOAuthCallback.value) return;

  loading.value = true;
  try {
    const redirectUri = `${window.location.origin}/${lang.value}/auth/verify-email`;
    await exchangeOAuthCode(route.query.code, redirectUri);

    // Assign USER role only if user has no meaningful role yet
    let newAccount = false;
    try {
      const claims = decodeJwtPayload(localStorage.getItem("access_token"));
      const existingRoles = claims?.realm_access?.roles || [];
      const hasExistingRole = ["ADMIN", "VENDOR", "VENDOR_MEMBER", "AGENCY", "AGENCY_MEMBER"].some(r => existingRoles.includes(r));

      newAccount = !hasExistingRole && !existingRoles.includes("USER");
      if (!hasExistingRole) {
        await assignRole(claims.email, "USER");
      }
      await refreshAccessToken();
    } catch (e) {
      console.warn("[google-assign-role]", e?.message);
    }

    setEmailVerified(true);
    forgetSignupForm();

    // Signed up as a vendor: the profile first, whatever else is waiting.
    // Only on the way back from "sign up": a draft with no address left by
    // somebody else must not turn a plain sign-in into a vendor.
    const intent = takeGoogleIntent();
    const redirect = takeGoogleRedirect();
    const vendorPath = await resumeVendorSignup(lang.value, { fromGoogle: intent === "signup" });
    if (vendorPath) {
      await router.replace(vendorPath);
      return;
    }
    if (newAccount) trackStep("signed_up");

    // A guest's invitation draft (INV-104) goes back to its editor: created
    // as the account's event, or with the choice when the account has one.
    const resume = await resumePersonalDraft(lang.value, redirect);

    // Login → dashboard, Signup → event creation flow
    if (resume) {
      // Back to the invitation built before signing in
      await router.replace(resume);
    } else if (intent === "login" || agencyDestination(redirect) || vendorDestination(redirect)) {
      await router.replace(await landingAfterAuth(lang.value, redirect));
    } else {
      await router.replace(pendingInvitePath(lang.value)
        ?? { name: "EventCategoryPage", params: { lang: lang.value } });
    }
  } catch (e) {
    error.value = getErrorMessage(e);
    loading.value = false;
  }
});

async function onVerify() {
  error.value = "";
  if (!code.value || !email.value) return;
  loading.value = true;
  try {
    await verifyEmail(code.value.trim(), email.value.trim());
    setEmailVerified(true);
    forgetSignupForm();

    // Auto-login with credentials stored during registration
    let resume = null;
    const tempPw = getTempPassword();
    if (tempPw && email.value) {
      try {
        await loginWithCredentials(email.value.trim(), tempPw);

        // Assign USER role (same as OAuth path) so BE endpoints work
        try {
          await assignRole(email.value.trim(), "USER");
        } catch (roleErr) {
          console.warn("[verify] assignRole skipped:", roleErr?.message);
        }

        try {
          await refreshAccessToken();
        } catch (refreshErr) {
          console.warn("[verify] refreshToken failed:", refreshErr?.message);
        }

        // The invitation built before signing up (INV-104), if any.
        resume = await resumePersonalDraft(lang.value, route.query.redirect);
      } catch (loginErr) {
        console.warn("[auto-login] failed after verify:", loginErr?.message);
      } finally {
        clearTempCredentials();
      }
    } else if (isAuthenticated()) {
      // Already signed in (signups are let in before the code): a fresh token
      // so it carries email_verified=true for publishing and paying.
      try {
        await refreshAccessToken();
      } catch (refreshErr) {
        console.warn("[verify] refreshToken failed:", refreshErr?.message);
      }
    }

    // If we have no token (auto-login failed or credentials were lost),
    // send user to login page so they can authenticate before onboarding
    if (!isAuthenticated()) {
      await router.push({ name: "login", params: { lang: lang.value }, query: internalRedirect(route.query), state: { email: email.value } });
      return;
    }

    // Signed up as a vendor: open the profile and go to the portal.
    const vendorPath = await resumeVendorSignup(lang.value);
    if (vendorPath) {
      await router.push(vendorPath);
      return;
    }

    // Back to the invitation: on the event just created from the draft, or
    // with a clear note when that did not work (the draft is kept).
    if (resume) {
      await router.push(resume);
      return;
    }

    // By role, the same as after a login: a new agency belongs on its own
    // workspace, and a new couple with no event yet still lands on the first
    // onboarding step. Sending everybody to the category page put agencies in
    // the couple's flow on the first screen they ever saw.
    await router.push(await landingAfterAuth(lang.value, route.query.redirect));
  } catch (e) {
    error.value = getErrorMessage(e, {
      400: t("auth.verify.badCode"),
      401: t("auth.verify.badCode"),
      422: t("auth.verify.badCode"),
      429: t("auth.tooManyAttempts"),
    });
  } finally {
    loading.value = false;
  }
}

/*
 * "Send the code again". It used to be an empty function: a signup whose code
 * had expired (10 minutes) had no way to get another. The server answers the
 * same whether or not the address has an account; a short wait between sends
 * keeps the button from flooding the inbox.
 */
const { t } = useI18n();
const resending = ref(false);
const resendInfo = ref("");
const resendCooldown = ref(0);
const RESEND_WAIT_S = 30;
let cooldownTimer = null;

function startCooldown() {
  resendCooldown.value = RESEND_WAIT_S;
  clearInterval(cooldownTimer);
  cooldownTimer = setInterval(() => {
    resendCooldown.value -= 1;
    if (resendCooldown.value <= 0) clearInterval(cooldownTimer);
  }, 1000);
}

onUnmounted(() => clearInterval(cooldownTimer));

async function onResend() {
  if (!email.value || resending.value || resendCooldown.value > 0) return;
  error.value = "";
  resendInfo.value = "";
  resending.value = true;
  try {
    await resendVerificationCode(email.value.trim());
    resendInfo.value = t("auth.verify.resent", { email: email.value });
    code.value = "";
    startCooldown();
  } catch (e) {
    error.value = e?.response?.status === 429 ? t("auth.verify.resendTooMany") : t("auth.verify.resendFailed");
  } finally {
    resending.value = false;
  }
}

function onSignIn() {
  clearTempCredentials();
  router.push({ name: "login", params: { lang: lang.value } });
}

function onChangeEmail() {
  router.push({ name: "signup", params: { lang: lang.value } });
}
</script>

<style scoped>
.auth-links {
  display: grid;
  gap: 10px;
  margin-top: 12px;
  justify-items: center;
}

.link {
  background: transparent;
  border: 0;
  color: var(--brand-main);
  font-weight: 600;
  cursor: pointer;
  text-decoration: underline;
  text-underline-offset: 4px;
}

.next-for-role {
  margin: 0 0 16px;
  padding: 12px 14px;
  border-radius: 12px;
  background: var(--mist);
  color: var(--ink);
}

.have-account {
  margin: 0;
  text-align: center;
  font-size: 14px;
}

.oauth-loading {
  display: grid;
  place-items: center;
  padding: 48px 24px;
  gap: 16px;
}

.spinner {
  width: 36px;
  height: 36px;
  border: 3px solid var(--neutral-200);
  border-top-color: var(--brand-gold);
  border-radius: 50%;
  animation: spin 0.8s linear infinite;
}

@keyframes spin {
  to { transform: rotate(360deg); }
}

.resend-info {
  color: var(--ink-2, #4a4a4a);
  font-size: 14px;
  margin: 0;
}

.oauth-error {
  color: var(--error);
  font-size: 14px;
  font-weight: 600;
  text-align: center;
}

/* Keycloak's own words, for whoever has to fix it — small, but not hidden. */
.oauth-detail {
  margin: 0 0 16px;
  color: var(--ink-3, #6b665e);
  font-size: 12.5px;
  text-align: center;
  word-break: break-word;
}
</style>
