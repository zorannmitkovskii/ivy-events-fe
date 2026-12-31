<template>
  <BaseModal :open="!!service" :title="t('serviceBooking.title', { vendor: service?.vendorName })" @close="$emit('close')">
    <form id="service-booking" class="form" novalidate @submit.prevent="save">
      <label class="wide"><span>{{ t('serviceBooking.status') }}</span><select id="booking-status" v-model="form.status" class="input"><option v-for="one in ['ASKED', 'HELD', 'CONFIRMED', 'CANCELLED']" :key="one" :value="one">{{ t(`serviceBooking.state.${one}`) }}</option></select></label>
      <template v-if="form.status !== 'CANCELLED'">
        <label><span>{{ t('serviceBooking.date') }}</span><DateInput v-model="form.date" input-id="booking-date" input-class="input" /></label>
        <label><span>{{ t('serviceBooking.resource') }}</span><input id="booking-resource" v-model.trim="form.resource" class="input" type="text" maxlength="160" /><small>{{ t('serviceBooking.resourceHint') }}</small></label>
        <label><span>{{ t('serviceBooking.from') }}</span><input id="booking-from" v-model="form.from" class="input" type="time" /></label>
        <label><span>{{ t('serviceBooking.to') }}</span><input id="booking-to" v-model="form.to" class="input" type="time" /></label>
        <p class="wide hint">{{ t('serviceBooking.wholeDay') }}</p>
      </template>
      <label v-if="form.status === 'HELD'" class="wide"><span>{{ t('serviceBooking.holdUntil') }} *</span><DateInput v-model="form.holdUntil" input-id="booking-hold" input-class="input" /></label>
      <label v-if="form.status === 'CONFIRMED'" class="wide"><span>{{ t('serviceBooking.confirmedBy') }} *</span><input id="booking-by" v-model.trim="form.confirmedBy" class="input" type="text" maxlength="160" /></label>
      <OverlapNotice v-model="form.overlapReason" :clashes="clashes" />
      <p v-if="problem" class="err wide" role="alert">{{ problem }}</p>
    </form>
    <template #footer>
      <ButtonMain variant="outline" type="button" @click="$emit('close')">{{ t('common.cancel') }}</ButtonMain>
      <ButtonMain variant="main" type="submit" form="service-booking" :loading="busy">{{ t('common.save') }}</ButtonMain>
    </template>
  </BaseModal>
</template>

<script setup>
/** Where a vendor stands with the term of one service, as they told the agency (AG-86). */
import { reactive, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import BaseModal from '@/components/ui/BaseModal.vue'
import ButtonMain from '@/components/generic/ButtonMain.vue'
import OverlapNotice from '@/components/agency/OverlapNotice.vue'
import { clashesOf } from '@/utils/scheduleOverlap'
import DateInput from '@/components/generic/DateInput.vue'
import { agencyVendorsService } from '@/services/agencyVendors.service'
import { getErrorMessage } from '@/services/apiError'

const props = defineProps({ eventId: { type: String, required: true }, eventDate: { type: String, default: '' }, service: { type: Object, default: null } })
const emit = defineEmits(['close', 'saved'])
const { t } = useI18n()

const form = reactive({ status: 'ASKED', date: '', from: '', to: '', resource: '', holdUntil: '', confirmedBy: '', overlapReason: '' })
/** Other terms the vendor confirmed at that time; saved over only with a reason (AG-60). */
const clashes = ref([])
const busy = ref(false)
const problem = ref('')
const clock = (time) => (time || '').slice(0, 5)

watch(() => props.service, (service) => {
  if (!service) return
  const moved = service.state === 'DATE_CHANGED'
  // For a moved event the question starts anew, on its new date.
  Object.assign(form, { status: moved || service.state === 'HOLD_EXPIRED' ? 'ASKED' : service.state, date: (moved && props.eventDate) || service.date || props.eventDate,
    from: clock(service.from), to: clock(service.to), resource: service.resource || '', holdUntil: service.holdUntil || '', confirmedBy: moved ? '' : service.confirmedBy || '', overlapReason: '' })
  clashes.value = []
  problem.value = ''
}, { immediate: true })

async function save() {
  if (busy.value) return
  const { status } = form
  problem.value = status === 'HELD' && !form.holdUntil ? t('serviceBooking.needHold')
    : status === 'CONFIRMED' && !form.confirmedBy ? t('serviceBooking.needBy')
      : (status === 'HELD' || status === 'CONFIRMED') && !form.date ? t('serviceBooking.needDate') : ''
  if (problem.value) return
  busy.value = true
  try {
    emit('saved', await agencyVendorsService.book(props.eventId, props.service.id, {
      ...Object.fromEntries(Object.entries(form).map(([key, value]) => [key, value || null])), accepted: clashes.value.map((one) => one.id),
    }))
  } catch (failure) {
    clashes.value = clashesOf(failure)
    problem.value = clashes.value.length ? '' : getErrorMessage(failure)
  } finally {
    busy.value = false
  }
}
</script>

<style scoped src="../dashboard/budget/budget-form.css"></style>
<style scoped>
.hint { font-size: 14px; opacity: 0.85; }
</style>
