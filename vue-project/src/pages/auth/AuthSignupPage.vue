<template>
  <AuthShell :business="business">
    <p class="tag">{{ business ? typeLabel(accountType) : designLine || $t('auth.register.eyebrow') }}</p>
    <h1 class="title">{{ heading.title }}</h1>
    <p v-if="heading.subtitle" class="subtitle">{{ heading.subtitle }}</p>

    <!-- A business account is not where a private invitation is saved. -->
    <template v-if="!business && !forAgency">
      <ChosenPlan v-if="!draftFirst" />
      <DraftAuthNotice new-account />
      <ChosenPlan v-if="draftFirst" />
    </template>

    <!--
      Asked before Google and before the form, because it changes what both of
      them mean and what the account can do afterwards. Left to be inferred,
      everyone became personal and an agency met a wall of refusals with
      nothing on screen saying an account type had been chosen for them.

      Somebody here to save an invitation needs a personal account, so for them
      it waits behind one line instead of standing in the way.
    -->
    <button
      v-if="draftFirst && !rolesShown"
      type="button"
      class="business-toggle"
      data-testid="signup-business-toggle"
      aria-expanded="false"
      @click="rolesShown = true"
    >{{ $t('auth.signup.businessToggle') }}</button>

    <fieldset v-else class="account-type">
      <legend>{{ t('register.accountType') }}</legend>

      <!--
        A segmented switch rather than stacked cards: there are three
        mutually exclusive options, and side by side they can be compared
        in one glance instead of read in sequence.

        Still radios underneath. A row of styled buttons would look the
        same and lose keyboard arrow-key selection, the focus ring and
        what a screen reader announces.
      -->
      <div class="segmented">
        <label
          v-for="option in accountTypes"
          :key="option"
          class="segment"
          :class="{ picked: accountType === option }"
        >
          <input v-model="accountType" type="radio" name="account-type" :value="option" />
          <span class="segment-title">{{ typeLabel(option) }}</span>
        </label>
      </div>

      <!-- One hint, for whichever is selected. Two hints side by side
           is twice the text to compare and half the room to say it in. -->
      <p class="segment-hint">{{ typeHint(accountType) }}</p>
    </fieldset>

    <BusinessIntro v-if="business" :role="business" />

    <!-- Google opens an ordinary account and carries nothing else back, so an
         agency's request can only be sent from the form. Said here, before
         the click, instead of after it. -->
    <p v-if="accountType === AGENCY" class="google-note" data-testid="google-not-for-agency">{{ $t('auth.signup.googleAgency') }}</p>
    <template v-else>
      <GoogleButton :label="t('register.googleButton')" @click="onGoogle" />
      <p v-if="accountType === VENDOR" class="google-note" data-testid="google-for-vendor">{{ $t('auth.signup.googleVendor') }}</p>
      <AuthDivider :label="t('register.divider')" />
    </template>

    <form ref="form" class="signup-form" novalidate @submit.prevent="onRegister">
      <!-- A business is asked for two things. On a wide screen both are there;
           on a phone they are two short parts, one after the other. -->
      <section v-if="business" class="part" :class="{ waiting: part !== 1 }" data-testid="signup-part-business">
        <p class="part-of">{{ $t('auth.signup.partOf', { n: 1 }) }}</p>
        <h2>{{ $t('auth.signup.partBusiness') }}</h2>

      <!--
        An agency's business details. The account itself is an ordinary one;
        these go to the Ivy team as an application, and their approval is what
        opens the agency workspace. Asked here, once, rather than after
        verification, so nobody has to come back to finish.
      -->
      <template v-if="accountType === AGENCY">
        <AuthInput
          v-model="organizationName"
          :label="t('register.organizationName')"
          autocomplete="organization"
          required
          v-bind="wrong('organizationName')"
        >
          <template #icon>
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor"
                 stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
              <path d="M3 21h18" /><path d="M5 21V5a2 2 0 0 1 2-2h6a2 2 0 0 1 2 2v16" /><path d="M15 9h2a2 2 0 0 1 2 2v10" /><path d="M9 7h2M9 11h2M9 15h2" />
            </svg>
          </template>
        </AuthInput>

        <FieldError id="signup-organizationName-error" :text="errors.organizationName" />

        <AuthInput v-model="agencyCity" :label="t('register.agencyCity')" autocomplete="address-level2" autocapitalize="words" required v-bind="wrong('agencyCity')">
          <template #icon>
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor"
                 stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
              <path d="M20 10c0 6-8 12-8 12s-8-6-8-12a8 8 0 0 1 16 0Z" /><circle cx="12" cy="10" r="3" />
            </svg>
          </template>
        </AuthInput>

        <FieldError id="signup-agencyCity-error" :text="errors.agencyCity" />

        <label class="country-field">
          <span>{{ t('register.agencyCountry') }}</span>
          <select v-model="agencyCountry" data-testid="agency-country">
            <option v-for="code in AGENCY_COUNTRIES" :key="code" :value="code">{{ t(`register.country.${code}`) }}</option>
          </select>
        </label>

        <AuthInput v-model="agencyPhone" :label="t('register.agencyPhone')" type="tel" autocomplete="tel" required v-bind="wrong('agencyPhone')">
          <template #icon>
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor"
                 stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
              <path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.8 19.8 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6A19.8 19.8 0 0 1 2.12 4.18 2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72c.13.96.36 1.9.7 2.81a2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45c.91.34 1.85.57 2.81.7A2 2 0 0 1 22 16.92Z" />
            </svg>
          </template>
        </AuthInput>

        <FieldError id="signup-agencyPhone-error" :text="errors.agencyPhone" />

        <AuthInput v-model="agencyWebsite" :label="t('register.agencyWebsite')" inputmode="url" autocapitalize="none">
          <template #icon>
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor"
                 stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
              <circle cx="12" cy="12" r="10" /><path d="M2 12h20" /><path d="M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10Z" />
            </svg>
          </template>
        </AuthInput>

      </template>

      <!-- A vendor's business. It waits in this browser until the address is
           confirmed; then the profile is opened and the portal with it. -->
      <template v-if="accountType === VENDOR">
        <VendorBasicsFields v-model="vendorBasics" :checked="businessChecked" />
      </template>

        <ButtonMain
          :label="$t('auth.signup.next')"
          variant="main"
          class="cta part-step"
          type="button"
          data-testid="signup-next"
          @click="toContact"
        />
      </section>

      <section class="part" :class="{ waiting: business && part !== 2 }" data-testid="signup-part-contact">
      <template v-if="business">
        <p class="part-of">{{ $t('auth.signup.partOf', { n: 2 }) }}</p>
        <h2 ref="contactTitle" tabindex="-1">{{ $t('auth.signup.partContact') }}</h2>
        <button type="button" class="part-back part-step" data-testid="signup-back" @click="goToPart(1)">{{ $t('auth.signup.back') }}</button>
      </template>

      <AuthInput v-model="firstName" :label="t('register.firstName')" autocomplete="given-name" autocapitalize="words" required v-bind="wrong('firstName')">
        <template #icon>
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor"
               stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
            <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2" /><circle cx="12" cy="7" r="4" />
          </svg>
        </template>
      </AuthInput>

      <FieldError id="signup-firstName-error" :text="errors.firstName" />

      <AuthInput v-model="lastName" :label="t('register.lastName')" autocomplete="family-name" autocapitalize="words" required v-bind="wrong('lastName')">
        <template #icon>
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor"
               stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
            <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2" /><circle cx="12" cy="7" r="4" />
          </svg>
        </template>
      </AuthInput>

      <FieldError id="signup-lastName-error" :text="errors.lastName" />

      <AuthInput
        v-model="email"
        :label="t('register.email')"
        type="email"
        autocomplete="email"
        required
        v-bind="wrong('email')"
        @focusout="emailTouched = true"
      >
        <template #icon>
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor"
               stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
            <path d="m22 7-8.991 5.727a2 2 0 0 1-2.009 0L2 7" /><rect x="2" y="4" width="20" height="16" rx="2" />
          </svg>
        </template>
      </AuthInput>

      <FieldError id="signup-email-error" :text="errors.email" />

      <AuthInput
        v-model="password"
        :label="t('register.password')"
        type="password"
        autocomplete="new-password"
        required
        v-bind="wrong('password')"
        @blur="validatePassword"
      >
        <template #icon>
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor"
               stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
            <rect width="18" height="11" x="3" y="11" rx="2" ry="2" /><path d="M7 11V7a5 5 0 0 1 10 0v4" />
          </svg>
        </template>
      </AuthInput>

      <FieldError id="signup-password-error" :text="errors.password" />

      <!-- Password strength indicator -->
      <div v-if="password && passwordErrors.length > 0" class="password-hints">
        <p class="hints-title">{{ t('register.passwordRequirements') }}</p>
        <ul class="hints-list">
          <li :class="{ valid: !passwordErrors.includes('length') }">
            {{ t('register.passwordLength') }}
          </li>
          <li :class="{ valid: !passwordErrors.includes('uppercase') }">
            {{ t('register.passwordUppercase') }}
          </li>
          <li :class="{ valid: !passwordErrors.includes('lowercase') }">
            {{ t('register.passwordLowercase') }}
          </li>
          <li :class="{ valid: !passwordErrors.includes('digit') }">
            {{ t('register.passwordDigit') }}
          </li>
          <li :class="{ valid: !passwordErrors.includes('special') }">
            {{ t('register.passwordSpecial') }}
          </li>
        </ul>
      </div>

      <AuthInput
        v-model="confirmPassword"
        :label="t('register.confirmPassword')"
        type="password"
        autocomplete="new-password"
        required
        v-bind="wrong('confirmPassword')"
        @blur="checkPasswordMatch"
      >
        <template #icon>
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor"
               stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
            <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" /><path d="m9 12 2 2 4-4" />
          </svg>
        </template>
      </AuthInput>

      <FieldError id="signup-confirmPassword-error" :text="errors.confirmPassword" />

      <AuthCheckbox v-model="agree" v-bind="wrong('agree')">
        {{ t('register.agreeText') }}
        <RouterLink :to="{ name: 'terms', params: { lang } }" target="_blank">{{ t('register.terms') }}</RouterLink>
        {{ t('register.and') }}
        <RouterLink :to="{ name: 'privacy', params: { lang } }" target="_blank">{{ t('register.privacy') }}</RouterLink>
      </AuthCheckbox>

      <FieldError id="signup-agree-error" :text="errors.agree" />

      <!-- Error message -->
      <p v-if="formError" class="error" role="alert">{{ formError }}</p>

      <ButtonMain
        :label="t('register.createAccount')"
        variant="main"
        class="cta"
        type="submit"
        :loading="isLoading"
        :disabled="isLoading"
      />
      </section>

      <p class="signin">
        {{ t('register.haveAccount') }}
        <RouterLink :to="{ name: 'login', params: { lang }, query: internalRedirect(route.query) }">
          {{ t('register.signIn') }}
        </RouterLink>
      </p>

      <div class="bottom-links">
        <RouterLink :to="{ name: 'faq', params: { lang } }">{{ t('register.help') }}</RouterLink>
        <span>•</span>
        <RouterLink :to="{ name: 'contact', params: { lang } }">{{ t('register.contact') }}</RouterLink>
      </div>
    </form>
  </AuthShell>
</template>

<script setup>
import { getErrorMessage } from "@/services/apiError";
import { computed, nextTick, ref, onMounted, watch } from "vue";
import { RouterLink, useRoute, useRouter } from "vue-router";
import { register, loginWithCredentials } from "@/services/auth.service";
import { landingAfterAuth } from "@/router/landing";
import { useDraftHeading } from "@/composables/useDraftHeading";
import { resumePersonalDraft } from "@/composables/usePersonalDraft";
import { internalRedirect } from "@/utils/internalRedirect";
import { resumeVendorSignup } from "@/services/vendorOnboarding.service";
import { agencyRegistryService, stashApplication } from "@/services/agencyRegistry.service";
import { resumePendingGoogleSignIn, startGoogleSignIn } from '@/services/googleOAuth';
import { setChosenPackage, setEmail, setTempPassword, setTempUsername, clearTempCredentials } from "@/store/onboarding.store";
import { forgetSignupForm, rememberedSignupForm, rememberSignupForm } from "@/store/signupForm.store";
import { passwordProblems } from "@/utils/passwordRules";
import { trackStep } from "@/composables/useSiteAnalytics";
import { usePublicContent } from "@/composables/usePublicContent";
import { ApiError } from "@/services/apiError";
import { clearVendorDraft, emptyVendorBasics, stashVendorDraft, vendorBasicsComplete } from "@/services/vendorOnboarding.service";
import { useI18n } from "vue-i18n";

import AuthShell from "@/components/auth/AuthShell.vue";
import AuthDivider from "@/components/auth/AuthDivider.vue";
import AuthInput from "@/components/auth/AuthInput.vue";
import AuthCheckbox from "@/components/auth/AuthCheckbox.vue";
import VendorBasicsFields from "@/components/vendor/VendorBasicsFields.vue";

import ButtonMain from "@/components/generic/ButtonMain.vue";
import GoogleButton from "@/components/auth/GoogleButton.vue";
import DraftAuthNotice from "@/components/auth/DraftAuthNotice.vue";
import ChosenPlan from "@/components/landingPage/ChosenPlan.vue";
import { packageInAddress, signupQuery } from "@/utils/packageLink";
import FieldError from "@/components/auth/FieldError.vue";
import { focusFirstWrong } from "@/utils/focusFirstWrong";
import BusinessIntro from "@/components/auth/BusinessIntro.vue";

const router = useRouter();
const route = useRoute();

const lang = computed(() => route.params.lang || "mk");

// Auto-continue Google flow after Keycloak logout redirect
let resumingGoogle = false;
onMounted(() => resumePendingGoogleSignIn((kept) => {
  resumingGoogle = true;
  onGoogle(kept);
}));

// Personal by default. The safe reading of "they did not choose": an account
// that should have been an agency is a support ticket; an agency created by
// accident is a tenant in the registry nobody asked for.
// The radio's value for an agency. zm-iam-service refuses to create agencies,
// so the account is registered as PERSONAL either way; an agency's details go
// to Ivy as an application, and the administrator's approval grants AGENCY.
const AGENCY = "ORGANIZER";
const AGENCY_COUNTRIES = ["MK", "AL", "RS", "BG", "XK", "OTHER"];
// Registered as PERSONAL too: opening the vendor profile after the address is
// confirmed is what gives the account the vendor role.
const VENDOR = "VENDOR";
const ACCOUNT_TYPES = ["PERSONAL", AGENCY, VENDOR];

const { t: tApp } = useI18n();
const { has: open, loadSurfaces } = usePublicContent();
onMounted(loadSurfaces);
/** No new vendors while sign-up for them is closed (VD-31). */
const accountTypes = computed(() => ACCOUNT_TYPES.filter((type) => type !== VENDOR || open.intake));
watch(() => open.intake, (intake) => { if (!intake && accountType.value === VENDOR) accountType.value = "PERSONAL"; });
const typeLabel = (type) => (type === VENDOR ? tApp("vendorJoin.option") : t(`register.${type.toLowerCase()}`));
const typeHint = (type) => (type === VENDOR ? tApp("vendorJoin.optionHint") : t(`register.${type.toLowerCase()}Hint`));

// "Become a vendor" links here with the choice already made; otherwise what
// was chosen before in this tab (a trip to Google, "Change email").
const TYPE_FROM_LINK = { vendor: VENDOR, agency: AGENCY, personal: "PERSONAL" };
/** What the address asks for; a couple's package is a personal account's. Undefined when it says nothing. */
const typeInAddress = (query) => TYPE_FROM_LINK[query.type] ?? (packageInAddress(query) ? "PERSONAL" : undefined);
const before = rememberedSignupForm();
const accountType = ref(typeInAddress(route.query)
  ?? (ACCOUNT_TYPES.includes(before.accountType) ? before.accountType : "PERSONAL"));
/** What the business components call it; empty for a personal account. */
const business = computed(() => ({ [VENDOR]: "vendor", [AGENCY]: "agency" }[accountType.value] ?? ""));

const { draftFirst, designLine, forAgency } = useDraftHeading();
const rolesShown = ref(accountType.value !== "PERSONAL");

const heading = computed(() => {
  if (business.value) return { title: tApp(`auth.signup.${business.value}.title`), subtitle: "" };
  if (draftFirst.value) return { title: tApp("auth.signup.draftTitle"), subtitle: tApp("auth.signup.draftSubtitle") };
  return { title: t("register.title"), subtitle: t("register.subtitle") };
});

const vendorBasics = ref({ ...emptyVendorBasics(), ...before.vendorBasics });
const organizationName = ref(before.organizationName ?? "");
const agencyCity = ref(before.agencyCity ?? "");
const agencyCountry = ref(before.agencyCountry ?? "MK");
const agencyPhone = ref(before.agencyPhone ?? "");
const agencyWebsite = ref(before.agencyWebsite ?? "");
const firstName = ref(before.firstName ?? "");
const lastName = ref(before.lastName ?? "");

watch(
  [accountType, vendorBasics, organizationName, agencyCity, agencyCountry, agencyPhone, agencyWebsite, firstName, lastName],
  () => rememberSignupForm({
    accountType: accountType.value,
    vendorBasics: vendorBasics.value,
    organizationName: organizationName.value,
    agencyCity: agencyCity.value,
    agencyCountry: agencyCountry.value,
    agencyPhone: agencyPhone.value,
    agencyWebsite: agencyWebsite.value,
    firstName: firstName.value,
    lastName: lastName.value,
  }),
  { deep: true, flush: "sync" },
);

/** Which of a business's two parts a phone shows (a wide screen shows both). */
const part = ref(1);
const contactTitle = ref(null);
watch(accountType, () => { part.value = 1; });
// A business account is not buying a couple's package. The address says the same as the form, so a copied
// one opens the same form; back to a personal account the package is picked again, knowingly (NEW-01).
watch(business, (now) => {
  if (now) setChosenPackage("", "");
  if ((route.query.type ?? "") === now && !(now && packageInAddress(route.query))) return;
  router.replace({ query: signupQuery(route.query, now) });
}, { immediate: !!business.value });
// Back, Forward or a link to this page with another kind of account in it.
watch(() => [route.query.type, route.query.product, route.query.plan], () => {
  const asked = route.name === "signup" && typeInAddress(route.query);
  if (asked) accountType.value = asked;
});

async function goToPart(n) {
  part.value = n;
  await nextTick();
  if (n === 2) contactTitle.value?.focus();
}

const email = ref("");
const password = ref("");
const confirmPassword = ref("");
const agree = ref(false);
const emailTouched = ref(false);

// something@domain.tld: no spaces, no empty label (name@domain..com), and a
// top-level part of two letters or more. The server still has the last word.
const EMAIL_PATTERN = /^[^\s@]+@(?!.*\.\.)[^\s@.]+(\.[^\s@.]+)*\.[^\s@.]{2,}$/;
const isEmailValid = computed(() => EMAIL_PATTERN.test(email.value.trim()));

const isLoading = ref(false);
const formError = ref("");
const passwordErrors = ref([]);

// Translation function (replace with your i18n setup)
const translations = {
  en: {
    'register.title': 'Create your account',
    'register.subtitle': 'Begin planning your unforgettable celebration.',
    'register.googleButton': 'Continue with Google',
    'register.divider': 'Or continue with email',
    'register.accountType': 'What kind of account do you need?',
    'register.personal': 'Personal',
    'register.personalHint': 'I am planning my own event',
    'register.organizer': 'Agency',
    'register.organizerHint': 'I plan events for clients',
    'register.organizationName': 'Agency name',
    'register.agencyCity': 'City',
    'register.agencyCountry': 'Country',
    'register.agencyPhone': 'Phone (Viber / WhatsApp)',
    'register.agencyWebsite': 'Instagram or website (optional)',
    'register.country.MK': 'North Macedonia',
    'register.country.AL': 'Albania',
    'register.country.RS': 'Serbia',
    'register.country.BG': 'Bulgaria',
    'register.country.XK': 'Kosovo',
    'register.country.OTHER': 'Other',
    'register.error.agencyNotSent': 'The account was created, but the agency application was not sent. We will send it again after you sign in.',
    'register.firstName': 'First Name',
        'register.lastName': 'Last Name',
    'register.email': 'Email Address',
    'register.password': 'Password',
    'register.confirmPassword': 'Confirm Password',
    'register.passwordRequirements': 'Password must contain:',
    'register.passwordLength': 'At least 8 characters',
    'register.passwordUppercase': 'One uppercase letter',
    'register.passwordLowercase': 'One lowercase letter',
    'register.passwordDigit': 'One number',
    'register.passwordSpecial': 'One special character (!@#$%^&*)',
    'register.passwordMismatch': 'Passwords do not match',
    'register.agreeText': 'I agree to the',
    'register.terms': 'Terms of Service',
    'register.and': 'and',
    'register.privacy': 'Privacy Policy',
    'register.createAccount': 'Create account',
    'register.haveAccount': 'Already have an account?',
    'register.signIn': 'Sign in',
    'register.help': 'Help',
    'register.contact': 'Contact',
    'register.error.network': 'Network error. Please try again.',
    'register.error.termsRequired': 'You must accept the Terms and Privacy Policy.',
    'register.error.invalidEmail': 'Enter a valid email address, e.g. name@gmail.com.',
    'register.error.passwordMismatch': 'Passwords do not match.',
    'register.error.invalidPassword': 'Please fix password requirements before continuing.',
    'register.error.alreadyExists': 'An account with this email already exists.',
    'register.error.default': 'Registration failed. Please try again.'
  },
  mk: {
    'register.title': 'Креирајте сметка',
    'register.subtitle': 'Започнете со планирањето на вашата незаборавна прослава.',
    'register.googleButton': 'Продолжи со Google',
    'register.divider': 'Или продолжи со е-пошта',
    'register.accountType': 'Каква сметка ви треба?',
    'register.personal': 'Личен',
    'register.personalHint': 'Планирам сопствен настан',
    'register.organizer': 'Агенција',
    'register.organizerHint': 'Планирам настани за клиенти',
    'register.organizationName': 'Име на агенцијата',
    'register.agencyCity': 'Град',
    'register.agencyCountry': 'Држава',
    'register.agencyPhone': 'Телефон (Viber / WhatsApp)',
    'register.agencyWebsite': 'Instagram или веб-страница (незадолжително)',
    'register.country.MK': 'Северна Македонија',
    'register.country.AL': 'Албанија',
    'register.country.RS': 'Србија',
    'register.country.BG': 'Бугарија',
    'register.country.XK': 'Косово',
    'register.country.OTHER': 'Друга',
    'register.error.agencyNotSent': 'Сметката е креирана, но барањето за агенција не е испратено. Ќе го испратиме повторно откако ќе се најавите.',
    'register.firstName': 'Име',
    'register.lastName': 'Презиме',
    'register.email': 'Е-пошта',
    'register.password': 'Лозинка',
    'register.confirmPassword': 'Потврди лозинка',
    'register.passwordRequirements': 'Лозинката мора да содржи:',
    'register.passwordLength': 'Најмалку 8 карактери',
    'register.passwordUppercase': 'Една голема буква',
    'register.passwordLowercase': 'Една мала буква',
    'register.passwordDigit': 'Еден број',
    'register.passwordSpecial': 'Еден специјален карактер (!@#$%^&*)',
    'register.passwordMismatch': 'Лозинките не се совпаѓаат',
    'register.agreeText': 'Се согласувам со',
    'register.terms': 'Условите за користење',
    'register.and': 'и',
    'register.privacy': 'Политиката за приватност',
    'register.createAccount': 'Креирај сметка',
    'register.haveAccount': 'Веќе имате сметка?',
    'register.signIn': 'Најави се',
    'register.help': 'Помош',
    'register.contact': 'Контакт',
    'register.error.network': 'Грешка во мрежата. Ве молиме обидете се повторно.',
    'register.error.termsRequired': 'Мора да ги прифатите Условите и Политиката за приватност.',
    'register.error.invalidEmail': 'Внесете важечка е-пошта, на пр. ime@gmail.com.',
    'register.error.passwordMismatch': 'Лозинките не се совпаѓаат.',
    'register.error.invalidPassword': 'Ве молиме поправете ги барањата за лозинка пред да продолжите.',
    'register.error.alreadyExists': 'Веќе постои сметка со оваа е-пошта.',
    'register.error.default': 'Регистрацијата не успеа. Ве молиме обидете се повторно.'
  }
};

translations.sq = {
  'register.title': 'Krijoni llogarinë tuaj',
  'register.subtitle': 'Filloni planifikimin e festës suaj të paharrueshme.',
  'register.googleButton': 'Vazhdo me Google',
  'register.divider': 'Ose vazhdo me email',
  'register.accountType': 'Çfarë lloj llogarie ju nevojitet?',
  'register.personal': 'Personale',
  'register.personalHint': 'Po planifikoj eventin tim',
  'register.organizer': 'Agjenci',
  'register.organizerHint': 'Planifikoj evente për klientë',
  'register.organizationName': 'Emri i agjencisë',
  'register.agencyCity': 'Qyteti',
  'register.agencyCountry': 'Shteti',
  'register.agencyPhone': 'Telefoni (Viber / WhatsApp)',
  'register.agencyWebsite': 'Instagram ose faqja e internetit (opsionale)',
  'register.country.MK': 'Maqedonia e Veriut',
  'register.country.AL': 'Shqipëria',
  'register.country.RS': 'Serbia',
  'register.country.BG': 'Bullgaria',
  'register.country.XK': 'Kosova',
  'register.country.OTHER': 'Tjetër',
  'register.error.agencyNotSent': 'Llogaria u krijua, por kërkesa e agjencisë nuk u dërgua. Do ta dërgojmë përsëri pasi të hyni.',
  'register.firstName': 'Emri',
  'register.lastName': 'Mbiemri',
  'register.email': 'Email',
  'register.password': 'Fjalëkalimi',
  'register.confirmPassword': 'Konfirmo fjalëkalimin',
  'register.passwordRequirements': 'Fjalëkalimi duhet të përmbajë:',
  'register.passwordLength': 'Të paktën 8 karaktere',
  'register.passwordUppercase': 'Një shkronjë të madhe',
  'register.passwordLowercase': 'Një shkronjë të vogël',
  'register.passwordDigit': 'Një numër',
  'register.passwordSpecial': 'Një karakter special (!@#$%^&*)',
  'register.passwordMismatch': 'Fjalëkalimet nuk përputhen',
  'register.agreeText': 'Pajtohem me',
  'register.terms': 'Kushtet e përdorimit',
  'register.and': 'dhe',
  'register.privacy': 'Politikën e privatësisë',
  'register.createAccount': 'Krijo llogarinë',
  'register.haveAccount': 'Keni tashmë llogari?',
  'register.signIn': 'Hyr',
  'register.help': 'Ndihmë',
  'register.contact': 'Kontakt',
  'register.error.network': 'Gabim në rrjet. Ju lutemi provoni përsëri.',
  'register.error.termsRequired': 'Duhet të pranoni Kushtet dhe Politikën e privatësisë.',
  'register.error.invalidEmail': 'Shkruani një email të vlefshëm, p.sh. emri@gmail.com.',
  'register.error.passwordMismatch': 'Fjalëkalimet nuk përputhen.',
  'register.error.invalidPassword': 'Ju lutemi plotësoni kërkesat e fjalëkalimit para se të vazhdoni.',
  'register.error.alreadyExists': 'Ekziston tashmë një llogari me këtë email.',
  'register.error.default': 'Regjistrimi dështoi. Ju lutemi provoni përsëri.',
};

const t = (key) => {
  return translations[lang.value]?.[key] || translations.en[key] || key;
};

// Password validation
const validatePassword = () => {
  const errors = passwordProblems(password.value);
  passwordErrors.value = errors;
  return errors.length === 0;
};

// Re-validate password in real-time as user types
watch(password, () => {
  if (passwordErrors.value.length > 0 || password.value) {
    validatePassword();
  }
});

// Check if passwords match
const checkPasswordMatch = () => {
  return password.value === confirmPassword.value;
};

const passwordsMatch = computed(() => {
  if (!confirmPassword.value) return true; // Don't show error until user types
  return password.value === confirmPassword.value;
});

/*
  What is wrong, by field (UI-07). The buttons are never grey: pressed on with
  something missing, each field says what it needs and the first has the keyboard.
*/
const form = ref(null);
/** Pressed on from the business part, and from the whole form: from then on the empty fields say so too. */
const businessChecked = ref(false);
const checked = ref(false);
/** What the server refused, until that field is changed. */
const refused = ref({});
const fields = { firstName, lastName, email, password };
for (const [name, value] of Object.entries(fields)) watch(value, () => { delete refused.value[name]; });
watch(accountType, () => { businessChecked.value = false; checked.value = false; });

const needed = (value) => (value.trim() ? "" : tApp("auth.signup.required"));
const businessProblems = computed(() => (accountType.value !== AGENCY ? {} : {
  organizationName: needed(organizationName.value),
  agencyCity: needed(agencyCity.value),
  agencyPhone: needed(agencyPhone.value) || (agencyPhone.value.trim().length < 6 ? tApp("vendorJoin.badPhone") : ""),
}));
const businessReady = computed(() => (accountType.value === VENDOR
  ? vendorBasicsComplete(vendorBasics.value)
  : !Object.values(businessProblems.value).some(Boolean)));
const contactProblems = computed(() => ({
  firstName: needed(firstName.value),
  // Keycloak refuses the sign-in of an account without a last name.
  lastName: needed(lastName.value),
  email: needed(email.value) || (isEmailValid.value ? "" : t("register.error.invalidEmail")),
  password: needed(password.value) || (passwordProblems(password.value).length ? t("register.error.invalidPassword") : ""),
  confirmPassword: needed(confirmPassword.value) || (passwordsMatch.value ? "" : t("register.error.passwordMismatch")),
  agree: agree.value ? "" : t("register.error.termsRequired"),
}));
const errors = computed(() => ({
  ...(businessChecked.value ? businessProblems.value : {}),
  // Before that only what was typed wrong, once they have left it.
  ...(checked.value ? contactProblems.value : {
    email: emailTouched.value && email.value.trim() ? contactProblems.value.email : "",
    confirmPassword: confirmPassword.value ? contactProblems.value.confirmPassword : "",
  }),
  ...refused.value,
}));
const wrong = (name) => (errors.value[name] ? { invalid: true, describedBy: `signup-${name}-error` } : {});

/** True when the business part is filled in; otherwise it is shown, with what it still needs. */
async function businessChecks() {
  businessChecked.value = true;
  if (businessReady.value) return true;
  part.value = 1;
  await focusFirstWrong(form.value);
  return false;
}
async function toContact() {
  if (await businessChecks()) await goToPart(2);
}
/** A phone shows one part at a time: Enter in the first goes on to the second, it does not send. */
const contactIsHidden = () => !!business.value && part.value === 1
  && getComputedStyle(form.value.querySelector('[data-testid="signup-part-contact"]')).display === "none";


function usernameFromEmail(emailStr) {
  const base = (emailStr.split("@")[0] || "user").trim();
  const sanitized = base.replace(/[^a-zA-Z0-9._-]/g, "");
  return sanitized || `user${Date.now()}`;
}

async function onRegister() {
  if (isLoading.value) return;
  formError.value = "";
  if (contactIsHidden()) return toContact();
  checked.value = true;
  validatePassword();
  if (business.value && !(await businessChecks())) return;
  if (Object.values(contactProblems.value).some(Boolean)) {
    await focusFirstWrong(form.value);
    return;
  }

  const firstNameVal = firstName.value.trim();
  const lastNameVal = lastName.value.trim();

  isLoading.value = true;
  try {
    const regResponse = await register({
      username: usernameFromEmail(email.value),
      email: email.value.trim(),
      password: password.value,
      firstName: firstNameVal,
      lastName: lastNameVal,
      roles: ["USER"],
      // Always PERSONAL: zm-iam-service does not create agencies. The agency
      // is the application below, which the administrator approves.
      accountType: "PERSONAL",
    });

    // Those who came to make an invitation; vendors and agencies are not buyers.
    if (![AGENCY, VENDOR].includes(accountType.value)) trackStep("signed_up");

    if (accountType.value === AGENCY) {
      await sendAgencyApplication(firstNameVal, lastNameVal);
    }
    rememberVendorChoice(email.value);

    setEmail(email.value.trim());
    setTempPassword(password.value);
    setTempUsername(regResponse?.username || usernameFromEmail(email.value));

    // Signed in straight away: the code e-mail is on its way, and the app asks
    // for it only before publishing and paying (a banner reminds meanwhile).
    // Waiting on the code here lost everybody whose mail was late or in spam.
    // A vendor enters the code first: the portal profile is opened only for
    // a confirmed e-mail (the server refuses the start with 403 before it),
    // so the code page signs in and opens the profile after the code.
    const signedIn = accountType.value === VENDOR
      ? null
      : await signInAfterSignup(email.value.trim(), password.value);
    if (signedIn) {
      await router.push(signedIn.next);
      return;
    }

    // The sign-in was refused (an IAM that still waits for the code): the
    // code page, as before.
    await router.push({
      name: "AuthVerifyEmailPage",
      params: { lang: lang.value },
      query: internalRedirect(route.query)
    });
  } catch (e) {
    console.error('Registration error:', e);
    if (e instanceof ApiError) {
      if (e.errorCode === 'VAL_REQUEST_BODY_INVALID' && e.validationErrors) {
        // Under its own field; what has no field here is listed above the button.
        const own = Object.entries(e.validationErrors).filter(([field]) => field in fields);
        refused.value = Object.fromEntries(own);
        formError.value = Object.entries(e.validationErrors).filter(([field]) => !(field in fields))
          .map(([field, msg]) => `${field}: ${msg}`).join('\n');
        focusFirstWrong(form.value);
      } else if (e.status === 409) {
        refused.value = { email: t('register.error.alreadyExists') };
        focusFirstWrong(form.value);
      } else {
        formError.value = getErrorMessage(e);
      }
    } else {
      formError.value = getErrorMessage(e);
    }
  } finally {
    isLoading.value = false;
  }
}

/**
 * Signs the new account in with the password just chosen and says where it
 * goes next — the same places as after entering the code: the vendor profile,
 * the invitation built before signing up, or the landing for the role.
 * `{ next }`, or null when the sign-in is refused, so the caller falls back to
 * the code page.
 */
async function signInAfterSignup(address, pw) {
  try {
    await loginWithCredentials(address, pw);
  } catch (e) {
    console.warn("[signup] immediate sign-in refused, asking for the code first:", e?.message);
    return null;
  }
  clearTempCredentials();
  forgetSignupForm();
  const vendorPath = await resumeVendorSignup(lang.value);
  if (vendorPath) return { next: vendorPath };
  const resume = await resumePersonalDraft(lang.value, route.query.redirect);
  if (resume) return { next: resume };
  return { next: await landingAfterAuth(lang.value, route.query.redirect) };
}

/**
 * The agency's details, as an application to the Ivy team. A failure does not
 * undo the account: the application is kept and sent again after sign-in.
 */
async function sendAgencyApplication(firstNameVal, lastNameVal) {
  const application = {
    name: organizationName.value.trim(),
    country: agencyCountry.value,
    city: agencyCity.value.trim(),
    phone: agencyPhone.value.trim(),
    website: agencyWebsite.value.trim() || null,
    ownerEmail: email.value.trim(),
    ownerFirstName: firstNameVal || null,
    ownerLastName: lastNameVal || null,
  };
  try {
    await agencyRegistryService.apply(application);
  } catch (e) {
    console.error("Agency application error:", e);
    stashApplication(application);
  }
}

/** Kept for after sign-in; any other choice drops what an earlier attempt left. */
function rememberVendorChoice(address) {
  if (accountType.value === VENDOR) stashVendorDraft(vendorBasics.value, address, lang.value);
  else clearVendorDraft();
}

function onGoogle(kept) {
  // Returning from Keycloak's sign-out this runs again on a fresh page, where
  // the choice is only in the stored draft.
  if (!resumingGoogle) rememberVendorChoice(null);
  startGoogleSignIn({ lang: lang.value, intent: 'signup', returnPath: 'auth/signup', redirect: kept?.redirect ?? internalRedirect(route.query).redirect });
}

</script>

<style scoped>
/* The heading block matches AuthCardTitle's, which the other auth pages get
   from the component. Signup keeps its own because its title and subtitle
   come from a local translation table rather than the app bundle. */
.title {
  margin: 0;
  font-size: clamp(32px, 3.4vw, 44px);
  letter-spacing: -0.02em;
}

.subtitle {
  margin: 10px 0 22px;
  font-family: var(--font-ui);
  font-size: 16px;
  line-height: 1.5;
  color: var(--ink-2);
}

/*
  Not `.form`. That name belongs to the contact page in `site.css`, where it
  is a two-column grid with its own field styling — and at the 420px this
  column gets, two columns put "Потврди лозинка" on two lines over a 130px
  box. This form is one column and builds its fields from `AuthInput`.
*/
.signup-form {
  display: grid;
  gap: 14px;
  margin-top: 4px;
}

.cta {
  width: 100%;
  justify-content: center;
}

/* Status colours come from the tokens, so they follow the theme. The literals
   these replace were fixed light-mode values. */
.error {
  margin: 4px 0 0;
  padding: 11px 14px;
  border: 1px solid var(--error);
  border-radius: var(--radius-control);
  background: var(--error-pale);
  font-size: 14.5px;
  color: var(--error);
}

.password-hints {
  margin: -8px 0 0;
  padding: 11px 14px;
  border: 1px solid var(--line);
  border-radius: var(--radius-control);
  background: var(--mist-2);
  font-size: 14px;
}

.hints-title {
  margin: 0 0 6px;
  font-weight: 600;
  color: var(--ink);
}

.hints-list {
  margin: 0;
  padding-left: 20px;
  list-style: none;
}

.hints-list li {
  position: relative;
  margin: 4px 0;
  color: var(--ink-2);
}

.hints-list li::before {
  content: "✗";
  position: absolute;
  left: -18px;
  color: var(--warning);
  font-weight: bold;
}

.hints-list li.valid {
  color: var(--success);
}

.hints-list li.valid::before {
  content: "✓";
  color: var(--success);
}

.signin {
  margin: 6px 0 0;
  font-family: var(--font-ui);
  font-size: 14.5px;
  color: var(--ink-3);
  text-align: center;
}

.signin a {
  color: var(--ink);
  font-weight: 600;
  text-decoration: none;
}

.signin a:hover {
  text-decoration: underline;
}

.bottom-links {
  margin-top: 10px;
  display: flex;
  justify-content: center;
  gap: 14px;
  font-size: 14px;
  color: var(--ink-3);
}

.bottom-links a {
  color: var(--ink-3);
  text-decoration: none;
}

.bottom-links a:hover {
  text-decoration: underline;
}
</style>

<style scoped>
/* A segmented switch: the parts of one control. The chosen one has a light
   ground and a tick, like every chosen filter on the site. */
.account-type {
  border: 0;
  padding: 0;
  margin: 0 0 0.25rem;
}

.account-type legend {
  padding: 0;
  margin-bottom: 8px;
  font-family: var(--font-ui);
  font-size: 14.5px;
  font-weight: 600;
  color: var(--ink-2);
}

.segmented {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 4px;
  padding: 4px;
  border: 1px solid var(--line-2);
  border-radius: 14px;
}

.country-field {
  display: grid;
  gap: 6px;
  font-family: var(--font-ui);
  font-size: 14.5px;
  font-weight: 600;
  color: var(--ink-2);
}

.country-field select {
  min-height: 50px;
  border: 1px solid var(--line);
  border-radius: var(--radius-control);
  padding: 0 14px;
  font-family: var(--font-ui);
  font-size: 16px;
  font-weight: 400;
  color: var(--ink-1, #1f2a24);
  background: var(--surface, #fff);
}

.segment {
  position: relative;
  display: flex;
  align-items: center;
  justify-content: center;
  min-height: 48px;
  padding: 4px;
  border: 1px solid transparent;
  border-radius: 10px;
  text-align: center;
  cursor: pointer;
  user-select: none;
}

.segment.picked {
  border-color: var(--ivy);
  background: var(--mist);
}

/* Visually hidden, not removed. Styled buttons would look identical and lose
   arrow-key selection, the focus ring, and what a screen reader announces. */
.segment input {
  position: absolute;
  width: 1px;
  height: 1px;
  opacity: 0;
  pointer-events: none;
}

.segment-title {
  font-family: var(--font-ui);
  font-size: 16px;
  font-weight: 600;
  color: var(--ink-2);
}

.segment.picked .segment-title {
  color: var(--ink);
}

/* In the corner, not before the word: the longest name fills its part. */
.segment.picked::after {
  content: '✓';
  position: absolute;
  top: 2px;
  right: 6px;
  font-size: 12px;
  font-weight: 700;
  line-height: 1.2;
  color: var(--ivy);
}

/* Three words side by side on the narrowest phones. */
@media (max-width: 400px) {
  .segment-title {
    font-size: 15px;
  }
}

.segment:has(input:focus-visible) {
  outline: 3px solid var(--moss);
  outline-offset: 2px;
}

.segment-hint {
  margin: 8px 0 0;
  font-size: 16px;
  line-height: 1.5;
  color: var(--ink-2);
}

/* Without a subtitle the title itself keeps the distance. */
.title:not(:has(+ .subtitle)) {
  margin-bottom: 22px;
}

.account-type {
  margin-bottom: 20px;
}

.business-toggle,
.part-back {
  justify-self: start;
  align-self: flex-start;
  min-height: 48px;
  margin: 0 0 8px;
  padding: 0;
  border: 0;
  background: none;
  color: var(--ink);
  font: inherit;
  font-weight: 600;
  text-decoration: underline;
  text-underline-offset: 3px;
  cursor: pointer;
}

.business-toggle:focus-visible,
.part-back:focus-visible {
  outline: 3px solid var(--moss);
  outline-offset: 2px;
}

.google-note {
  margin: 10px 0;
  font-size: 16px;
  line-height: 1.5;
  color: var(--ink-2);
}

.part {
  display: grid;
  gap: 14px;
}

.part h2 {
  margin: 0;
  font-size: 22px;
  outline: none;
}

.part .part-of,
.part .part-step {
  display: none;
}

@media (max-width: 900px) {
  .part.waiting {
    display: none;
  }

  .part .part-of {
    display: block;
    margin: 8px 0 -10px;
    font-size: 15px;
    color: var(--ink-3);
  }

  .part .part-step {
    display: inline-flex;
  }
}
</style>
