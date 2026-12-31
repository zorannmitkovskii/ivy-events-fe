<template>
  <BaseModal :open="open" :title="t('editSection.rsvp')" @close="emit('close')">
    <div class="rsvp-modal">
      <!-- INV-602: a reply form switched off (saved that way) — guests cannot
           answer; the way to switch it back on is here, where the preview's
           note leads. -->
      <SectionStateNotice v-if="hidden" kind="rsvp" state="hidden" @show="emit('show')" />
      <!--
        INV-401: what guests see in the RSVP section. The message is the one
        the invitation shows above the form (same source as the preview), so it
        changes as the deadline or the event date changes.
      -->
      <FieldGuide
        :id="guideId"
        section
        :guests="t('editSection.guide.rsvp.guests')"
        :example="guestMessage"
        :example-label="t('editSection.guide.rsvp.messageLabel')"
      >
        <p v-if="!guestMessage" class="rsvp-guide-empty" data-testid="rsvp-guide-empty">{{ t('editSection.guide.rsvp.noMessage') }}</p>
      </FieldGuide>

      <!-- Until when guests answer -->
      <div class="field" data-rsvp-field="deadline">
        <label class="field-label" :for="ids.deadline">{{ t('editSection.rsvpDeadline') }}</label>
        <DateInput
          :input-id="ids.deadline"
          :described-by="deadlineDescribedBy"
          :invalid="!!deadlineProblem"
          input-class="field-input" :model-value="localDeadline" @update:model-value="localDeadline = $event; emitChange()" />
        <p v-if="!localDeadline" :id="ids.deadlineHint" class="deadline-hint" data-testid="rsvp-deadline-default">{{ deadlineHint }}</p>
        <p v-if="deadlineProblem" :id="ids.deadlineError" class="deadline-warning" role="alert" data-testid="rsvp-deadline-warning">
          <span aria-hidden="true">! </span>{{ t('editSection.rsvpDeadlineProblem.' + deadlineProblem, { timezone: eventTimezone }) }}
        </p>
      </div>

      <!-- How many people one reply may bring (RsvpForm, runtime/pokana.js) -->
      <div class="field">
        <span :id="ids.maxGuests" class="field-label">{{ t('editSection.maxGuests') }}</span>
        <div class="stepper" role="group" :aria-labelledby="ids.maxGuests">
          <button type="button" class="stepper-btn" :aria-label="t('editSection.a11y.decrease', { label: t('editSection.maxGuests') })" :disabled="localMaxGuests <= 1" @click="localMaxGuests--; emitChange()">-</button>
          <span class="stepper-value" aria-live="polite" data-testid="rsvp-max-guests">{{ localMaxGuests }}</span>
          <button type="button" class="stepper-btn" :aria-label="t('editSection.a11y.increase', { label: t('editSection.maxGuests') })" :disabled="localMaxGuests >= 10" @click="localMaxGuests++; emitChange()">+</button>
        </div>
        <p class="deadline-hint">{{ t('editSection.maxGuestsHint') }}</p>
      </div>

      <!-- Contact Method -->
      <div class="field">
        <span :id="ids.contact" class="field-label">{{ t('editSection.contactMethod') }}</span>
        <!-- INV-503: the chosen option is pressed and ticked, not only darker -->
        <div class="chip-row" role="group" :aria-labelledby="ids.contact">
          <button
            v-for="m in CONTACT_METHODS"
            :key="m.key"
            type="button"
            class="chip"
            :class="{ 'chip--active': localContactMethod === m.key }"
            :aria-pressed="localContactMethod === m.key ? 'true' : 'false'"
            @click="localContactMethod = m.key; emitChange()"
          ><span v-if="localContactMethod === m.key" aria-hidden="true">✓ </span>{{ t('editSection.' + m.key + 'Option') }}</button>
        </div>
      </div>

      <RsvpQuestionsField :model-value="localQuestions" @update:model-value="localQuestions = $event; emitChange()" />
    </div>

  </BaseModal>
</template>

<script setup>
import { ref, watch, computed, useId } from 'vue';
import { useI18n } from 'vue-i18n';
import BaseModal from '@/components/ui/BaseModal.vue';
import DateInput from '@/components/generic/DateInput.vue';
import FieldGuide from '@/components/invitations/shared/FieldGuide.vue';
import RsvpQuestionsField from '@/components/modals/RsvpQuestionsField.vue';
import SectionStateNotice from '@/components/invitations/shared/SectionStateNotice.vue';
import { DEFAULT_TIMEZONE, rsvpDeadlineProblem, rsvpReplyByDate } from '@/utils/eventBasics';
import { formatCalendarDate } from '@/utils/creationDraft';

const { t, locale } = useI18n();

// Labels are read in the template, so they follow a language change.
const CONTACT_METHODS = [{ key: 'email' }, { key: 'phone' }, { key: 'both' }];

const props = defineProps({
  open: { type: Boolean, default: false },
  liveEdit: { type: Boolean, default: false },
  rsvpDeadline: { type: String, default: '' },
  maxGuests: { type: Number, default: 5 },
  contactMethod: { type: String, default: 'email' },
  /** The couple's own questions (utils/guestQuestions). */
  customQuestions: { type: Array, default: () => [] },
  // INV-104: the deadline is the end of that day where the event is, checked
  // in the event's zone — not the browser's.
  eventDateTime: { type: String, default: '' },
  eventTimezone: { type: String, default: DEFAULT_TIMEZONE },
  // INV-401: the line the guests read above the form, as the preview shows it.
  guestMessage: { type: String, default: '' },
  // INV-602: the RSVP section is hidden on the invitation.
  hidden: { type: Boolean, default: false },
});

const guideId = `${useId()}-rsvp-guide`;
const uid = useId();
const ids = {
  deadline: `${uid}-deadline`,
  deadlineHint: `${uid}-deadline-hint`,
  deadlineError: `${uid}-deadline-error`,
  maxGuests: `${uid}-max-guests`,
  contact: `${uid}-contact`,
};

const emit = defineEmits(['close', 'change', 'show']);

const localDeadline = ref(props.rsvpDeadline);
const localMaxGuests = ref(props.maxGuests);
const localContactMethod = ref(props.contactMethod);
const localQuestions = ref(props.customQuestions);

watch(() => props.open, (v) => {
  if (v) {
    localDeadline.value = props.rsvpDeadline;
    localMaxGuests.value = props.maxGuests;
    localContactMethod.value = props.contactMethod;
    localQuestions.value = props.customQuestions;
  }
}, { immediate: true });

// INV-801: the settings changed from outside while the panel is open (undo /
// redo) — the fields show them. Nothing is emitted: they are not a new change.
watch(() => props.rsvpDeadline, (v) => { localDeadline.value = v; });
watch(() => props.maxGuests, (v) => { localMaxGuests.value = v; });
watch(() => props.contactMethod, (v) => { localContactMethod.value = v; });
watch(() => props.customQuestions, (v) => { localQuestions.value = v; });

// Left empty, the invitation still names a day: 14 days before the event.
const deadlineHint = computed(() => {
  const day = rsvpReplyByDate('', props.eventDateTime);
  return day
    ? t('editSection.rsvpDeadlineDefault', { date: formatCalendarDate(day, locale.value) })
    : t('editSection.guide.rsvp.deadlineDefault');
});

const deadlineProblem = computed(() => {
  const wall = props.eventDateTime || '';
  return rsvpDeadlineProblem(
    localDeadline.value,
    /^\d{4}-\d{2}-\d{2}/.test(wall) ? wall.slice(0, 10) : '',
    /T(\d{2}:\d{2})/.exec(wall)?.[1] || '',
    props.eventTimezone,
  );
});

// INV-503: the deadline field is read with its default note and its problem.
const deadlineDescribedBy = computed(() => [
  !localDeadline.value && ids.deadlineHint,
  deadlineProblem.value && ids.deadlineError,
].filter(Boolean).join(' '));

function getPayload() {
  return {
    deadline: localDeadline.value,
    maxGuests: localMaxGuests.value,
    contactMethod: localContactMethod.value,
    customQuestions: localQuestions.value,
  };
}

function emitChange() {
  if (props.liveEdit) {
    emit('change', getPayload());
  }
}
</script>

<style scoped>
.rsvp-modal {
  display: flex;
  flex-direction: column;
  gap: 20px;
}

/* One column, the label above its control: read whole at any width. */
.field {
  display: flex;
  flex-direction: column;
  align-items: stretch;
  gap: 8px;
}

.field-label {
  font-size: 14px;
  font-weight: 600;
  color: var(--ink-2);
}

.field :deep(.field-input) {
  box-sizing: border-box;
  width: 100%;
  min-height: 44px;
  padding: 10px 12px;
  border: 1px solid var(--line-2);
  border-radius: 8px;
  font-size: 16px;
  color: var(--ink);
  font-family: inherit;
}

.field :deep(.field-input:focus) {
  outline: none;
  border-color: var(--ink-3);
}

.deadline-hint {
  margin: 0;
  font-size: 13px;
  line-height: 1.4;
  color: var(--neutral-600, var(--ink-3));
}

.deadline-warning {
  margin: 0;
  font-size: 13px;
  color: #b42318;
}

.rsvp-guide-empty {
  margin: 0;
}

.stepper {
  align-self: flex-start;
  display: flex;
  align-items: center;
  background: var(--sunken);
  border-radius: 8px;
  padding: 2px;
}

.stepper-btn {
  width: 44px;
  height: 44px;
  border-radius: 6px;
  border: none;
  background: transparent;
  font-size: 18px;
  font-weight: 600;
  color: var(--ink-2);
  cursor: pointer;
}

.stepper-btn:hover:not(:disabled) {
  background: var(--line);
}

.stepper-btn:disabled {
  opacity: 0.3;
  cursor: not-allowed;
}

.stepper-value {
  min-width: 36px;
  font-size: 16px;
  font-weight: 700;
  color: var(--ink);
  text-align: center;
}

.chip-row {
  display: flex;
  gap: 8px;
  flex-wrap: wrap;
}

.chip {
  min-height: 44px;
  padding: 6px 16px;
  border: 2px solid var(--line);
  border-radius: 8px;
  background: var(--card);
  font-size: 14px;
  font-weight: 500;
  color: var(--ink-2);
  cursor: pointer;
  font-family: inherit;
}

.chip:hover {
  border-color: var(--ink-4);
}

.chip--active {
  border-color: var(--ink);
  background: var(--sunken);
  font-weight: 600;
}

.chip:focus-visible,
.stepper-btn:focus-visible,
.field :deep(.field-input:focus-visible) {
  outline: 3px solid var(--moss, #5e7f58);
  outline-offset: 2px;
}
</style>
