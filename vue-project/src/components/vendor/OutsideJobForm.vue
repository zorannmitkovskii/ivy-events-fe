<template>
  <form class="job" data-testid="outside-form" @submit.prevent="save()">
    <h3>{{ t('outsideJob.title') }}</h3>
    <p class="job__hint">{{ t('outsideJob.hint') }}</p>
    <fieldset>
      <legend>{{ t('vendorWork.entry.source') }}</legend>
      <label v-for="source in HAND_SOURCES" :key="source"><input v-model="form.source" type="radio" name="outside-source" :value="source" /> {{ t(`vendorWork.source.${source}`) }}</label>
    </fieldset>
    <div class="job__pair">
      <label v-if="clients.length">{{ t('vendorWork.entry.name') }}
        <select v-model="form.clientId" data-testid="outside-client"><option value="">{{ t('outsideJob.newClient') }}</option><option v-for="one in clients" :key="one.id" :value="one.id">{{ [one.name, one.phone].filter(Boolean).join(' · ') }}</option></select>
      </label>
      <template v-if="!form.clientId">
        <label>{{ t(clients.length ? 'outsideJob.clientName' : 'vendorWork.entry.name') }}<input v-model.trim="form.name" maxlength="160" required autocomplete="off" data-testid="outside-name" /></label>
        <label>{{ t('vendorWork.entry.phone') }}<input v-model.trim="form.phone" type="tel" maxlength="40" autocomplete="off" data-testid="outside-phone" /></label>
        <label>{{ t('vendorWork.entry.email') }}<input v-model.trim="form.email" type="email" maxlength="200" autocomplete="off" /></label>
      </template>
      <label>{{ t('outsideJob.what') }}<input v-model.trim="form.title" maxlength="200" autocomplete="off" /></label>
      <label>{{ t('deals.form.startsAt') }}<input v-model="form.startsAt" type="datetime-local" required data-testid="outside-from" /></label>
      <label>{{ t('deals.form.endsAt') }}<input v-model="form.endsAt" type="datetime-local" :min="form.startsAt" required data-testid="outside-to" /></label>
      <label>{{ t('outsideJob.amount') }}<span class="job__money"><input v-model="form.amount" type="number" min="0" step="0.01" inputmode="decimal" data-testid="outside-amount" /><select v-model="form.currency" :aria-label="t('outsideJob.currency')"><option>MKD</option><option>EUR</option></select></span></label>
    </div>
    <template v-if="choices.length">
      <b>{{ t('outsideJob.who') }}</b>
      <ResourcePicker v-model="picked" :choices="choices" />
    </template>
    <KnownContact v-if="known.length" :known="known" :busy="saving" @same="(one) => save({ clientId: one.clientId })" @separate="save({ separate: true })" />
    <p v-if="error" class="job__error" role="alert">{{ error }}</p>
    <div class="job__acts">
      <button type="button" class="btn btn-ghost btn-sm" @click="$emit('close')">{{ t('common.cancel') }}</button>
      <button v-if="!known.length" type="submit" class="btn btn-primary btn-sm" :disabled="saving" data-testid="outside-save">{{ t('outsideJob.save') }}</button>
    </div>
  </form>
</template>

<script setup>
/** A job agreed outside Ivy: whose, when, how much and who does it (VD-44). It writes to nobody. */
import { onMounted, reactive, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import KnownContact from '@/components/vendor/KnownContact.vue'
import ResourcePicker from '@/components/vendor/resources/ResourcePicker.vue'
import { usePrivileges } from '@/composables/usePrivileges'
import { HAND_SOURCES } from '@/config/inquirySources.js'
import { getErrorMessage } from '@/services/apiError'
import { vendorResourcesService } from '@/services/vendorResources.service'
import { unwrap, vendorWorkspaceService } from '@/services/vendorWorkspace.service'
import { fromLocalInput } from '@/utils/localMoment'

/** @prop day the chosen day, `YYYY-MM-DD` */
const props = defineProps({ day: { type: String, required: true } })
const emit = defineEmits(['close', 'saved'])

const { t } = useI18n()
const { can } = usePrivileges()
const form = reactive({ source: 'PHONE', clientId: '', name: '', phone: '', email: '', title: '',
  startsAt: `${props.day}T18:00`, endsAt: `${props.day}T23:59`, amount: '', currency: 'MKD' })
const clients = ref([])
const choices = ref([])
const picked = ref([])
const known = ref([])
const saving = ref(false)
const error = ref('')

watch(() => props.day, (day) => {
  form.startsAt = `${day}T${form.startsAt.slice(11) || '18:00'}`
  form.endsAt = `${day}T23:59`
})
// Another contact is another question.
watch(() => [form.clientId, form.phone, form.email], () => { known.value = [] })

onMounted(async () => {
  if (!can('vendor:inquiries')) return
  try {
    const list = unwrap(await vendorWorkspaceService.clients())
    clients.value = Array.isArray(list) ? list : []
  } catch {
    // A new client can still be written.
  }
})

watch(() => [form.startsAt, form.endsAt], async ([from, to]) => {
  if (!from || !to || to <= from) return
  try {
    const list = unwrap(await vendorResourcesService.choicesAt(fromLocalInput(from), fromLocalInput(to)))
    if (form.startsAt === from && form.endsAt === to) choices.value = Array.isArray(list) ? list : []
  } catch {
    choices.value = []
  }
}, { immediate: true })

async function save(choice = {}) {
  if (saving.value) return
  saving.value = true
  error.value = ''
  try {
    const chosen = !!(form.clientId || choice.clientId)
    const text = (value) => (chosen ? null : value || null)
    const written = unwrap(await vendorWorkspaceService.outsideJob({
      source: form.source, clientId: form.clientId || null, name: text(form.name), phone: text(form.phone), email: text(form.email),
      title: form.title || null, startsAt: fromLocalInput(form.startsAt), endsAt: fromLocalInput(form.endsAt),
      amount: form.amount === '' ? null : Number(form.amount), currency: form.amount === '' ? null : form.currency,
      plan: picked.value.length ? { serviceId: null, place: null, travelMinutes: null, guests: null, resources: picked.value } : null,
      ...choice,
    }))
    known.value = written?.known ?? []
    if (!known.value.length) emit('saved')
  } catch (failure) {
    error.value = getErrorMessage(failure)
  } finally {
    saving.value = false
  }
}
</script>

<style scoped>
.job { display: grid; gap: 12px; margin-top: 12px; padding: 14px; border: 1px solid var(--line); border-radius: 12px; }
.job h3, .job p { margin: 0; }
.job h3 { font-size: 16px; }
.job__hint { color: var(--ink-2); font-size: 14px; }
.job fieldset { display: flex; flex-wrap: wrap; gap: 4px 18px; margin: 0; padding: 0; border: 0; }
.job legend { padding: 0; font-size: 14px; font-weight: 600; }
.job fieldset label { display: flex; align-items: center; gap: 8px; min-height: 44px; }
.job__pair { display: grid; grid-template-columns: repeat(auto-fit, minmax(210px, 1fr)); gap: 12px; }
.job__pair label { display: grid; align-content: start; gap: 6px; min-width: 0; font-size: 14px; font-weight: 600; }
.job__pair input, .job__pair select { box-sizing: border-box; width: 100%; min-height: 44px; padding: 8px 10px; border: 1px solid var(--line); border-radius: 10px; background: var(--card); color: var(--ink); font: inherit; font-weight: 400; }
.job__money { display: grid; grid-template-columns: 1fr 90px; gap: 8px; }
.job__acts { display: flex; flex-wrap: wrap; justify-content: flex-end; gap: 8px; }
.job .job__error { color: var(--rose-ink); }
</style>
