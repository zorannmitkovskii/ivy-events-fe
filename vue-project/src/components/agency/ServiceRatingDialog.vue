<template>
  <BaseModal :open="!!service" :title="t('vendorRating.title', { vendor: service?.vendorName })" @close="$emit('close')">
    <form id="service-rating" class="form" novalidate @submit.prevent="save">
      <p class="wide hint">{{ t('vendorRating.hint') }}</p>
      <fieldset v-for="mark in MARKS" :key="mark" class="wide marks">
        <legend>{{ t(`vendorRating.${mark}`) }} *</legend>
        <label v-for="n in 5" :key="n" :class="{ on: form[mark] === n }"><input v-model="form[mark]" type="radio" :name="`rating-${mark}`" :value="n" /> {{ n }}</label>
      </fieldset>
      <label class="wide"><span>{{ t('vendorRating.comment') }}</span><textarea id="rating-comment" v-model.trim="form.comment" class="input" rows="3" maxlength="2000"></textarea></label>
      <p v-if="problem" class="err wide" role="alert">{{ problem }}</p>
    </form>
    <template #footer>
      <ButtonMain variant="outline" type="button" @click="$emit('close')">{{ t('common.cancel') }}</ButtonMain>
      <ButtonMain variant="main" type="submit" form="service-rating" :loading="busy">{{ t('common.save') }}</ButtonMain>
    </template>
  </BaseModal>
</template>

<script setup>
/** One member's marks for a finished service, for the agency alone (AG-90). */
import { reactive, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import BaseModal from '@/components/ui/BaseModal.vue'
import ButtonMain from '@/components/generic/ButtonMain.vue'
import { getErrorMessage } from '@/services/apiError'
import { vendorRatingsService } from '@/services/vendorRatings.service'

const MARKS = ['punctuality', 'quality', 'price']

const props = defineProps({ eventId: { type: String, required: true }, service: { type: Object, default: null }, rating: { type: Object, default: null } })
const emit = defineEmits(['close', 'saved'])
const { t } = useI18n()

const form = reactive({ punctuality: null, quality: null, price: null, comment: '' })
const busy = ref(false)
const problem = ref('')

watch(() => props.service, (service) => {
  if (!service) return
  const marks = props.rating?.marks
  Object.assign(form, { punctuality: marks?.punctuality ?? null, quality: marks?.quality ?? null, price: marks?.price ?? null, comment: marks?.comment || '' })
  problem.value = ''
}, { immediate: true })

async function save() {
  if (busy.value) return
  problem.value = MARKS.some((mark) => !form[mark]) ? t('vendorRating.needAll') : ''
  if (problem.value) return
  busy.value = true
  try {
    emit('saved', await vendorRatingsService.rate(props.eventId, props.service.id, { ...form }))
  } catch (failure) {
    problem.value = getErrorMessage(failure)
  } finally {
    busy.value = false
  }
}
</script>

<style scoped src="../dashboard/budget/budget-form.css"></style>
<style scoped>
.hint { font-size: 14px; opacity: 0.85; }
.marks { display: flex; flex-wrap: wrap; gap: 8px; min-width: 0; margin: 0; padding: 0; border: 0; }
.marks legend { margin-bottom: 6px; font-size: 14px; font-weight: 600; }
.marks label { display: inline-flex; align-items: center; gap: 6px; min-height: 44px; padding: 0 12px; border: 1px solid var(--line, #ddd); border-radius: 10px; cursor: pointer; }
.marks label.on { border-color: currentColor; font-weight: 700; }
</style>
