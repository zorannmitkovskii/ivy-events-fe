<template>
  <ul class="survey">
    <li v-for="line in lines" :key="line.key"><span>{{ t(`${words}Closing.${line.key}`) }}</span><b>{{ line.value }}</b></li>
  </ul>
</template>

<script setup>
/** What an agency still has open, for its owner and for the administrator alike (AG-124). */
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { formatMoney } from '@/utils/agencyFormat.js'

const props = defineProps({
  survey: { type: Object, required: true },
  /** Which words: an agency's, or a vendor's business profile (VD-77). */
  words: { type: String, default: 'agency' },
})
const { t, locale } = useI18n()
const money = (amounts) => amounts.map((one) => formatMoney(one.amount, one.currency, locale.value)).join(' + ') || '0'
const lines = computed(() => {
  const all = props.survey
  if (props.words === 'vendor') {
    return [...['openRequests', 'jobs', 'held', 'agencyServices', 'contracts', 'deliveries'].map((key) => ({ key, value: all[key] })),
      { key: 'owed', value: money(all.owed) }, { key: 'late', value: money(all.late) }, { key: 'paidServices', value: all.paidServices }]
  }
  return [...['activeEvents', 'clientsEvents', 'openRequests', 'clients', 'documents', 'contracts'].map((key) => ({ key, value: all[key] })),
    { key: 'owedByClients', value: money(all.owedByClients) }, { key: 'owedToVendors', value: money(all.owedToVendors) },
    { key: 'paidServices', value: all.paidServices }, { key: 'plan', value: all.plan || '—' }]
})
</script>

<style scoped>
.survey { max-width: 560px; margin: 10px 0; padding: 0; list-style: none; }
.survey li { display: flex; justify-content: space-between; gap: 14px; padding: 8px 0; border-bottom: 1px solid var(--line); font-size: 14px; }
.survey b { text-align: right; }
</style>
