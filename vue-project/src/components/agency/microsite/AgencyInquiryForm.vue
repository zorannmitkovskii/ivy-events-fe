<template>
  <div v-if="sent" class="am-form-success" role="status">
    <strong>{{ t('agencySite.form.sentTitle') }}</strong><br />
    {{ t('agencySite.form.sentBody') }}
    <button type="button" @click="reset">{{ t('agencySite.form.again') }}</button>
  </div>

  <form v-else ref="formEl" class="am-request-form" novalidate @submit.prevent="submit">
    <h3>{{ t('agencySite.form.title') }}</h3>
    <p class="am-form-help">{{ t('agencySite.form.help') }}</p>

    <div class="am-fields">
      <label>{{ t('agencySite.form.name') }} *
        <input v-model="form.name" name="name" :aria-invalid="missing.has('name')" autocomplete="name" required maxlength="120"
               :placeholder="t('agencySite.form.namePlaceholder')" /></label>
      <label>{{ t('agencySite.form.email') }} *
        <input v-model="form.email" name="email" :aria-invalid="missing.has('email')" type="email" autocomplete="email" required maxlength="200"
               placeholder="ime@example.com" /></label>
      <label>{{ t('agencySite.form.type') }} *
        <select v-model="form.type" name="type" :aria-invalid="missing.has('type')" required>
          <option value="">{{ t('agencySite.form.typePick') }}</option>
          <option v-for="(code, key) in EVENT_TYPES" :key="key" :value="key">
            {{ t(`agencySite.form.types.${key}`) }}
          </option>
        </select></label>
      <label>{{ t('agencySite.form.phone') }}
        <input v-model="form.phone" name="phone" type="tel" autocomplete="tel" maxlength="40" :placeholder="t('agencySite.form.optional')" /></label>
      <label>{{ t('agencySite.form.wantedDate') }} *
        <input v-model="form.wantedDate" name="wantedDate" :aria-invalid="missing.has('wantedDate')" type="date" :min="localToday()" /></label>
      <label>{{ t('agencySite.form.date') }}
        <input v-model="form.date" name="date" maxlength="80" :placeholder="t('agencySite.form.datePlaceholder')" /></label>
      <label>{{ t('agencySite.form.city') }} *
        <input v-model="form.city" name="city" :aria-invalid="missing.has('city')" required maxlength="120" :placeholder="t('agencySite.form.cityPlaceholder')" /></label>
      <label>{{ t('agencySite.form.guests') }}
        <input v-model.number="form.guests" name="guests" type="number" min="1" :placeholder="t('agencySite.form.optional')" /></label>
      <label class="am-wide">{{ t('agencySite.form.message') }} *
        <textarea v-model="form.message" name="message" :aria-invalid="missing.has('message')" :maxlength="MAX_MESSAGE" required
                  :placeholder="t('agencySite.form.messagePlaceholder')"></textarea></label>

      <label class="am-trap" aria-hidden="true">Website
        <input v-model="form.website" name="website" tabindex="-1" autocomplete="off" /></label>

      <label class="am-wide am-consent">
        <input v-model="form.consent" name="consent" :aria-invalid="missing.has('consent')" type="checkbox" required />
        {{ t('agencySite.form.consent') }}
      </label>
    </div>

    <p v-if="preview" class="am-privacy">{{ t('agencySite.form.previewNote') }}</p>
    <p v-if="error" class="am-error" role="alert">{{ error }}</p>

    <button type="submit" :disabled="preview || sending">
      {{ sending ? t('agencySite.form.sending') : `${t('agencySite.form.send')} ↗` }}
    </button>
  </form>
</template>

<script setup>
/**
 * The request form every agency layout ends with.
 *
 * <p>Anonymous. What it sends becomes a lead in the agency's pipeline; the
 * server guards it with a honeypot (the hidden field below), rate limits and
 * the consent box, and makes one request of a button pressed twice. What the
 * visitor typed stays in the form when sending fails. In the editor's preview it is shown but sends nothing.
 */
import { nextTick, reactive, ref } from 'vue'
import { useSiteText } from './useSiteText'
import { agencySiteService } from '@/services/agencySite.service'
import { getErrorMessage } from '@/services/apiError'
import { localToday } from '@/composables/useLeadPipeline'

const props = defineProps({
  slug: { type: String, default: '' },
  preview: { type: Boolean, default: false },
})

/** What the visitor picks, and the kind of event the agency's request is filed under. */
const EVENT_TYPES = {
  wedding: 'WEDDING', engagement: 'ENGAGEMENT', birthday: 'BIRTHDAY_ADULT', corporate: 'CORPORATE',
  conference: 'CORPORATE', private: 'OTHER', other: 'OTHER',
}
const MAX_MESSAGE = 1500

const { t } = useSiteText()

const blank = () => ({ name: '', email: '', phone: '', type: '', wantedDate: '', date: '', city: '', guests: null, message: '', consent: false, website: '' })
const form = reactive(blank())
const sending = ref(false)
const sent = ref(false)
const error = ref('')

const formEl = ref(null)
const missing = ref(new Set())

/** Marks what is still empty and takes the visitor to the first of it. */
async function hasMissing() {
  const empty = ['name', 'email', 'type', 'city', 'message'].filter((field) => !String(form[field] ?? '').trim())
  // A day or a period: either is enough to start talking.
  if (!form.wantedDate && !form.date.trim()) empty.push('wantedDate')
  if (!form.consent) empty.push('consent')
  missing.value = new Set(empty)
  if (!empty.length) return false
  error.value = t('agencySite.form.missing')
  await nextTick()
  formEl.value?.querySelector('[aria-invalid="true"]')?.focus()
  return true
}

async function submit() {
  if (props.preview || sending.value) return
  if (await hasMissing()) return
  error.value = ''
  sending.value = true
  try {
    await agencySiteService.sendInquiry(props.slug, {
      ...form,
      type: t(`agencySite.form.types.${form.type}`),
      eventType: EVENT_TYPES[form.type],
      wantedDate: form.wantedDate || null,
      guests: form.guests || null,
    })
    sent.value = true
  } catch (e) {
    error.value = getErrorMessage(e) || t('agencySite.form.failed')
  } finally {
    sending.value = false
  }
}

function reset() {
  Object.assign(form, blank())
  sent.value = false
}
</script>
