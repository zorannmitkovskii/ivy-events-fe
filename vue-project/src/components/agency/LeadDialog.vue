<template>
  <BaseModal :open="open" :title="t(lead ? 'crm.form.edit' : 'crm.form.new')" @close="$emit('close')">
    <form id="lead-form" class="lead-form" novalidate @submit.prevent="save">
      <label class="wide">
        <span>{{ t('crm.name') }}</span>
        <input id="lead-name" v-model.trim="form.name" type="text" maxlength="160" :disabled="busy" :aria-invalid="tried && !form.name" />
        <small v-if="tried && !form.name" class="lead-form__error">{{ t('crm.form.needName') }}</small>
      </label>
      <label>
        <span>{{ t('crm.form.phone') }}</span>
        <input v-model.trim="form.contactPhone" type="tel" maxlength="40" autocomplete="off" :disabled="busy" />
      </label>
      <label>
        <span>{{ t('crm.email') }}</span>
        <input id="lead-email" v-model.trim="form.contactEmail" type="email" maxlength="200" autocomplete="off" :disabled="busy" :aria-invalid="tried && !emailOk" />
        <small v-if="tried && !emailOk" class="lead-form__error">{{ t('crm.form.needEmail') }}</small>
      </label>
      <label>
        <span>{{ t('crm.form.eventType') }}</span>
        <select v-model="form.eventType" :disabled="busy">
          <option value="">{{ t('crm.form.unknown') }}</option>
          <option v-for="type in EVENT_TYPES" :key="type" :value="type">{{ t(`eventTypes.${type}`) }}</option>
        </select>
      </label>
      <label>
        <span>{{ t('crm.form.expectedDate') }}</span>
        <input v-model="form.expectedDate" type="date" :disabled="busy" />
      </label>
      <template v-if="amounts">
        <label>
          <span>{{ t('crm.form.budget', { currency }) }}</span>
          <input id="lead-budget" v-model="form.estimatedBudget" type="number" min="0" max="9999999999" step="any" inputmode="decimal" :disabled="busy" :aria-invalid="tried && !amountOk(form.estimatedBudget)" />
        </label>
        <label>
          <span>{{ t('crm.form.fee', { currency }) }}</span>
          <input id="lead-fee" v-model="form.expectedValue" type="number" min="0" max="9999999999" step="any" inputmode="decimal" :disabled="busy" :aria-invalid="tried && !amountOk(form.expectedValue)" />
        </label>
        <small v-if="tried && !amountsOk" class="lead-form__error wide">{{ t('crm.form.needAmount') }}</small>
      </template>
      <label v-if="people.length">
        <span>{{ t('crm.form.owner') }}</span>
        <select v-model="form.ownerId" :disabled="busy">
          <option v-if="!known" :value="form.ownerId">{{ t('crm.form.unknown') }}</option>
          <option v-for="person in people" :key="person.id" :value="person.id">{{ person.name }}</option>
        </select>
      </label>
      <label>
        <span>{{ t('crm.source') }}</span>
        <input v-model.trim="form.source" type="text" maxlength="80" :disabled="busy" />
      </label>
      <label>
        <span>{{ t('crm.nextAction') }}</span>
        <input v-model.trim="form.nextAction" type="text" maxlength="200" :disabled="busy" />
      </label>
      <label>
        <span>{{ t('crm.nextActionAt') }}</span>
        <input v-model="form.nextActionAt" type="date" :disabled="busy" />
      </label>
      <label class="wide">
        <span>{{ t('crm.form.notes') }}</span>
        <textarea v-model.trim="form.notes" rows="3" maxlength="4000" :disabled="busy"></textarea>
      </label>
      <p v-if="error" class="lead-form__error wide" role="alert">{{ error }}</p>
    </form>
    <template #footer>
      <button type="button" class="dialog-btn" :disabled="busy" @click="$emit('close')">{{ t('common.cancel') }}</button>
      <button type="submit" form="lead-form" class="dialog-btn dialog-btn--main" :disabled="busy" data-testid="lead-save">
        {{ t(lead ? 'crm.form.save' : 'crm.add') }}
      </button>
    </template>
  </BaseModal>
</template>

<script setup>
/**
 * What an agency knows about a client's request, new or corrected (AG-67).
 * Only the name is asked for: the rest is learned over several calls.
 */
import { computed, reactive, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import BaseModal from '@/components/ui/BaseModal.vue'
import { EVENT_TYPES } from '@/utils/eventTypes'
import { getUserId } from '@/services/auth.service'

const props = defineProps({
  open: { type: Boolean, default: false },
  /** The request being corrected; null for a new one. */
  lead: { type: Object, default: null },
  people: { type: Array, default: () => [] },
  /** Whether this person sees the amounts. */
  amounts: { type: Boolean, default: false },
  currency: { type: String, default: '' },
  busy: { type: Boolean, default: false },
  error: { type: String, default: '' },
})
const emit = defineEmits(['close', 'save'])
const { t } = useI18n()

const FIELDS = ['name', 'contactPhone', 'contactEmail', 'eventType', 'expectedDate', 'estimatedBudget', 'expectedValue',
  'ownerId', 'source', 'nextAction', 'nextActionAt', 'notes']
const form = reactive(Object.fromEntries(FIELDS.map((field) => [field, ''])))
const tried = ref(false)

const known = computed(() => props.people.some((person) => person.id === form.ownerId))
const emailOk = computed(() => !form.contactEmail || /^[^\s@]+@[^\s@]+$/.test(form.contactEmail))
const amountOk = (value) => value === '' || (Number(value) >= 0 && Number(value) <= 9999999999)
const amountsOk = computed(() => amountOk(form.estimatedBudget) && amountOk(form.expectedValue))

watch(() => props.open, (open) => {
  if (!open) return
  tried.value = false
  for (const field of FIELDS) form[field] = props.lead?.[field] ?? ''
  if (!props.lead) form.ownerId = getUserId() || ''
}, { immediate: true })

function save() {
  if (props.busy) return
  tried.value = true
  if (!form.name || !emailOk.value || !amountsOk.value) {
    const first = !form.name ? 'lead-name' : !emailOk.value ? 'lead-email' : amountOk(form.estimatedBudget) ? 'lead-fee' : 'lead-budget'
    document.getElementById(first)?.focus()
    return
  }
  const sent = Object.fromEntries(FIELDS.map((field) => [field, form[field] === '' ? null : form[field]]))
  for (const field of ['estimatedBudget', 'expectedValue']) {
    if (!props.amounts) delete sent[field]
    else if (sent[field] !== null) sent[field] = Math.round(Number(sent[field]) * 100) / 100
  }
  emit('save', sent)
}
</script>

<style scoped>
.lead-form { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 14px; align-items: start; }
.lead-form .wide { grid-column: 1 / -1; }
.lead-form label { display: grid; }
.lead-form label > span { margin-bottom: 6px; font-weight: 600; font-size: 14px; }
.lead-form input, .lead-form select, .lead-form textarea { width: 100%; min-width: 0; min-height: 44px; padding: 0 12px; border: 1px solid var(--line, #ddd); border-radius: 10px; background: var(--card); color: inherit; font: inherit; font-size: 16px; }
.lead-form textarea { padding: 10px 12px; resize: vertical; }
.lead-form [aria-invalid='true'] { border-color: #a4312a; }
.lead-form__error { margin: 0; color: #a4312a; font-size: 14px; }
@media (max-width: 520px) { .lead-form { grid-template-columns: minmax(0, 1fr); } }

/* The dialog is drawn outside the page, where the workspace's buttons have no style. */
.dialog-btn { min-height: 44px; padding: 0 20px; border: 1px solid var(--line, #ddd); border-radius: 999px; background: transparent; color: inherit; font: inherit; font-weight: 600; cursor: pointer; }
.dialog-btn--main { background: var(--brand); border-color: var(--brand); color: var(--on-ivy); }
.dialog-btn:disabled { opacity: 0.6; cursor: default; }
</style>
