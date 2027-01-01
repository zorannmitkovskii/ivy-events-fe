<template>
  <div class="rsvp-form" :style="cssVars">
    <h2 class="rsvp-title">{{ title }}</h2>
    <p v-if="subtitle" class="rsvp-subtitle">{{ subtitle }}</p>
    <p v-if="alreadyAnswered" class="rsvp-subtitle" data-testid="rsvp-already">{{ t('invitation.alreadyAnswered') }}</p>

    <p v-if="notice" class="submit-message submit-message--closed" :data-testid="eventInactive ? 'rsvp-closed' : 'rsvp-notice'" role="status">{{ notice }}</p>

    <form class="form" novalidate @submit.prevent="onSubmit">
      <!-- Attendance first (TD-07 §11.6): a guest who declines answers with
           one click and never walks through the food questions. -->
      <div class="field-group" data-testid="rsvp-attendance">
        <label class="field-label">{{ attendanceLabel }}</label>
        <div class="attendance-row">
          <label class="radio-card" :class="{ 'radio-card--selected': attendance === 'accept' }">
            <input v-model="attendance" type="radio" value="accept" class="sr-only" />
            <span>{{ acceptLabel }}</span>
          </label>
          <label class="radio-card radio-card--decline" :class="{ 'radio-card--selected-decline': attendance === 'decline' }">
            <input v-model="attendance" type="radio" value="decline" class="sr-only" />
            <span>{{ declineLabel }}</span>
          </label>
        </div>
        <p v-if="missing.attendance" class="field-missing" role="alert" data-testid="rsvp-missing-attendance">{{ t('invitation.rsvpPickAnswer') }}</p>
      </div>

      <!-- Guest entries: after the answer. A decline asks only who it is from. -->
      <div v-if="attendance" class="guests-block">
        <div
          v-for="(guest, idx) in askedGuests"
          :key="idx"
          class="guest-card"
        >
          <div v-if="isPersonal || askedGuests.length > 1" class="guest-card-header">
            <span class="guest-card-title">
              <span class="guest-number">{{ idx + 1 }}</span>
              {{ guest.guestId ? guest.fullName : guestCardLabel(idx) }}
            </span>
            <button
              v-if="guests.length > 1 && !guest.guestId"
              type="button"
              class="remove-guest-btn"
              :aria-label="t('invitation.removeGuestN', { n: idx + 1 })"
              @click="removeGuest(idx)"
            >
              <svg width="16" height="16" viewBox="0 0 18 18" fill="none" aria-hidden="true">
                <path d="M4.5 4.5L13.5 13.5M13.5 4.5L4.5 13.5" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/>
              </svg>
            </button>
          </div>

          <div class="guest-card-body">
            <!-- On a family's own link each person answers for themselves. -->
            <label v-if="guest.guestId && isFamily && accepting" class="toggle-row" data-testid="rsvp-comes">
              <input type="checkbox" class="toggle-input" v-model="guest.attending" />
              <span class="toggle-switch" :class="{ 'toggle-switch--on': guest.attending }">
                <span class="toggle-thumb"></span>
              </span>
              <span class="toggle-label">{{ t('invitation.personComes') }}</span>
            </label>

            <div v-if="!guest.guestId" class="field-row">
              <label class="field-sublabel">{{ nameLabel }}</label>
              <input
                v-model="guest.fullName"
                type="text"
                class="field-input"
                :placeholder="namePlaceholder"
                :aria-invalid="idx === 0 && missing.name ? 'true' : undefined"
                @input="missing.name = false"
              />
              <p v-if="idx === 0 && missing.name" class="field-missing" role="alert" data-testid="rsvp-missing-name">{{ t('invitation.rsvpNameMissing') }}</p>
            </div>

            <label v-if="!guest.guestId && accepting" class="toggle-row">
              <input type="checkbox" class="toggle-input" v-model="guest.isChild" />
              <span class="toggle-switch" :class="{ 'toggle-switch--on': guest.isChild }">
                <span class="toggle-thumb"></span>
              </span>
              <span class="toggle-label">{{ childLabel }}</span>
            </label>

            <div v-if="accepting && asksMeals" class="field-row">
              <label class="field-sublabel">{{ t('invitation.dietaryPreference') }}</label>
              <select v-model="guest.dietary" class="field-input field-select">
                <option v-for="opt in resolvedDietaryOptions" :key="opt.value" :value="opt.value" :disabled="!opt.value">
                  {{ opt.label }}
                </option>
              </select>
            </div>

            <div v-if="accepting && asksMeals" class="field-row">
              <label class="field-sublabel">{{ t('invitation.allergiesLabel') }}</label>
              <input
                v-model="guest.allergies"
                type="text"
                class="field-input"
                :placeholder="t('invitation.allergiesPlaceholder')"
              />
            </div>
          </div>
        </div>

        <button
          v-if="canAddGuest && accepting"
          type="button"
          class="add-guest-btn"
          @click="addGuest"
        >
          <svg width="18" height="18" viewBox="0 0 18 18" fill="none" aria-hidden="true">
            <path d="M9 3.75V14.25M3.75 9H14.25" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/>
          </svg>
          {{ addGuestLabel }}
        </button>
      </div>

      <!-- Notification Type. Not asked on a personal link: the couple already
           reached this guest. -->
      <div v-if="!isPersonal && accepting && !phoneOnly" class="field-group">
        <label class="field-label">{{ resolvedNotificationLabel }}</label>
        <div class="attendance-row">
          <label class="radio-card" :class="{ 'radio-card--selected-accent': notificationType === 'email' }">
            <input v-model="notificationType" type="radio" value="email" class="sr-only" />
            <span>{{ resolvedEmailOptionLabel }}</span>
          </label>
          <label class="radio-card" :class="{ 'radio-card--selected-accent': notificationType === 'phone' }">
            <input v-model="notificationType" type="radio" value="phone" class="sr-only" />
            <span>{{ resolvedPhoneOptionLabel }}</span>
          </label>
        </div>
      </div>

      <!-- Contact Info -->
      <div v-if="accepting && notificationType === 'email'" class="field-group">
        <label class="field-label">{{ resolvedEmailLabel }}</label>
        <input v-model="contactEmail" type="email" class="field-input" :placeholder="emailPlaceholder || t('auth.fields.emailPlaceholder')" />
      </div>
      <div v-else-if="accepting && (notificationType === 'phone' || (phoneOnly && !isPersonal))" class="field-group">
        <label class="field-label">{{ resolvedPhoneLabel }}</label>
        <input v-model="contactPhone" type="tel" class="field-input" :placeholder="phonePlaceholder" />
      </div>

      <!-- The couple's own questions, once per reply -->
      <div v-for="question in (accepting ? questions : [])" :key="question.id" class="field-group" data-testid="rsvp-own-question">
        <label class="field-label" :for="`${uid}-${question.id}`">{{ question.text }}</label>
        <select v-if="question.options.length" :id="`${uid}-${question.id}`" v-model="answers[question.id]" class="field-input field-select">
          <option value="">{{ t('invitation.chooseAnswer') }}</option>
          <option v-for="option in question.options" :key="option" :value="option">{{ option }}</option>
        </select>
        <input v-else :id="`${uid}-${question.id}`" v-model="answers[question.id]" type="text" class="field-input" :maxlength="MAX_ANSWER_LENGTH" />
      </div>

      <!-- Message -->
      <div v-if="attendance" class="field-group">
        <label class="field-label">{{ messageLabel }}</label>
        <textarea
          v-model="message"
          rows="3"
          class="field-input field-textarea"
          :placeholder="messagePlaceholder"
        ></textarea>
      </div>

      <p v-if="submitMessage" class="submit-message" :class="{ 'submit-message--error': !isSuccess }">
        {{ submitMessage }}
      </p>

      <button
        type="submit"
        class="submit-btn"
        :disabled="isSubmitting || isSent || eventInactive"
      >
        <span v-if="isSubmitting" class="spinner"></span>
        {{ isSubmitting ? submittingLabel : submitLabel }}
      </button>
    </form>
  </div>
</template>

<script setup>
import { ref, computed, useId, watch } from 'vue';
import { useI18n } from 'vue-i18n';
import { carriedReply, typedReply } from '@/utils/replyDraft';
import { answersOf, askedQuestions, MAX_ANSWER_LENGTH } from '@/utils/guestQuestions';

const { t } = useI18n();

const props = defineProps({
  title: { type: String, default: 'RSVP' },
  subtitle: { type: String, default: '' },
  nameLabel: { type: String, default: 'Full Name' },
  namePlaceholder: { type: String, default: 'Enter full name' },
  addGuestLabel: { type: String, default: 'Add another guest' },
  guestLabel: { type: String, default: '' },
  childLabel: { type: String, default: 'Child' },
  attendanceLabel: { type: String, default: 'Will you be attending?' },
  acceptLabel: { type: String, default: 'Joyfully Accept' },
  declineLabel: { type: String, default: 'Regretfully Decline' },
  messageLabel: { type: String, default: 'Message for the Couple' },
  messagePlaceholder: { type: String, default: 'Song requests, dietary restrictions, or just love!' },
  submitLabel: { type: String, default: 'Send RSVP' },
  submittingLabel: { type: String, default: 'Sending...' },
  maxGuests: { type: Number, default: 5 },
  accentColor: { type: String, default: '#FFD1BA' },
  acceptColor: { type: String, default: '#BAFFC9' },
  declineColor: { type: String, default: '#FFD1BA' },
  buttonBg: { type: String, default: '#333' },
  buttonText: { type: String, default: '#fff' },
  headingFont: { type: String, default: 'inherit' },
  bodyFont: { type: String, default: 'inherit' },
  borderRadius: { type: String, default: '12px' },
  notificationLabel: { type: String, default: '' },
  emailOptionLabel: { type: String, default: '' },
  phoneOptionLabel: { type: String, default: '' },
  emailLabel: { type: String, default: '' },
  // Empty means the page's own language (it used to be English on every page).
  emailPlaceholder: { type: String, default: '' },
  phoneLabel: { type: String, default: '' },
  phonePlaceholder: { type: String, default: '+389 7X XXX XXX' },
  /** Whether the form asks for meals and allergies: the event's package decides. */
  asksMeals: { type: Boolean, default: true },
  dietaryLabel: { type: String, default: '' },
  dietaryOptions: { type: Array, default: null },
  /** No reply is taken; `notice` says why, before the guest fills anything in. */
  eventInactive: { type: Boolean, default: false },
  notice: { type: String, default: '' },
  /**
   * How the couple wants to reach their guests. Only `phone` narrows the form:
   * `email` is also what every invitation was saved with without being asked,
   * so with it the guest still picks (buildEventFullPayload).
   */
  contactMethod: { type: String, default: '' },
  /** The people on the guest's own link: `{ guestId, name, status, dietary, allergies }`. */
  invitedPeople: { type: Array, default: () => [] },
  /** The couple's own questions: `{ id, text, options }`. */
  customQuestions: { type: Array, default: () => [] },
  /** What the guest on this link answered to them before: `{ id, answer }`. */
  previousAnswers: { type: Array, default: () => [] },
  /**
   * Sends the reply; resolves once it is stored. Awaited, so the guest sees
   * "received" only when it was — an emitted event cannot be awaited, and the
   * form used to thank the guest even when the request failed.
   */
  send: { type: Function, required: true },
  /** The guest's own invitation: what they typed survives a change of language. */
  replyKey: { type: String, default: '' },
});

let carried = carriedReply(props.replyKey);
const carriedAnswers = carried?.answers || {};

const guests = ref([{ fullName: '', isChild: false, dietary: '', allergies: '' }]);
const notificationType = ref('');
const contactEmail = ref('');
const contactPhone = ref('');
const attendance = ref('');
const message = ref('');
const uid = useId();
const questions = computed(() => askedQuestions(props.customQuestions));
/** Question id → answer; '' is the select's "choose". */
const answers = ref({});
watch([questions, () => props.previousAnswers], () => {
  answers.value = Object.fromEntries(questions.value.map(({ id }) =>
    [id, answers.value[id] || carriedAnswers[id] || props.previousAnswers.find((each) => each.id === id)?.answer || '']));
}, { immediate: true });
const isSubmitting = ref(false);
const submitMessage = ref('');
const isSuccess = ref(false);
// The reply is stored and nothing was changed since: a second press would only
// add the same people again.
const isSent = ref(false);
// What a "Send" on an incomplete form points at, instead of a grey button.
const missing = ref({ attendance: false, name: false });
// The rest of the form (companions, child, food, contact) is for those who come.
const accepting = computed(() => attendance.value === 'accept');
watch(attendance, () => { missing.value.attendance = false; });

const phoneOnly = computed(() => props.contactMethod === 'phone');
const sentPhone = computed(() => notificationType.value === 'phone' || (phoneOnly.value && !!contactPhone.value.trim()));

const cssVars = computed(() => ({
  '--rsvp-accent': props.accentColor,
  '--rsvp-accept': props.acceptColor,
  '--rsvp-decline': props.declineColor,
  '--rsvp-btn-bg': props.buttonBg,
  '--rsvp-btn-text': props.buttonText,
  '--rsvp-heading-font': props.headingFont,
  '--rsvp-body-font': props.bodyFont,
  '--rsvp-radius': props.borderRadius,
}));

/* i18n fallbacks for props that may be empty */
const resolvedNotificationLabel = computed(() => props.notificationLabel || t('invitation.howToContact'));
const resolvedEmailOptionLabel = computed(() => props.emailOptionLabel || t('invitation.email'));
const resolvedPhoneOptionLabel = computed(() => props.phoneOptionLabel || t('invitation.phoneContact'));
const resolvedEmailLabel = computed(() => props.emailLabel || t('invitation.emailAddress'));
const resolvedPhoneLabel = computed(() => props.phoneLabel || t('invitation.phoneNumber'));
const resolvedDietaryOptions = computed(() => props.dietaryOptions || [
  { value: '', label: t('invitation.selectDietary') },
  { value: 'no_restrictions', label: t('invitation.noRestrictions') },
  { value: 'vegetarian', label: t('invitation.vegetarian') },
  { value: 'vegan', label: t('invitation.vegan') },
  { value: 'chicken', label: t('invitation.chicken') },
  { value: 'fish', label: t('invitation.fish') },
  { value: 'gluten_free', label: t('invitation.glutenFree') },
  { value: 'other', label: t('invitation.otherDietary') },
]);

/** The server takes this many people who are not on the list yet. */
const MAX_COMPANIONS = 5;

const isPersonal = computed(() => props.invitedPeople.length > 0);
const isFamily = computed(() => props.invitedPeople.length > 1);
const alreadyAnswered = computed(() =>
  props.invitedPeople.some(p => p.status === 'CONFIRMED' || p.status === 'DECLINED'));
const canAddGuest = computed(() => {
  const companions = guests.value.length - props.invitedPeople.length;
  return isPersonal.value ? companions < MAX_COMPANIONS : guests.value.length < props.maxGuests;
});

// On a decline: the people on the link, or the one who answers.
const askedGuests = computed(() =>
  (accepting.value ? guests.value : guests.value.filter((g, i) => g.guestId || i === 0)));

// The names are known, so the guest only answers.
watch(() => props.invitedPeople, (people) => {
  if (!people.length) return;
  guests.value = people.map(p => ({
    guestId: p.guestId,
    fullName: p.name,
    isChild: !!p.child,
    dietary: (p.dietary || '').toLowerCase(),
    allergies: p.allergies || '',
    attending: p.status !== 'DECLINED',
  }));
  if (people.some(p => p.status === 'CONFIRMED')) attendance.value = 'accept';
  else if (people.every(p => p.status === 'DECLINED')) attendance.value = 'decline';
  putBack();
}, { immediate: true });

/** After the names on the guest's own link are read, or they would overwrite it. */
function putBack() {
  if (!carried || carried.guests.some(g => g.guestId) !== props.invitedPeople.length > 0) return;
  guests.value = carried.guests;
  attendance.value = carried.attendance;
  notificationType.value = carried.notificationType;
  contactEmail.value = carried.contactEmail;
  contactPhone.value = carried.contactPhone;
  message.value = carried.message;
  carried = null;
}
putBack();

// Somebody who declined and changes their mind: "accept" means they come.
watch(attendance, (answer) => {
  if (answer !== 'accept' || guests.value.some(g => g.guestId && g.attending)) return;
  guests.value.forEach(g => { if (g.guestId) g.attending = true; });
});

watch([guests, attendance, notificationType, contactEmail, contactPhone, message, answers], () => {
  isSent.value = false;
  typedReply(props.replyKey, {
    guests: guests.value, attendance: attendance.value, notificationType: notificationType.value,
    contactEmail: contactEmail.value, contactPhone: contactPhone.value, message: message.value, answers: answers.value,
  });
}, { deep: true });

function addGuest() {
  if (canAddGuest.value) {
    guests.value.push({ fullName: '', isChild: false, dietary: '', allergies: '' });
  }
}

function guestCardLabel(idx) {
  const base = props.guestLabel || t('invitation.guestName');
  return `${base} ${idx + 1}`;
}

function removeGuest(idx) {
  guests.value.splice(idx, 1);
}

async function onSubmit() {
  // Enter pressed twice, or a second tap before the button is redrawn.
  if (isSubmitting.value || isSent.value) return;
  // The name is asked after the answer, so it is not missing before it.
  missing.value = { attendance: !attendance.value, name: !!attendance.value && !guests.value[0]?.fullName?.trim() };
  if (missing.value.attendance || missing.value.name) return;

  isSubmitting.value = true;
  submitMessage.value = '';

  const payload = {
    // A decline is about the people on the link (or the one who answers),
    // not the companions they might have brought.
    guests: guests.value.filter(g => g.fullName.trim() && (accepting.value || g.guestId || g === guests.value[0])).map(g => ({
      ...(g.guestId ? { guestId: g.guestId, attending: attendance.value === 'accept' && g.attending } : {}),
      fullName: g.fullName.trim(),
      // Hidden on a decline, so not sent either.
      isChild: accepting.value && !!g.isChild,
      dietary: accepting.value ? g.dietary || '' : '',
      allergies: accepting.value ? g.allergies?.trim() || '' : '',
    })),
    notificationType: !accepting.value ? '' : sentPhone.value ? 'phone' : notificationType.value,
    email: accepting.value && notificationType.value === 'email' ? contactEmail.value.trim() : '',
    phone: accepting.value && sentPhone.value ? contactPhone.value.trim() : '',
    attendance: attendance.value,
    message: message.value.trim(),
    answers: accepting.value ? answersOf(questions.value, answers.value) : [],
  };

  try {
    await props.send(payload);
    isSuccess.value = true;
    typedReply(props.replyKey, null);
    isSent.value = true;
    submitMessage.value = t('invitation.rsvpSuccess');
  } catch (e) {
    // The answers stay in the form, so trying again is one click.
    isSuccess.value = false;
    const status = e?.status ?? e?.response?.status;
    // 422: the invitation does not take replies (not bought) — not a
    // connection problem, and trying again would not help.
    const seats = e?.validationErrors?.seats;
    submitMessage.value = seats != null ? t('rsvpPage.full', { count: seats }) : t(status === 429 ? 'invitation.rsvpTooMany'
      : status === 422 ? 'invitation.rsvpClosed'
      : isPersonal.value && status === 403 ? 'invitation.linkRefused' : 'invitation.rsvpError');
  } finally {
    isSubmitting.value = false;
  }
}
</script>

<style scoped>
.rsvp-form {
  width: 100%;
}

.rsvp-title {
  font-family: var(--rsvp-heading-font);
  font-size: 32px;
  font-weight: 600;
  color: var(--theme-text, #333);
  text-align: center;
  margin: 0 0 4px;
}

.rsvp-subtitle {
  text-align: center;
  color: var(--theme-text-muted, #888);
  font-family: var(--rsvp-body-font);
  font-size: 15px;
  margin: 0 0 28px;
}

.form {
  display: flex;
  flex-direction: column;
  gap: 20px;
}

.field-label {
  display: block;
  font-family: var(--rsvp-body-font);
  font-size: 13px;
  font-weight: 700;
  color: var(--theme-text, #555);
  margin-bottom: 6px;
}

.field-input {
  width: 100%;
  padding: 12px 16px;
  border-radius: var(--rsvp-radius);
  background: var(--item-bg, #fafafa);
  border: 2px solid var(--border-color, #e5e5e5);
  font-family: var(--rsvp-body-font);
  /* 16px: a smaller field makes iPhones zoom into the form. */
  font-size: 16px;
  color: var(--theme-text, #333);
  transition: border-color 0.2s ease;
  box-sizing: border-box;
}

.field-input:focus {
  outline: none;
  border-color: var(--rsvp-accent);
}

.field-input::placeholder {
  color: var(--theme-text-muted, #bbb);
}

.field-textarea {
  resize: vertical;
  min-height: 80px;
}

/* Guest cards */
.guests-block {
  display: flex;
  flex-direction: column;
  gap: 20px;
}

/* The form has one frame, the invitation's own card: the people in it are
   parted by a line. */
.guest-card + .guest-card {
  padding-top: 16px;
  border-top: 1px solid var(--border-color, #e5e5e5);
}

.guest-card-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  min-height: 44px;
}

.guest-card-title {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  font-family: var(--rsvp-heading-font);
  font-size: 14px;
  font-weight: 700;
  color: var(--theme-text, #333);
  letter-spacing: 0.02em;
}

.guest-number {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 22px;
  height: 22px;
  border-radius: 50%;
  background: var(--rsvp-accent);
  color: var(--theme-text, #333);
  font-size: 12px;
  font-weight: 700;
  font-family: var(--rsvp-heading-font);
}

.guest-card-body {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.field-row {
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.field-sublabel {
  font-family: var(--rsvp-body-font);
  font-size: 12px;
  font-weight: 600;
  color: var(--theme-text-muted, #777);
  letter-spacing: 0.02em;
}

/* Toggle switch for "child" checkbox */
.toggle-row {
  display: inline-flex;
  align-items: center;
  gap: 10px;
  cursor: pointer;
  font-family: var(--rsvp-body-font);
  font-size: 13px;
  color: var(--theme-text, #444);
  padding: 4px 2px;
  user-select: none;
}

.toggle-input {
  position: absolute;
  opacity: 0;
  pointer-events: none;
  width: 0;
  height: 0;
}

.toggle-switch {
  position: relative;
  display: inline-block;
  width: 34px;
  height: 20px;
  background: #d6d6d6;
  border-radius: 999px;
  transition: background 0.2s ease;
  flex-shrink: 0;
}

.toggle-thumb {
  position: absolute;
  top: 2px;
  left: 2px;
  width: 16px;
  height: 16px;
  background: #fff;
  border-radius: 50%;
  box-shadow: 0 1px 3px rgba(0, 0, 0, 0.2);
  transition: transform 0.2s ease;
}

.toggle-switch--on {
  background: var(--rsvp-accent);
}

.toggle-switch--on .toggle-thumb {
  transform: translateX(14px);
}

.toggle-input:focus-visible + .toggle-switch {
  box-shadow: 0 0 0 3px color-mix(in srgb, var(--rsvp-accent) 35%, transparent);
}

.toggle-label {
  font-weight: 500;
}

.remove-guest-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 44px;
  height: 44px;
  border-radius: 50%;
  border: none;
  background: transparent;
  color: var(--theme-text-muted, #999);
  cursor: pointer;
  flex-shrink: 0;
  transition: background 0.15s ease, color 0.15s ease;
}

.remove-guest-btn:hover {
  background: #fee;
  color: #c44;
}

.add-guest-btn {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  min-height: 44px;
  padding: 8px 16px;
  border: 2px dashed #ddd;
  border-radius: var(--rsvp-radius);
  background: transparent;
  font-family: var(--rsvp-body-font);
  font-size: 14px;
  font-weight: 600;
  color: var(--theme-text-muted, #888);
  cursor: pointer;
  transition: border-color 0.2s ease, color 0.2s ease;
}

.add-guest-btn:hover {
  border-color: var(--rsvp-accent);
  color: var(--theme-text, #555);
}

/* Attendance radios */
.field-group {
  display: flex;
  flex-direction: column;
}

.attendance-row {
  display: flex;
  gap: 12px;
}

.radio-card {
  flex: 1;
  cursor: pointer;
}

.radio-card span {
  display: grid;
  place-items: center;
  height: 100%;
  min-height: 48px;
  box-sizing: border-box;
  text-align: center;
  padding: 10px 12px;
  border-radius: var(--rsvp-radius);
  border: 2px solid var(--border-color, #e5e5e5);
  color: var(--theme-text-muted, #888);
  font-family: var(--rsvp-body-font);
  font-size: 14px;
  font-weight: 600;
  transition: all 0.2s ease;
}

.radio-card input:focus-visible + span {
  outline: 3px solid var(--rsvp-accent);
  outline-offset: 2px;
}

.radio-card:hover span {
  border-color: #ccc;
}

.radio-card--selected span {
  border-color: var(--rsvp-accept);
  background: color-mix(in srgb, var(--rsvp-accept) 20%, transparent);
  color: var(--theme-text, #333);
}

.radio-card--selected-decline span {
  border-color: var(--rsvp-decline);
  background: color-mix(in srgb, var(--rsvp-decline) 20%, transparent);
  color: var(--theme-text, #333);
}

.radio-card--selected-accent span {
  border-color: var(--rsvp-accent);
  background: color-mix(in srgb, var(--rsvp-accent) 20%, transparent);
  color: var(--theme-text, #333);
}

/* Select dropdown */
.field-select {
  appearance: none;
  -webkit-appearance: none;
  background-image: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='16' height='16' viewBox='0 0 24 24' fill='none' stroke='%23999' stroke-width='2' stroke-linecap='round' stroke-linejoin='round'%3E%3Cpath d='M6 9l6 6 6-6'/%3E%3C/svg%3E");
  background-repeat: no-repeat;
  background-position: right 12px center;
  padding-right: 40px;
  cursor: pointer;
}

/* Submit */
.submit-btn {
  width: 100%;
  min-height: 48px;
  padding: 14px 16px;
  border: none;
  border-radius: var(--rsvp-radius);
  background: var(--rsvp-btn-bg);
  color: var(--rsvp-btn-text);
  font-family: var(--rsvp-heading-font);
  font-size: 18px;
  font-weight: 600;
  cursor: pointer;
  transition: transform 0.2s ease, box-shadow 0.2s ease, opacity 0.2s ease;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
}

.submit-btn:hover:not(:disabled) {
  transform: translateY(-2px);
  box-shadow: 0 6px 20px rgba(0, 0, 0, 0.15);
}

.submit-btn:disabled {
  opacity: 0.5;
  cursor: not-allowed;
}

.spinner {
  width: 16px;
  height: 16px;
  border: 2px solid currentColor;
  border-right-color: transparent;
  border-radius: 50%;
  display: inline-block;
  animation: spin 0.6s linear infinite;
}

@keyframes spin {
  to { transform: rotate(360deg); }
}

.submit-message {
  text-align: center;
  padding: 10px 12px;
  border-radius: var(--rsvp-radius);
  font-size: 14px;
  background: #e8f5e9;
  color: #2e7d32;
}

.submit-message--closed {
  color: inherit;
  opacity: 0.85;
}

.submit-message--error {
  background: #fce4ec;
  color: #c62828;
}

.field-missing {
  margin: 6px 0 0;
  font-size: 13px;
  color: #b42318;
}

.sr-only {
  position: absolute;
  width: 1px;
  height: 1px;
  padding: 0;
  margin: -1px;
  overflow: hidden;
  clip: rect(0, 0, 0, 0);
  white-space: nowrap;
  border: 0;
}
</style>
