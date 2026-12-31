<template>
  <BaseModal :open="open" :title="t('agencyQuotes.ask')" @close="$emit('close')">
    <form v-if="!preview" id="ask-quotes" class="form" novalidate @submit.prevent="show">
      <label class="wide"><span>{{ t('vendorPrices.service') }} *</span><input id="ask-service" v-model.trim="form.service" class="input" type="text" maxlength="160" /></label>
      <label><span>{{ t('agencyQuotes.date') }}</span><DateInput v-model="form.eventDate" input-class="input" /></label>
      <label><span>{{ t('agencyQuotes.guests') }}</span><input id="ask-guests" v-model="form.guests" class="input" type="number" min="1" step="1" inputmode="numeric" /></label>
      <label><span>{{ t('agencyQuotes.place') }}</span><input id="ask-place" v-model.trim="form.place" class="input" type="text" maxlength="200" /></label>
      <label><span>{{ t('agencyQuotes.answerBy') }}</span><DateInput v-model="form.answerBy" input-class="input" /></label>
      <label class="wide"><span>{{ t('agencyQuotes.message') }}</span><textarea v-model.trim="form.message" class="input" rows="3" maxlength="2000"></textarea></label>
      <fieldset class="wide vendors">
        <legend>{{ t('agencyQuotes.whom') }} *</legend>
        <label v-for="vendor in vendors" :key="vendor.id" class="vendor">
          <input v-model="form.vendorIds" type="checkbox" :value="vendor.id" />
          <span>{{ vendor.name }}<small>{{ vendor.email || t('agencyQuotes.noEmail') }}</small></span>
        </label>
      </fieldset>
    </form>
    <div v-else class="preview" data-testid="quote-preview">
      <p>{{ t('agencyQuotes.shared') }}</p>
      <blockquote>
        <b>{{ preview.subject }}</b>
        <p>{{ preview.intro }}</p>
        <dl><div v-for="line in preview.details" :key="line.label"><dt>{{ line.label }}</dt><dd>{{ line.value }}</dd></div></dl>
        <p v-if="preview.message" class="message">{{ preview.message }}</p>
        <p>{{ preview.reply }}</p>
      </blockquote>
      <p v-if="onIvy.length" data-testid="quote-on-ivy">{{ t('agencyQuotes.onIvy') }}: <b>{{ onIvy.map((one) => one.name).join(', ') }}</b></p>
      <p v-if="mailed.length">{{ t('agencyQuotes.mailed') }}: <b>{{ mailed.map((one) => `${one.name} (${one.email})`).join(', ') }}</b></p>
      <p v-if="byHand.length">{{ t('agencyQuotes.byHand') }}: <b>{{ byHand.map((one) => one.name).join(', ') }}</b></p>
    </div>
    <p v-if="problem" class="err" role="alert">{{ problem }}</p>
    <template #footer>
      <ButtonMain variant="outline" type="button" @click="preview ? (preview = null) : $emit('close')">{{ t(preview ? 'agencyQuotes.back' : 'common.cancel') }}</ButtonMain>
      <ButtonMain v-if="!preview" key="show" variant="main" type="submit" form="ask-quotes" :loading="busy">{{ t('agencyQuotes.preview') }}</ButtonMain>
      <ButtonMain v-else key="send" variant="main" type="button" :loading="busy" data-testid="quote-send" @click="send">{{ t(mailed.length || onIvy.length ? 'agencyQuotes.send' : 'agencyQuotes.write') }}</ButtonMain>
    </template>
  </BaseModal>
</template>

<script setup>
/** Asks vendors for a quote. What leaves is shown first, word for word as the server will send it (AG-85). */
import { computed, reactive, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import BaseModal from '@/components/ui/BaseModal.vue'
import ButtonMain from '@/components/generic/ButtonMain.vue'
import DateInput from '@/components/generic/DateInput.vue'
import { agencyVendorsService } from '@/services/agencyVendors.service'
import { getErrorMessage } from '@/services/apiError'
import { eventsService } from '@/services/events.service'

const props = defineProps({ open: Boolean, eventId: { type: String, required: true }, vendors: { type: Array, default: () => [] } })
const emit = defineEmits(['close', 'asked'])
const { t, locale } = useI18n()

const form = reactive({})
const preview = ref(null)
const busy = ref(false)
const problem = ref('')
const mailed = computed(() => preview.value.recipients.filter((one) => one.email))
const byHand = computed(() => preview.value.recipients.filter((one) => !one.email && !one.onIvy))
const onIvy = computed(() => preview.value.recipients.filter((one) => one.onIvy))

watch(() => props.open, async (open) => {
  if (!open) return
  // One id per opening: a second press asks nobody twice.
  Object.assign(form, { id: crypto.randomUUID(), service: '', eventDate: '', guests: '', place: '', answerBy: '', message: '', vendorIds: [] })
  preview.value = null
  problem.value = ''
  try {
    const answer = await eventsService.getById(props.eventId)
    const event = answer?.data ?? answer
    form.eventDate ||= event?.date || ''
    form.place ||= event?.location?.name || ''
  } catch { /* The fields stay empty, to be typed. */ }
})

const request = () => ({ ...form, guests: form.guests ? Number(form.guests) : null, eventDate: form.eventDate || null, answerBy: form.answerBy || null, lang: locale.value })

async function run(action) {
  if (busy.value) return
  busy.value = true
  problem.value = ''
  try {
    await action()
  } catch (failure) {
    problem.value = getErrorMessage(failure)
  } finally {
    busy.value = false
  }
}

function show() {
  problem.value = form.service && form.vendorIds.length ? '' : t('agencyQuotes.need')
  if (!problem.value) return run(async () => { preview.value = await agencyVendorsService.previewQuotes(props.eventId, request()) })
}

const send = () => run(async () => emit('asked', await agencyVendorsService.askQuotes(props.eventId, request())))
</script>

<style scoped src="../dashboard/budget/budget-form.css"></style>
<style scoped>
.vendors { display: grid; gap: 4px; max-height: 240px; margin: 0; padding: 10px 14px; overflow-y: auto; border: 1px solid var(--line, #ddd); border-radius: 10px; }
.vendors legend { padding: 0 6px; font-size: 14px; font-weight: 600; }
.form .vendor { display: flex; align-items: center; gap: 10px; min-height: 44px; font-weight: 400; }
.vendor input { width: 20px; height: 20px; flex: none; }
.vendor small { display: block; font-size: 14px; opacity: 0.8; }
.preview p { margin: 0 0 10px; }
.preview blockquote { margin: 0 0 14px; padding: 16px; border: 1px solid var(--line, #ddd); border-radius: 12px; overflow-wrap: anywhere; }
.preview blockquote p { margin: 10px 0 0; }
.preview dl { margin: 10px 0 0; }
.preview dl div { display: flex; flex-wrap: wrap; gap: 0 8px; }
.preview dt::after { content: ':'; }
.preview dd { margin: 0; font-weight: 600; }
.message { white-space: pre-line; }
.err { margin: 12px 0 0; }
</style>
