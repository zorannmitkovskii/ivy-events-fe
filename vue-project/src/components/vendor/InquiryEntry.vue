<template>
  <BaseModal :open="open" :title="t('vendorWork.entry.title')" @close="$emit('close')">
    <form id="inquiry-entry" class="entry" @submit.prevent="save()">
      <p class="hint">{{ t('vendorWork.entry.hint') }}</p>
      <fieldset class="kinds">
        <legend>{{ t('vendorWork.entry.source') }}</legend>
        <label v-for="source in HAND_SOURCES" :key="source"><input v-model="form.source" type="radio" name="entry-source" :value="source" /> {{ t(`vendorWork.source.${source}`) }}</label>
      </fieldset>
      <div class="pair">
        <label>{{ t('vendorWork.entry.name') }}<input v-model.trim="form.name" data-testid="entry-name" maxlength="120" required autocomplete="off" /></label>
        <label>{{ t('vendorWork.clients.kindLabel') }}
          <select v-model="form.kind"><option v-for="kind in KINDS" :key="kind" :value="kind">{{ t(`vendorWork.clients.kind.${kind}`) }}</option></select>
        </label>
        <label>{{ t('vendorWork.entry.phone') }}<input v-model.trim="form.phone" data-testid="entry-phone" type="tel" maxlength="40" :required="!form.email" autocomplete="off" /></label>
        <label>{{ t('vendorWork.entry.email') }}<input v-model.trim="form.email" type="email" maxlength="200" :required="!form.phone" autocomplete="off" /></label>
        <label>{{ t('vendorWork.publicForm.service') }}<input v-model.trim="form.service" maxlength="160" list="entry-services" autocomplete="off" /></label>
        <label>{{ t('vendorWork.inbox.date') }}<input v-model="form.eventDate" type="date" /></label>
      </div>
      <datalist id="entry-services"><option v-for="service in services" :key="service" :value="service" /></datalist>
      <label>{{ t('vendorWork.entry.details') }}<textarea v-model.trim="form.details" rows="3" maxlength="4000"></textarea></label>

      <section v-if="known.length" ref="answer" class="known" data-testid="entry-known" role="status">
        <b>{{ t('vendorWork.entry.known') }}</b>
        <div v-for="one in known" :key="one.clientId || one.inquiryId" class="known__row">
          <span>{{ one.name || t('inbox.someone') }}<small>{{ [one.phone, one.email].filter(Boolean).join(' · ') }} · {{ t('vendorWork.clients.requests', { n: one.inquiries }) }}</small></span>
          <button type="button" class="btn btn-ghost btn-sm" :disabled="saving" data-testid="entry-same" @click="save({ clientId: one.clientId, earlierInquiryId: one.inquiryId })">{{ t('vendorWork.entry.same') }}</button>
        </div>
        <button type="button" class="btn btn-ghost btn-sm" :disabled="saving" data-testid="entry-separate" @click="save({ separate: true })">{{ t('vendorWork.entry.separate') }}</button>
      </section>
      <p v-if="error" class="error" role="alert">{{ error }}</p>
    </form>
    <template #footer>
      <button type="button" class="btn btn-ghost btn-sm" @click="$emit('close')">{{ t('common.cancel') }}</button>
      <button v-if="!known.length" type="submit" form="inquiry-entry" class="btn btn-primary btn-sm" :disabled="saving" data-testid="entry-save">{{ t('vendorWork.entry.save') }}</button>
    </template>
  </BaseModal>
</template>

<script setup>
/**
 * A request that came by phone or by word of mouth (VD-33). It writes to
 * nobody. When the contact is known already the vendor is asked whose it is;
 * nothing is joined without that answer.
 */
import { nextTick, reactive, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import BaseModal from '@/components/ui/BaseModal.vue'
import { HAND_SOURCES } from '@/config/inquirySources.js'
import { unwrap, vendorWorkspaceService } from '@/services/vendorWorkspace.service'
import { getErrorMessage } from '@/services/apiError'

const props = defineProps({ open: { type: Boolean, default: false }, services: { type: Array, default: () => [] } })
const emit = defineEmits(['close', 'saved'])

const { t } = useI18n()
const KINDS = ['PERSON', 'COMPANY', 'AGENCY']
const EMPTY = { source: 'PHONE', kind: 'PERSON', name: '', phone: '', email: '', service: '', eventDate: '', details: '' }
const form = reactive({ ...EMPTY })
const known = ref([])
const answer = ref(null)
const saving = ref(false)
const error = ref('')

watch(() => props.open, (open) => {
  if (!open) return
  Object.assign(form, EMPTY)
  known.value = []
  error.value = ''
})
// Another number is another question.
watch(() => [form.phone, form.email], () => { known.value = [] })

async function save(choice = {}) {
  if (saving.value) return
  saving.value = true
  error.value = ''
  try {
    const filled = Object.fromEntries(Object.entries(form).map(([key, value]) => [key, value || null]))
    const found = unwrap(await vendorWorkspaceService.enterInquiry({ ...filled, ...choice }))
    known.value = found?.known ?? []
    if (found?.inquiry) emit('saved', found.inquiry)
    // On a phone the question is below the fields.
    await nextTick()
    answer.value?.scrollIntoView?.({ block: 'nearest' })
  } catch (failure) {
    error.value = getErrorMessage(failure)
  } finally {
    saving.value = false
  }
}
</script>

<style scoped>
.entry { display: grid; gap: 14px; }
.hint { margin: 0; color: var(--ink-2); font-size: 14px; }
.kinds { display: flex; flex-wrap: wrap; gap: 6px 18px; margin: 0; padding: 0; border: 0; }
.kinds legend { padding: 0; font-size: 14px; font-weight: 600; }
.kinds label { display: flex; align-items: center; gap: 8px; min-height: 44px; }
.pair { display: grid; grid-template-columns: repeat(auto-fit, minmax(210px, 1fr)); gap: 12px; }
.pair label, .entry > label { display: grid; gap: 6px; font-size: 14px; font-weight: 600; }
.pair input, .pair select, textarea { width: 100%; min-height: 44px; padding: 8px 10px; border: 1px solid var(--line); border-radius: 10px; background: var(--card); color: var(--ink); font: inherit; font-weight: 400; }
.known { display: grid; gap: 10px; justify-items: start; padding: 14px; border: 1px solid var(--line); border-radius: 12px; background: var(--mist-2); }
.known__row { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 10px; width: 100%; }
.known__row small { display: block; color: var(--ink-3); }
.error { margin: 0; color: var(--rose-ink); }
</style>
