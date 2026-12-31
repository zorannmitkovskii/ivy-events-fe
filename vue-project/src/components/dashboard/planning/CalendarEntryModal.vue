<template>
  <BaseModal :open="open" :title="t(entry?.id ? 'eventCalendar.edit' : 'eventCalendar.add')" @close="emit('close')">
    <form :id="formId" class="form" @submit.prevent="submit">
      <div class="kinds" role="group" :aria-label="t('eventCalendar.kind')">
        <button
          v-for="kind in KINDS"
          :key="kind"
          type="button"
          :class="{ on: form.kind === kind }"
          :aria-pressed="form.kind === kind"
          @click="form.kind = kind"
        >{{ t(`eventCalendar.kinds.${kind}`) }}</button>
      </div>

      <label class="field">
        <span>{{ t('eventCalendar.name') }} *</span>
        <input v-model="form.title" class="input" maxlength="200" data-testid="entry-title" :placeholder="t(`eventCalendar.namePh.${form.kind}`)" />
      </label>

      <div class="two">
        <div class="field">
          <label :for="dayId">{{ t('eventCalendar.day') }} *</label>
          <DateInput v-model="form.day" :input-id="dayId" />
        </div>
        <label class="field">
          <span>{{ t('eventCalendar.time') }}</span>
          <input v-model="form.time" class="input" type="time" data-testid="entry-time" />
        </label>
      </div>

      <div v-if="form.kind === 'MEETING' && form.time" class="two">
        <label class="field">
          <span>{{ t('eventCalendar.until') }}</span>
          <input v-model="form.until" class="input" type="time" data-testid="entry-until" />
        </label>
        <label v-if="agency" class="field">
          <span>{{ t('eventCalendar.prep') }}</span>
          <select v-model.number="form.prepMinutes" class="input" data-testid="entry-prep">
            <option v-for="minutes in prepChoices" :key="minutes" :value="minutes">{{ minutes ? t('eventCalendar.minutes', { n: minutes }) : t('eventCalendar.noPrep') }}</option>
          </select>
        </label>
      </div>

      <label v-if="agency && form.kind === 'MEETING'" class="field">
        <span>{{ t('eventCalendar.organizer') }}</span>
        <select v-model="form.organizerId" class="input" data-testid="entry-organizer">
          <option value="">{{ t('eventCalendar.lead') }}</option>
          <option v-for="person in people" :key="person.id" :value="person.id">{{ person.name }}</option>
        </select>
      </label>

      <label v-if="form.kind === 'PAYMENT'" class="field">
        <span>{{ t('eventCalendar.amount', { currency }) }}</span>
        <input v-model="form.amount" class="input" type="number" min="0" step="0.01" max="9999999999" data-testid="entry-amount" />
      </label>
      <label v-else class="field">
        <span>{{ t('eventCalendar.place') }}</span>
        <input v-model="form.place" class="input" maxlength="200" />
      </label>

      <label class="field">
        <span>{{ t('eventCalendar.note') }}</span>
        <textarea v-model="form.note" class="input" rows="3" maxlength="1000" />
      </label>

      <OverlapNotice v-model="form.overlapReason" :clashes="clashes" />
      <p v-if="missing" class="err" role="alert">{{ t('eventCalendar.missing') }}</p>
    </form>

    <template #footer>
      <ButtonMain v-if="entry?.id" class="delete" variant="danger" data-testid="entry-delete" @click="emit('remove', entry)">{{ t('common.delete') }}</ButtonMain>
      <ButtonMain variant="outline" @click="emit('close')">{{ t('common.cancel') }}</ButtonMain>
      <ButtonMain variant="main" type="submit" :form="formId" :disabled="saving">{{ t('common.save') }}</ButtonMain>
    </template>
  </BaseModal>
</template>

<script setup>
import { computed, reactive, ref, useId, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import BaseModal from '@/components/ui/BaseModal.vue'
import ButtonMain from '@/components/generic/ButtonMain.vue'
import OverlapNotice from '@/components/agency/OverlapNotice.vue'
import DateInput from '@/components/generic/DateInput.vue'

const props = defineProps({
  open: { type: Boolean, default: false },
  /** The entry to change, or `{ day }` for a new one on that day. */
  entry: { type: Object, default: null },
  currency: { type: String, default: 'MKD' },
  saving: { type: Boolean, default: false },
  /** Opened by the agency's staff: they say who holds a meeting and are told what it overlaps (AG-60). */
  agency: { type: Boolean, default: false },
  /** Who of the agency works on the event: `{ id, name }`. */
  people: { type: Array, default: () => [] },
  clashes: { type: Array, default: () => [] },
})
const emit = defineEmits(['close', 'submit', 'remove'])

const KINDS = ['MEETING', 'PAYMENT']
const PREP = [0, 15, 30, 60, 90, 120]
const { t } = useI18n()
const formId = useId()
const dayId = useId()
const missing = ref(false)
const form = reactive({})
const prepChoices = computed(() => (PREP.includes(form.prepMinutes) ? PREP : [...PREP, form.prepMinutes].sort((a, b) => a - b)))

watch(() => props.open, (open) => {
  if (!open) return
  missing.value = false
  const from = props.entry || {}
  Object.assign(form, {
    kind: from.kind || 'MEETING',
    title: from.title || '',
    day: from.day || '',
    time: (from.time || '').slice(0, 5),
    until: (from.until || '').slice(0, 5),
    prepMinutes: from.prepMinutes ?? 0,
    organizerId: from.organizerId || '',
    overlapReason: '',
    place: from.place || '',
    amount: from.amount ?? '',
    note: from.note || '',
  })
}, { immediate: true })

function submit() {
  missing.value = !form.title.trim() || !form.day
  if (missing.value) return
  const payment = form.kind === 'PAYMENT'
  emit('submit', {
    ...form,
    title: form.title.trim(),
    time: form.time || null,
    until: payment || !form.time ? null : form.until || null,
    prepMinutes: payment || !form.time ? 0 : form.prepMinutes,
    organizerId: payment ? null : form.organizerId || null,
    overlapReason: form.overlapReason.trim() || null,
    accepted: props.clashes.map((one) => one.id),
    // What the other kind asks for is not kept unseen.
    place: payment ? null : form.place,
    amount: payment && form.amount !== '' ? Number(form.amount) : null,
    done: Boolean(props.entry?.done),
  })
}
</script>

<style scoped>
.form {display:grid;gap:16px}
.kinds {display:flex;gap:8px}
.kinds button {flex:1;min-height:44px;border:1px solid var(--line);border-radius:10px;background:var(--card);color:var(--ink-2);font-size:15px}
.kinds button.on {border-color:var(--ivy);background:var(--mist);color:var(--ivy);font-weight:600}
.field > span,.field > label {display:block;margin-bottom:6px;font-size:14px;font-weight:600;color:var(--brand-main)}
.form :deep(.input) {width:100%;padding:10px 12px;border:2px solid var(--neutral-300);border-radius:10px;background:var(--bg-main);color:var(--brand-main);font:inherit;font-size:16px}
.two {display:grid;grid-template-columns:1fr 1fr;gap:12px}
.err {margin:0;color:var(--error);font-size:14px;font-weight:600}
.delete {margin-right:auto}
@media (max-width:480px) {.two {grid-template-columns:1fr}}
</style>
