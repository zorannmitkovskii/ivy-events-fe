<template>
  <div class="availability" data-testid="date-availability">
    <div class="availability__row">
      <label><span>{{ t('dateAvailability.from') }}</span><input v-model="from" type="time"></label>
      <label><span>{{ t('dateAvailability.to') }}</span><input v-model="to" type="time"></label>
      <button type="button" :disabled="asking || !from || !to" data-testid="check-date" @click="check">{{ t('dateAvailability.check') }}</button>
    </div>
    <p v-if="answer" role="status" :class="answer">{{ t(`dateAvailability.${answer}`) }}</p>
    <p v-if="error" role="alert">{{ error }}</p>
  </div>
</template>

<script setup>
/** Free or not for one period (VD-17). Asked on a press, never while typing, and nothing else is told. */
import { ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { getErrorMessage } from '@/services/apiError'
import { vendorAvailabilityService } from '@/services/vendorPortal.service'

const props = defineProps({ slug: { type: String, required: true }, date: { type: String, required: true } })

const { t } = useI18n()
const from = ref('12:00')
const to = ref('20:00')
const asking = ref(false)
const answer = ref('')
const error = ref('')

async function check() {
  asking.value = true
  error.value = ''
  answer.value = ''
  const startsAt = new Date(`${props.date}T${from.value}`)
  const endsAt = new Date(`${props.date}T${to.value}`)
  // Until two in the morning is the next day's two.
  if (endsAt <= startsAt) endsAt.setDate(endsAt.getDate() + 1)
  try {
    const found = await vendorAvailabilityService.publicCheck(props.slug, startsAt.toISOString(), endsAt.toISOString())
    answer.value = found?.data?.free ? 'free' : 'taken'
  } catch (failure) {
    error.value = getErrorMessage(failure)
  } finally {
    asking.value = false
  }
}

watch(() => [props.date, from.value, to.value], () => { answer.value = '' })
</script>

<style scoped>
.availability__row { display: flex; flex-wrap: wrap; align-items: end; gap: 10px; }
label { display: grid; gap: 4px; font-size: 14px; }
input, button { min-height: 44px; padding: 8px 12px; border: 1px solid var(--rule, #cfcabd); border-radius: 8px; background: transparent; color: inherit; font: inherit; }
button { cursor: pointer; }
button:disabled { opacity: 0.55; }
p { margin: 8px 0 0; font-weight: 600; }
</style>
