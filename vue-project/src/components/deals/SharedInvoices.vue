<template>
  <section v-if="invoices.length" class="invoices" data-testid="shared-invoices">
    <h4>{{ t('finance.papers.title') }}</h4>
    <p v-if="error" class="error" role="alert">{{ error }}</p>
    <ul>
      <li v-for="one in invoices" :key="one.id">
        <span>{{ t(`finance.papers.kinds.${one.kind}`) }} {{ one.number }} · {{ money(one.amount, one.currency) }} · {{ dayText(one.issuedOn, locale) }}</span>
        <button type="button" class="deal-btn" :disabled="busy" @click="run(() => jobMoneyService.invoice(bookingId, one.id), (blob) => saveBlob(blob, one.fileName))">{{ t('finance.papers.download') }}</button>
      </li>
    </ul>
  </section>
</template>

<script setup>
/** Invoices a vendor shared with its customer (VD-59). Without them the booking says everything it said before. */
import { ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { dayText } from '@/composables/useAdminNames'
import { useFinance } from '@/composables/useFinance'
import { saveBlob } from '@/composables/useGuestImport'
import { jobMoneyService } from '@/services/jobMoney.service'

const props = defineProps({ bookingId: { type: String, required: true } })
const { t, locale } = useI18n()
const { busy, error, run, money } = useFinance()
const invoices = ref([])
watch(() => props.bookingId, async (id) => {
  const read = await jobMoneyService.invoices(id).catch(() => [])
  if (id === props.bookingId) invoices.value = Array.isArray(read) ? read : []
}, { immediate: true })
</script>

<style scoped src="./deals.css"></style>
<style scoped>
.invoices { display: grid; gap: 8px; margin-top: 12px; }
h4, p { margin: 0; }
ul { display: grid; gap: 8px; margin: 0; padding: 0; list-style: none; }
li { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 6px 12px; overflow-wrap: anywhere; }
.error { color: var(--rose-ink); }
</style>
