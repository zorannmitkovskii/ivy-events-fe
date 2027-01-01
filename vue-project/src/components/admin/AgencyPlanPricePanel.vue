<template>
  <section aria-labelledby="agency-price-title" data-testid="agency-plan-price">
    <h2 id="agency-price-title" class="title">{{ t('adminBilling.agencyTitle') }}</h2>
    <p class="muted">{{ t('adminBilling.agencyIntro') }}</p>
    <p v-if="error" class="error" role="alert">{{ error }}</p>
    <form v-if="price" class="bill-form" @submit.prevent="save">
      <label class="bill-field">
        <span>{{ t('adminBilling.month') }}</span>
        <input v-model.number="price.month" type="number" min="1" step="1" max="1000000" required data-testid="agency-month" />
      </label>
      <p>{{ t('adminBilling.year') }}: <b data-testid="agency-year">{{ planMoney(YEAR_IN_MONTHS * (price.month || 0)) }} {{ t('vendorPlan.den') }}</b></p>
      <label class="bill-check"><input v-model="price.active" type="checkbox" data-testid="agency-active" /> {{ t('adminBilling.onSale') }}</label>
      <div class="bill-actions">
        <span v-if="saved" class="ok" role="status">{{ t('vendorPlan.saved') }}</span>
        <button type="submit" class="bill-save" :disabled="busy">{{ t('vendorPlan.admin.savePrices') }}</button>
      </div>
    </form>
  </section>
</template>

<script setup>
/** What an agency's plan costs, and whether it is sold at all (AG-20). */
import { onMounted, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { adminBillingService } from '@/services/agencyPlan.service'
import { getErrorMessage } from '@/services/apiError'
import { planMoney, YEAR_IN_MONTHS } from '@/utils/planMoney'

const { t } = useI18n()
const price = ref(null)
const busy = ref(false)
const saved = ref(false)
const error = ref('')

async function run(ask) {
  busy.value = true
  saved.value = false
  error.value = ''
  try {
    price.value = { ...(await ask()) }
    return true
  } catch (e) {
    error.value = getErrorMessage(e)
    return false
  } finally {
    busy.value = false
  }
}

async function save() {
  saved.value = await run(() => adminBillingService.saveAgencyPrice(price.value))
}

onMounted(() => run(() => adminBillingService.agencyPrice()))
</script>

<style scoped src="./billing-panel.css"></style>
