<template>
  <main class="basics-page">
    <header ref="headerRef" class="sticky-header">
      <div class="header-inner">
        <button type="button" class="back-btn" :aria-label="$t('onboarding.eventBasics.back')" @click="onBack">
          <svg width="20" height="20" viewBox="0 0 20 20" fill="none" aria-hidden="true">
            <path d="M12.5 15L7.5 10L12.5 5" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>
          </svg>
        </button>
        <div class="header-center">
          <h1 class="header-title">{{ $t('onboarding.eventBasics.title') }}</h1>
        </div>
      </div>
      <div class="header-steps">
        <CreationStepper :steps="steps" @go="goToStep" />
      </div>
    </header>

    <!-- Where an agency signup stands: the category page says it too, but is
         skipped while only one category is open. -->
    <AgencyApplicationBanner v-if="loggedIn" class="agency-slot" />

    <form class="content" novalidate data-testid="event-basics-form" @submit.prevent="onContinue">
      <!-- The invitation was already chosen: it is not asked for again. -->
      <div v-if="chosen" class="chosen" data-testid="chosen-design">
        <img v-if="chosen.thumbnail" class="chosen__img" :src="chosen.thumbnail" alt="" />
        <p class="chosen__name">{{ $t('onboarding.eventBasics.chosen', { design: chosen.name }) }}</p>
        <RouterLink class="chosen__change" :to="{ name: 'EventInvitationsPage', params: { lang } }" data-testid="change-design">
          {{ $t('onboarding.eventBasics.changeDesign') }}
        </RouterLink>
      </div>

      <ChosenPlan />

      <p class="lead">{{ $t('onboarding.eventBasics.lead') }}</p>

      <fieldset class="group">
        <legend class="group-title">{{ coupleNames ? $t('onboarding.eventBasics.namesLegend') : $t('onboarding.eventBasics.titleLegend') }}</legend>

        <template v-if="coupleNames">
          <div class="field">
            <label for="basics-bride">{{ $t(`onboarding.eventBasics.fields.${nameKeys.first}`) }}</label>
            <input
              id="basics-bride" v-model="form.brideName" class="input" type="text"
              autocomplete="off" :placeholder="$t(`onboarding.eventBasics.placeholders.${nameKeys.first}`)"
              :aria-invalid="!!shown.brideName" :aria-describedby="shown.brideName ? 'basics-bride-err' : undefined"
            />
            <p v-if="shown.brideName" id="basics-bride-err" class="error">{{ $t(shown.brideName) }}</p>
          </div>
          <div class="field">
            <label for="basics-groom">{{ $t(`onboarding.eventBasics.fields.${nameKeys.second}`) }}</label>
            <input
              id="basics-groom" v-model="form.groomName" class="input" type="text"
              autocomplete="off" :placeholder="$t(`onboarding.eventBasics.placeholders.${nameKeys.second}`)"
              :aria-invalid="!!shown.groomName" :aria-describedby="shown.groomName ? 'basics-groom-err' : undefined"
            />
            <p v-if="shown.groomName" id="basics-groom-err" class="error">{{ $t(shown.groomName) }}</p>
          </div>
        </template>
        <div v-else class="field">
          <label for="basics-title">{{ $t('onboarding.eventBasics.fields.title') }}</label>
          <input
            id="basics-title" v-model="form.title" class="input" type="text"
            autocomplete="off" :placeholder="titleExample"
            :aria-invalid="!!shown.title" :aria-describedby="shown.title ? 'basics-title-err' : undefined"
          />
          <p v-if="shown.title" id="basics-title-err" class="error">{{ $t(shown.title) }}</p>
        </div>
      </fieldset>

      <fieldset class="group">
        <legend class="group-title">{{ $t('onboarding.eventBasics.whenLegend') }}</legend>
        <div class="row">
          <div class="field">
            <label for="basics-date">{{ $t('onboarding.eventBasics.fields.date') }}</label>
            <input
              id="basics-date" v-model="form.date" class="input" type="date"
              :aria-invalid="!!shown.date" :aria-describedby="shown.date ? 'basics-date-err' : undefined"
            />
            <p v-if="shown.date" id="basics-date-err" class="error">{{ $t(shown.date, { timezone: form.timezone }) }}</p>
          </div>
          <div class="field">
            <label for="basics-time">{{ $t('onboarding.eventBasics.fields.time') }}</label>
            <input
              id="basics-time" v-model="form.time" class="input" type="time"
              :aria-invalid="!!shown.time" :aria-describedby="shown.time ? 'basics-time-err' : undefined"
            />
            <p v-if="shown.time" id="basics-time-err" class="error">{{ $t(shown.time) }}</p>
          </div>
        </div>
        <!-- A date field is written the way the browser writes dates (mm/dd or
             dd/mm); this line is how the invitation will write it. -->
        <p v-if="dateAsShown" class="as-shown" aria-live="polite" data-testid="basics-date-shown">
          {{ $t('onboarding.eventBasics.dateShown', { date: dateAsShown }) }}
        </p>
        <p v-if="!tzVisible" class="tz-line">
          <span>{{ tzLine }}</span>
          <span aria-hidden="true">·</span>
          <button type="button" class="tz-change" aria-controls="basics-tz-field" aria-expanded="false" data-testid="change-timezone" @click="openTimezone">
            {{ $t('onboarding.eventBasics.changeTimezone') }}
          </button>
        </p>
        <div v-show="tzVisible" id="basics-tz-field" class="field">
          <label for="basics-tz">{{ $t('onboarding.eventBasics.fields.timezone') }}</label>
          <select
            id="basics-tz" v-model="form.timezone" class="input"
            aria-describedby="basics-tz-hint"
            :aria-invalid="!!shown.timezone"
          >
            <option v-for="tz in tzOptions" :key="tz" :value="tz">{{ tz }}</option>
          </select>
          <p id="basics-tz-hint" class="hint">{{ $t('onboarding.eventBasics.hints.timezone') }}</p>
          <p v-if="shown.timezone" class="error">{{ $t(shown.timezone) }}</p>
        </div>
      </fieldset>

      <fieldset class="group">
        <legend class="group-title">{{ $t('onboarding.eventBasics.whereLegend') }}</legend>
        <div class="field">
          <label for="basics-venue">{{ $t('onboarding.eventBasics.fields.venue') }}</label>
          <input
            id="basics-venue" v-model="form.location.name" class="input" type="text"
            autocomplete="off" :placeholder="$t('onboarding.eventBasics.placeholders.venue')"
            :aria-invalid="!!shown.location" :aria-describedby="shown.location ? 'basics-venue-err' : undefined"
          />
          <p v-if="shown.location" id="basics-venue-err" class="error">{{ $t(shown.location) }}</p>
        </div>
        <div class="field">
          <label for="basics-address">{{ $t('onboarding.eventBasics.fields.address') }}</label>
          <input
            id="basics-address" v-model="form.location.address" class="input" type="text"
            autocomplete="off" :placeholder="$t('onboarding.eventBasics.placeholders.location')"
          />
        </div>
      </fieldset>

      <p class="device-note" role="note">
        {{ loggedIn ? $t('onboarding.eventBasics.noteSignedIn') : $t('onboarding.eventBasics.noteGuest') }}
      </p>

      <div class="actions">
        <button type="submit" class="action-btn" :disabled="opening" data-testid="event-basics-continue">
          {{ chosen ? $t('onboarding.eventBasics.continueWith', { design: chosen.name }) : $t('onboarding.eventBasics.actions.continue') }}
        </button>
      </div>
    </form>

    <OnboardingFooterLinks />
  </main>
</template>

<script setup>
import { computed, nextTick, onMounted, reactive, ref, watch } from 'vue';
import { RouterLink, useRoute, useRouter } from 'vue-router';
import { useI18n } from 'vue-i18n';
import OnboardingFooterLinks from '@/components/onboarding/OnboardingFooterLinks.vue';
import AgencyApplicationBanner from '@/components/agency/AgencyApplicationBanner.vue';
import { onlyCategory, useEventCategories } from '@/composables/usePublicCatalog';
import CreationStepper from '@/components/onboarding/CreationStepper.vue';
import { useCreationSteps } from '@/composables/useCreationSteps';
import { onboardingStore, setEventDetails } from '@/store/onboarding.store';
import { seedDraftInfo } from '@/store/invitationDraft.store';
import { isAuthenticated } from '@/services/auth.service';
import {
  basicsToInvitationInfo, coupleNameKeys, DEFAULT_TIMEZONE, hasBasics, normalizeBasics, timezoneOptions, usesCoupleNames, validateBasics,
} from '@/utils/eventBasics';
import { formatLocalDate } from '@/utils/localeDate';
import ChosenPlan from '@/components/landingPage/ChosenPlan.vue';
import { designName } from '@/utils/designSwitch';
import { defaultThumbnail, presetIdOf } from '@/utils/templateCatalog';
import { invitationTemplateService } from '@/services/invitationTemplate.service';

/**
 * Step two of making an invitation (INV-104): only what the design needs to
 * show the person their own invitation — names or a title, date, time, the
 * event's timezone and a place. Everything else (story, programme, photos,
 * RSVP) comes after the design, and all of it can be skipped.
 *
 * Open to guests: nothing here needs an account, and nothing is sent to the
 * server. The answers stay in this browser until the invitation is saved.
 */
const { t, te, locale } = useI18n();
const router = useRouter();
const route = useRoute();
const lang = computed(() => route.params.lang || 'mk');
const loggedIn = computed(() => isAuthenticated());

const category = computed(() => onboardingStore.selectedCategory);
const coupleNames = computed(() => usesCoupleNames(category.value));
// Bride and groom only for a wedding (INV-101).
const nameKeys = computed(() => coupleNameKeys(category.value));

const form = reactive(normalizeBasics(onboardingStore.eventDetails));
const tzOptions = computed(() => timezoneOptions(form.timezone));

// The example is of the event being made: a child's birthday does not suggest
// somebody's 30th.
const titleExample = computed(() => {
  const kind = onboardingStore.selectedTypeCode || category.value;
  const key = `onboarding.eventBasics.placeholders.titleBy.${kind}`;
  return te(key) ? t(key) : t('onboarding.eventBasics.placeholders.title');
});

const dateAsShown = computed(() => {
  if (!form.date) return '';
  // A calendar date, not an instant: formatted as is, in no zone.
  const date = formatLocalDate(`${form.date}T00:00:00Z`, locale.value, {
    weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC',
  });
  return date && form.time ? `${date}, ${form.time}` : date;
});

// The timezone is one line until it is changed (or is what is wrong).
const tzOpened = ref(false);
const tzVisible = computed(() => tzOpened.value || !!shown.value.timezone);
const tzLine = computed(() => (form.timezone === DEFAULT_TIMEZONE
  ? t('onboarding.eventBasics.timezoneSkopje')
  : t('onboarding.eventBasics.timezoneOther', { timezone: form.timezone })));
async function openTimezone() {
  tzOpened.value = true;
  await nextTick();
  document.getElementById('basics-tz')?.focus();
}

/** The invitation chosen before the basics (from its own page, or on the way back). */
const chosen = computed(() => {
  const design = presetIdOf(onboardingStore.invitationPath);
  if (!design) return null;
  return { design, name: designName(design, [], t), thumbnail: defaultThumbnail(onboardingStore.invitationPath) };
});
const opening = ref(false);

// Errors appear after the first attempt to continue, then follow the typing.
const attempted = ref(false);
const headerRef = ref(null);
const errors = computed(() => validateBasics(form, category.value));
const shown = computed(() => (attempted.value ? errors.value : {}));

// Field → input id, in the order the form shows them.
const FIELD_IDS = {
  brideName: 'basics-bride',
  groomName: 'basics-groom',
  title: 'basics-title',
  date: 'basics-date',
  time: 'basics-time',
  timezone: 'basics-tz',
  location: 'basics-venue',
};

async function focusField(field) {
  attempted.value = true;
  if (field === 'timezone') tzOpened.value = true;
  await nextTick();
  const input = document.getElementById(FIELD_IDS[field]);
  if (!input) return;
  // The header stays over the top of the page: the field, its label included,
  // is brought to view below it rather than behind it.
  const block = input.closest('.field') || input;
  block.style.scrollMarginTop = `${(headerRef.value?.offsetHeight || 0) + 16}px`;
  input.focus({ preventScroll: true });
  block.scrollIntoView?.({ block: 'nearest' });
}

/**
 * Kept as typed, valid or not, so no way off this page — Back, the stepper,
 * the browser — loses it (INV-102). Once valid, the draft's info block
 * follows, or the editor would reopen with the names it had before.
 */
function persistBasics() {
  const basics = normalizeBasics(form);
  setEventDetails(basics);
  if (hasBasics(basics, category.value)) seedDraftInfo(basicsToInvitationInfo(basics, category.value));
}

watch(form, persistBasics, { deep: true });

// The stepper (INV-102): this page's live answers decide the Event step.
const { steps, go: goToStep } = useCreationSteps({
  current: 'event',
  // What is missing is named once "Continue" was tried, not on arrival.
  context: () => ({ basics: form, attempted: attempted.value }),
  handlers: {
    fix: (step, problem) => {
      if (step !== 'event' || !FIELD_IDS[problem.field]) return false;
      focusField(problem.field);
      return true;
    },
    open: (step) => step === 'event',
    leave: persistBasics,
  },
});

// Sent here by the stepper to fix one field: show the errors and go to it.
// Whether Back has a category to go to.
const { load: loadCategories } = useEventCategories();

onMounted(() => {
  loadCategories();
  const field = route.query?.focus;
  if (field && FIELD_IDS[field]) focusField(field);
});

async function onContinue() {
  attempted.value = true;
  const first = Object.keys(FIELD_IDS).find((key) => errors.value[key]);
  if (first) {
    // Straight to the first thing to fix, for keyboard and screen readers.
    await focusField(first);
    return;
  }
  const basics = normalizeBasics(form);
  setEventDetails(basics);
  // The editor restores names, date and place from the draft's info block;
  // writing it here keeps an older draft from showing somebody else's names.
  seedDraftInfo(basicsToInvitationInfo(basics, category.value));
  if (chosen.value && await stillOffered(chosen.value.design)) {
    await router.push({
      path: `/${lang.value}/invitations/${chosen.value.design}`,
      query: { new: '1', edit: 'true' },
    });
    return;
  }
  // No choice yet, one no longer offered (the page says so), or a catalogue
  // that did not answer (the page offers to try again; the choice is kept).
  await router.push({ name: 'EventInvitationsPage', params: { lang: lang.value } });
}

async function stillOffered(design) {
  opening.value = true;
  try {
    const templates = await invitationTemplateService.listByCategory(category.value);
    return (templates || []).some((tpl) => tpl.active !== false && presetIdOf(tpl.path) === design);
  } catch {
    return false;
  } finally {
    opening.value = false;
  }
}

function onBack() {
  // Kept as typed, valid or not — going back is not discarding.
  setEventDetails(normalizeBasics(form));
  // The category page is skipped when it has one choice, and would send the
  // person straight back here.
  router.push({ name: onlyCategory.value ? 'home' : 'EventCategoryPage', params: { lang: lang.value } });
}
</script>

<style scoped>
.agency-slot {
  width: calc(100% - 48px);
  max-width: 672px;
  margin: 16px auto 0;
}

.basics-page {
  min-height: 100vh;
  background: var(--bg-main, var(--sunken));
  display: flex;
  flex-direction: column;
}

.sticky-header {
  position: sticky;
  top: 0;
  z-index: 100;
  background: #fff;
  border-bottom: 1px solid rgba(16, 24, 40, 0.08);
}

.header-inner {
  max-width: 720px;
  margin: 0 auto;
  padding: 12px 24px;
  display: flex;
  align-items: center;
  gap: 16px;
}

.back-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 40px;
  height: 40px;
  border-radius: 10px;
  border: 1px solid rgba(16, 24, 40, 0.1);
  background: #fff;
  color: var(--neutral-700, var(--ink-2));
  cursor: pointer;
  flex-shrink: 0;
}

.header-steps {
  max-width: 720px;
  margin: 0 auto;
  padding: 0 24px 10px;
}

.header-title {
  margin: 0;
  font-size: 18px;
  font-weight: 600;
  color: var(--neutral-900, var(--ink));
}

.content {
  flex: 1;
  width: 100%;
  max-width: 720px;
  margin: 0 auto;
  padding: 24px 24px 48px;
  display: grid;
  gap: 18px;
}

.lead {
  margin: 0;
  font-size: 15px;
  color: var(--neutral-700, var(--ink-2));
}

.group {
  margin: 0;
  padding: 18px;
  border: 1px solid rgba(16, 24, 40, 0.08);
  border-radius: 14px;
  background: #fff;
  display: grid;
  gap: 14px;
  min-width: 0;
}

.group-title {
  padding: 0 4px;
  font-size: 13px;
  font-weight: 700;
  color: var(--neutral-700, var(--ink-2));
}

.row {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 12px;
}

.field {
  display: grid;
  gap: 6px;
  min-width: 0;
}

.field label {
  font-size: 13px;
  font-weight: 600;
  color: var(--neutral-700, var(--ink-2));
}

.input {
  width: 100%;
  min-height: 44px;
  border: 1.5px solid var(--neutral-300, var(--line-2));
  border-radius: 10px;
  padding: 10px 12px;
  font: inherit;
  /* Below 16px an iPhone zooms into the field. */
  font-size: 16px;
  background: #fff;
  color: var(--neutral-900, var(--ink));
}

.input:focus-visible {
  outline: 3px solid var(--brand-gold, #c4956a);
  outline-offset: 1px;
}

.input[aria-invalid='true'] {
  border-color: #b42318;
}

.chosen {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 8px 12px 8px 8px;
  border: 1px solid rgba(16, 24, 40, 0.08);
  border-radius: 14px;
  background: #fff;
}

.chosen__img {
  width: 42px;
  height: 56px;
  border-radius: 8px;
  object-fit: cover;
  flex-shrink: 0;
}

.chosen__name {
  flex: 1;
  min-width: 0;
  margin: 0;
  font-size: 14px;
  font-weight: 600;
  overflow-wrap: anywhere;
  color: var(--neutral-900, var(--ink));
}

.chosen__change,
.tz-change {
  display: inline-flex;
  align-items: center;
  min-height: 44px;
  padding: 0;
  border: none;
  background: none;
  font: inherit;
  font-size: 14px;
  font-weight: 600;
  color: var(--brand-main, #334338);
  text-decoration: underline;
  text-underline-offset: 3px;
  cursor: pointer;
}

.as-shown,
.tz-line {
  margin: 0;
  font-size: 14px;
  color: var(--neutral-700, var(--ink-2));
}

.tz-line {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 0 6px;
}

.hint {
  margin: 0;
  font-size: 12px;
  color: var(--neutral-500, var(--ink-3));
}

.error {
  margin: 0;
  font-size: 12px;
  color: #b42318;
}

.device-note {
  margin: 0;
  padding: 10px 12px;
  border-radius: 10px;
  background: #f0f9ff;
  border: 1px solid #b9e6fe;
  font-size: 13px;
  color: #026aa2;
}

.actions {
  display: flex;
  justify-content: flex-end;
}

.action-btn {
  min-height: 48px;
  padding: 12px 36px;
  border: none;
  border-radius: 12px;
  background: var(--brand-main, #334338);
  color: var(--on-ivy);
  font: inherit;
  font-size: 15px;
  font-weight: 600;
  cursor: pointer;
}

.action-btn:focus-visible,
.chosen__change:focus-visible,
.tz-change:focus-visible,
.back-btn:focus-visible {
  outline: 3px solid var(--brand-gold, #c4956a);
  outline-offset: 2px;
}

@media (max-width: 640px) {
  .header-inner,
  .header-steps,
  .content {
    padding-left: 16px;
    padding-right: 16px;
  }

  .row {
    grid-template-columns: 1fr;
  }

  .action-btn {
    width: 100%;
  }
}
</style>
