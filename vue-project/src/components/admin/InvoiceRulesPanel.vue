<template>
  <section class="next" aria-labelledby="invoice-rules-title" data-testid="invoice-rules">
    <h2 id="invoice-rules-title" class="title">{{ t('adminDocs.rulesTitle') }}</h2>
    <p class="muted">{{ t('adminDocs.rulesIntro') }}</p>
    <p v-if="error" class="error" role="alert">{{ error }}</p>
    <form v-if="rules" class="bill-form" @submit.prevent="save">
      <label class="bill-check"><input v-model="rules.active" type="checkbox" data-testid="rules-active" /> {{ t('adminDocs.active') }}</label>
      <label class="bill-field"><span>{{ t('adminDocs.prefix') }}</span><input v-model.trim="rules.prefix" maxlength="10" data-testid="rules-prefix" /></label>
      <label class="bill-field"><span>{{ t('adminDocs.nextNumber') }}</span><input v-model.number="rules.nextNumber" type="number" min="1" step="1" required data-testid="rules-next" /></label>
      <p v-if="rules.active" data-testid="rules-example">{{ t('adminDocs.example', { number: `${rules.prefix}${rules.nextNumber}/${new Date().getFullYear()}` }) }}</p>
      <label class="bill-check"><input v-model="rules.vatPayer" type="checkbox" data-testid="rules-vat" /> {{ t('adminDocs.vatPayer') }}</label>
      <template v-if="rules.vatPayer">
        <label class="bill-field"><span>{{ t('adminDocs.vatNumber') }}</span><input v-model.trim="rules.vatNumber" maxlength="15" required placeholder="MK…" /></label>
        <label class="bill-field"><span>{{ t('adminDocs.vatRate') }}</span><input v-model.number="rules.vatRate" type="number" min="0" max="50" step="1" required /></label>
      </template>
      <div class="bill-actions">
        <span v-if="saved" class="ok" role="status">{{ t('vendorPlan.saved') }}</span>
        <button type="submit" class="bill-save" :disabled="busy">{{ t('adminDocs.saveRules') }}</button>
      </div>
    </form>
  </section>
</template>

<script setup>
/** How Ivy's invoices to firms are numbered and taxed. Off until the accountant confirms it (AG-21). */
import { onMounted, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { documentsService } from '@/services/documents.service'
import { getErrorMessage } from '@/services/apiError'

const { t } = useI18n()
const rules = ref(null)
const busy = ref(false)
const saved = ref(false)
const error = ref('')

async function run(ask) {
  busy.value = true
  saved.value = false
  error.value = ''
  try {
    rules.value = { ...(await ask()) }
    return true
  } catch (e) {
    error.value = getErrorMessage(e)
    return false
  } finally {
    busy.value = false
  }
}

async function save() {
  saved.value = await run(() => documentsService.saveRules(rules.value))
}

onMounted(() => run(() => documentsService.rules()))
</script>

<style scoped src="./billing-panel.css"></style>
<style scoped>
.next { margin-top: 32px; padding-top: 24px; border-top: 1px solid var(--line); }
</style>
