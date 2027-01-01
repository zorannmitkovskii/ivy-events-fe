<template>
  <section class="discount" aria-labelledby="agency-discount-title" data-testid="agency-discount">
    <h2 id="agency-discount-title" class="title">{{ t('adminBilling.discountTitle') }}</h2>
    <p class="muted">{{ t('adminBilling.discountIntro') }}</p>
    <p v-if="error" class="error" role="alert">{{ error }}</p>
    <form v-if="discount" class="bill-form" @submit.prevent="save">
      <label class="bill-field">
        <span>{{ t('adminBilling.percent') }}</span>
        <input v-model.number="discount.percent" type="number" min="1" max="90" step="1" required data-testid="discount-percent" />
      </label>
      <label class="bill-check"><input v-model="discount.active" type="checkbox" data-testid="discount-active" /> {{ t('adminBilling.discountOn') }}</label>
      <div class="bill-actions">
        <span v-if="saved" class="ok" role="status">{{ t('vendorPlan.saved') }}</span>
        <button type="submit" class="bill-save" :disabled="busy">{{ t('adminBilling.saveDiscount') }}</button>
      </div>
    </form>
  </section>
</template>

<script setup>
/** What agencies with a paid plan get off an event's package (AG-15). */
import { onMounted, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { adminBillingService } from '@/services/agencyPlan.service'
import { getErrorMessage } from '@/services/apiError'

const { t } = useI18n()
const discount = ref(null)
const busy = ref(false)
const saved = ref(false)
const error = ref('')

async function run(ask) {
  busy.value = true
  saved.value = false
  error.value = ''
  try {
    discount.value = { ...(await ask()) }
    return true
  } catch (e) {
    error.value = getErrorMessage(e)
    return false
  } finally {
    busy.value = false
  }
}

async function save() {
  saved.value = await run(() => adminBillingService.saveAgencyDiscount(discount.value))
}

onMounted(() => run(() => adminBillingService.agencyDiscount()))
</script>

<style scoped src="./billing-panel.css"></style>
<style scoped>
.discount { margin-top: 32px; padding-top: 24px; border-top: 1px solid var(--line); }
</style>
