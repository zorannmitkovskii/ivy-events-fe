<template>
  <section aria-labelledby="billing-account-title" data-testid="billing-account">
    <h2 id="billing-account-title" class="title">{{ t('adminBilling.accountTitle') }}</h2>
    <p class="muted">{{ t('adminBilling.accountIntro') }}</p>
    <p v-if="loaded && !entered" class="warn" data-testid="billing-account-none">{{ t('adminBilling.accountNone') }}</p>
    <p v-if="error" class="error" role="alert">{{ error }}</p>
    <form v-if="loaded" class="bill-form" @submit.prevent="save">
      <label class="bill-field"><span>{{ t('vendorPlan.payee') }}</span><input v-model.trim="account.payee" required maxlength="200" autocomplete="off" data-testid="account-payee" /></label>
      <label class="bill-field"><span>{{ t('vendorPlan.bankName') }}</span><input v-model.trim="account.bankName" required maxlength="120" autocomplete="off" data-testid="account-bank" /></label>
      <label class="bill-field">
        <span>{{ t('vendorPlan.account') }}</span>
        <input v-model.trim="account.account" required maxlength="34" autocomplete="off" :aria-invalid="wrongNumber" data-testid="account-number" />
        <small :class="wrongNumber ? 'error' : 'muted'">{{ t('adminBilling.accountFormat') }}</small>
      </label>
      <div class="bill-actions">
        <span v-if="saved" class="ok" role="status">{{ t('vendorPlan.saved') }}</span>
        <button type="submit" class="bill-save" :disabled="busy">{{ t('vendorPlan.saveCompany') }}</button>
      </div>
    </form>
  </section>
</template>

<script setup>
/** Ivy's own account, printed on what firms pay from. Without it only the card is offered (AG-18). */
import { onMounted, reactive, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { adminBillingService } from '@/services/agencyPlan.service'
import { getErrorMessage } from '@/services/apiError'

const { t } = useI18n()
const account = reactive({ payee: '', bankName: '', account: '' })
const loaded = ref(false)
const entered = ref(false)
const busy = ref(false)
const saved = ref(false)
const wrongNumber = ref(false)
const error = ref('')

function show(found) {
  if (found?.account) Object.assign(account, found)
  entered.value = Boolean(found?.account)
}

async function load() {
  try {
    show(await adminBillingService.account())
    loaded.value = true
  } catch (e) {
    error.value = getErrorMessage(e)
  }
}

async function save() {
  busy.value = true
  saved.value = false
  wrongNumber.value = false
  error.value = ''
  try {
    show(await adminBillingService.saveAccount({ ...account }))
    saved.value = true
  } catch (e) {
    wrongNumber.value = Boolean(e?.validationErrors?.account)
    error.value = getErrorMessage(e)
  } finally {
    busy.value = false
  }
}

onMounted(load)
</script>

<style scoped src="./billing-panel.css"></style>
