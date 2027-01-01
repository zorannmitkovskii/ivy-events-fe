<template>
  <section class="card money" data-testid="space-money">
    <h2>{{ t('finance.client.title') }}</h2>
    <div v-if="now.waiting" class="asks" data-testid="space-price">
      <p>{{ t(now.total == null ? 'finance.client.proposed' : 'finance.client.changed', { total: money(now.waiting.total, now.waiting.currency) }) }}</p>
      <button v-if="may" type="button" class="btn btn-primary btn-sm" :disabled="busy" data-testid="price-accept" @click="$emit('accept', now.waiting)">{{ t('finance.client.accept') }}</button>
      <p v-else-if="!preview" class="quiet">{{ t('clientSpace.onlyLook') }}</p>
    </div>
    <dl v-if="now.total != null">
      <div><dt>{{ t('finance.client.total') }}</dt><dd>{{ money(now.total, now.currency) }}</dd></div>
      <div><dt>{{ t('finance.client.paid') }}</dt><dd>{{ money(now.received, now.currency) }}</dd></div>
      <div v-if="now.returned > 0"><dt>{{ t('finance.client.returned') }}</dt><dd>{{ money(now.returned, now.currency) }}</dd></div>
      <div class="left"><dt>{{ t('finance.client.left') }}</dt><dd data-testid="space-left">{{ money(now.left, now.currency) }}</dd></div>
    </dl>
    <InstalmentList :instalments="now.instalments" />
    <button v-if="!preview && now.total != null" type="button" class="btn btn-ghost btn-sm" :disabled="busy" @click="$emit('table')">{{ t('finance.client.table') }}</button>
    <template v-if="payments.invoices.length">
      <h3>{{ t('finance.client.invoices') }}</h3>
      <ul>
        <li v-for="one in payments.invoices" :key="one.id" class="invoice" data-testid="space-invoice">
          <span><b>{{ t(`finance.papers.kinds.${one.kind}`) }} {{ one.number }}</b> · {{ money(one.amount, one.currency) }}
            <small>{{ [one.issuer, dayText(one.issuedOn, locale), one.dueOn && `${t('finance.papers.due')}: ${dayText(one.dueOn, locale)}`].filter(Boolean).join(' · ') }}</small></span>
          <button v-if="!preview" type="button" class="btn btn-ghost btn-sm" :disabled="busy" @click="$emit('invoice', one)">{{ t('finance.papers.download') }}</button>
        </li>
      </ul>
    </template>
  </section>
</template>

<script setup>
/** What the client owes the agency, counted the same way on both sides (AG-98). Nothing here pays. */
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import InstalmentList from '@/components/finance/InstalmentList.vue'
import { dayText } from '@/composables/useAdminNames'
import { useFinance } from '@/composables/useFinance'

const props = defineProps({
  payments: { type: Object, required: true },
  may: { type: Boolean, default: false },
  preview: { type: Boolean, default: false },
  busy: { type: Boolean, default: false },
})
defineEmits(['accept', 'invoice', 'table'])
const { t, locale } = useI18n()
const { money } = useFinance()
const now = computed(() => props.payments.overview)
</script>

<style scoped>
.money { display: grid; grid-template-columns: minmax(0, 1fr); gap: 12px; padding: 18px; border: 1px solid var(--line, #ddd); border-radius: 16px; background: var(--card); }
h2, h3, p, dl { margin: 0; overflow-wrap: anywhere; }
h2 { font-size: 18px; }
h3 { font-size: 16px; }
dl { display: grid; gap: 8px; }
dl div, .invoice { display: flex; flex-wrap: wrap; align-items: baseline; justify-content: space-between; gap: 4px 12px; }
dd { margin: 0; font-weight: 600; }
.left { padding-top: 8px; border-top: 1px solid var(--line, #ddd); font-size: 17px; }
.asks { display: grid; gap: 10px; justify-items: start; padding: 12px; border: 1px solid var(--brand); border-radius: 12px; }
ul { display: grid; gap: 10px; margin: 0; padding: 0; list-style: none; }
.btn { justify-self: start; }
.quiet, small { color: var(--ink-3); font-size: 14px; }
small { display: block; }
</style>
