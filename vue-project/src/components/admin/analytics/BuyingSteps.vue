<template>
  <section class="buying" data-testid="buying-steps">
    <h2>{{ t('siteAnalytics.buying.title') }}</h2>
    <p class="hint">{{ t('siteAnalytics.buying.hint', { min: MIN_VISITS }) }}</p>
    <p v-if="!products.length" class="hint">{{ t('siteAnalytics.paths.empty') }}</p>
    <div v-for="row in products" :key="row.name" class="product" :data-testid="`buying-${row.name}`">
      <h3>{{ t(`siteAnalytics.products.${row.name}`) }}</h3>
      <ol>
        <li v-for="(step, i) in STEPS" :key="step">
          <span>{{ t(`siteAnalytics.paths.cols.${step}`) }}</span>
          <b>{{ row[step].toLocaleString() }}</b>
          <small v-if="i > 0">{{ shareOf(row[step], row[STEPS[i - 1]]) }}</small>
        </li>
      </ol>
    </div>

    <h2 class="second">{{ t('siteAnalytics.orders.title') }}</h2>
    <p class="hint">{{ t('siteAnalytics.orders.hint') }}</p>
    <p v-if="!orders.length" class="hint">{{ t('siteAnalytics.orders.empty') }}</p>
    <div v-else class="scroll" tabindex="0" role="region" :aria-label="t('siteAnalytics.orders.title')">
      <table data-testid="buying-orders">
        <thead>
          <tr>
            <th scope="col">{{ t('siteAnalytics.orders.product') }}</th>
            <th v-for="col in ORDER_COLS" :key="col" scope="col" class="num">{{ t(`siteAnalytics.orders.${col}`) }}</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="row in orders" :key="row.product">
            <th scope="row">{{ t(`siteAnalytics.products.${row.product}`) }}</th>
            <td v-for="col in ORDER_COLS" :key="col" class="num">{{ row[col].toLocaleString() }}</td>
          </tr>
        </tbody>
      </table>
    </div>
  </section>
</template>

<script setup>
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'

/**
 * At which step buyers are lost (WEB-01). Two counts, kept apart: the steps are
 * visits that accepted cookies, the orders are the payment records themselves.
 */
const props = defineProps({ paths: { type: Array, default: () => [] }, orders: { type: Array, default: () => [] } })
const { t } = useI18n()

/** Fewer visits than this at the step before, and a share says more about chance than about the page. */
const MIN_VISITS = 20
const STEPS = ['prices', 'chosen', 'signedIn', 'summaries', 'checkouts', 'published']
const ORDER_COLS = ['started', 'paid', 'refused', 'waiting']

const products = computed(() => props.paths.filter(({ by }) => by === 'product'))

/** "12 of 40 (30%)"; a package can be picked in an earlier visit, and then there is no share of this one. */
function shareOf(now, before) {
  if (before < MIN_VISITS) return t('siteAnalytics.buying.few', { before })
  if (now > before) return t('siteAnalytics.buying.earlier')
  return t('siteAnalytics.buying.share', { now, before, pct: Math.round((now / before) * 100) })
}
</script>

<style scoped>
.buying {margin:0 0 24px}
h2 {margin:0 0 4px;font-size:16px}
h2.second {margin-top:24px}
h3 {margin:12px 0 6px;font-size:15px}
.hint {margin:0 0 12px;font-size:14px;color:var(--ink-2)}
ol {display:grid;grid-template-columns:repeat(6,minmax(0,1fr));gap:8px;margin:0;padding:0;list-style:none}
li {display:flex;flex-direction:column;gap:2px;padding:10px 12px;border:1px solid var(--line);border-radius:8px;font-size:14px;color:var(--ink-2)}
li b {font-size:20px;font-weight:600;color:var(--ink)}
li small {font-size:13px}
.scroll {overflow-x:auto}
table {width:100%;border-collapse:collapse;font-size:14px}
th, td {padding:8px 10px;border-bottom:1px solid var(--line);text-align:left;font-weight:400}
.num {text-align:right;font-variant-numeric:tabular-nums}
@media (max-width:900px) {
  ol {grid-template-columns:1fr}
  li {display:grid;grid-template-columns:1fr auto}
  li small {grid-column:1 / -1}
}
</style>
