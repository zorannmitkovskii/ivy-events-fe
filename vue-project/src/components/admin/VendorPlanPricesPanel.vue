<template>
  <section aria-labelledby="vendor-plan-prices-title" data-testid="vendor-plan-prices">
    <div class="head">
      <div>
        <h2 id="vendor-plan-prices-title" class="title">{{ t('vendorPlan.admin.pricesTitle') }}</h2>
        <p class="muted">{{ t('vendorPlan.admin.pricesIntro') }}</p>
      </div>
    </div>
    <p v-if="error" class="error" role="alert">{{ error }}</p>
    <p v-if="loading" class="muted">{{ t('vendorPlan.loading') }}</p>
    <form v-else class="prices" @submit.prevent="save">
      <table class="table">
        <thead>
          <tr>
            <th>{{ t('vendorPlan.admin.plan') }}</th>
            <th>{{ t('vendorPlan.admin.period') }}</th>
            <th>{{ t('vendorPlan.admin.price') }}</th>
            <th>{{ t('vendorPlan.admin.active') }}</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="row in rows" :key="`${row.plan}:${row.period}`">
            <td>{{ row.plan }}</td>
            <td>{{ t(`vendorPlan.period.${row.period}`) }}</td>
            <td>
              <template v-if="row.period === 'YEAR'"><b :data-testid="`price-${row.plan}-YEAR`">{{ planMoney(yearOf(row)) }}</b></template>
              <input v-else v-model.number="row.price" type="number" min="1" step="1" required
                     :data-testid="`price-${row.plan}-${row.period}`" :aria-label="`${row.plan} ${row.period}`" />
              {{ row.currency }}
            </td>
            <td><input v-model="row.active" type="checkbox" :aria-label="t('vendorPlan.admin.active')" /></td>
          </tr>
        </tbody>
      </table>
      <p class="muted small">{{ t('vendorPlan.admin.pricesNote') }}</p>
      <div class="actions">
        <span v-if="saved" class="ok">{{ t('vendorPlan.saved') }}</span>
        <button type="submit" class="btn-main" :disabled="busy" data-testid="prices-save">{{ t('vendorPlan.admin.savePrices') }}</button>
      </div>
    </form>
  </section>
</template>

<script setup>
/** TD-12 §5: Admin → Packages → "Plans for vendors": the prices, with VAT. */
import { onMounted, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { adminVendorPlanService, unwrapPlan } from '@/services/vendorPlan.service'
import { getErrorMessage } from '@/services/apiError'
import { planMoney, YEAR_IN_MONTHS } from '@/utils/planMoney'

const { t } = useI18n()
/** A year is never typed: it is ten months of the same plan. */
const yearOf = (year) => YEAR_IN_MONTHS * (rows.value.find((row) => row.plan === year.plan && row.period === 'MONTH')?.price || 0)
const rows = ref([])
const loading = ref(true)
const busy = ref(false)
const saved = ref(false)
const error = ref('')

async function load() {
  loading.value = true
  try {
    rows.value = (unwrapPlan(await adminVendorPlanService.prices()) ?? []).map((row) => ({ ...row }))
    error.value = ''
  } catch (e) {
    error.value = getErrorMessage(e)
  } finally {
    loading.value = false
  }
}

async function save() {
  busy.value = true
  saved.value = false
  try {
    rows.value = (unwrapPlan(await adminVendorPlanService.savePrices(rows.value)) ?? []).map((row) => ({ ...row }))
    saved.value = true
    error.value = ''
  } catch (e) {
    error.value = getErrorMessage(e)
  } finally {
    busy.value = false
  }
}

onMounted(load)
</script>

<style scoped>
.head { display: flex; justify-content: space-between; gap: 12px; margin-bottom: 12px; }
.title { margin: 0 0 4px; font-size: 18px; }
.muted { color: var(--ink-3); }
.small { font-size: 13px; }
.table { width: 100%; border-collapse: collapse; }
.table th, .table td { padding: 10px 12px; text-align: left; border-bottom: 1px solid var(--sunken); }
.table input[type='number'] { width: 110px; }
.actions { display: flex; justify-content: flex-end; align-items: center; gap: 12px; margin-top: 12px; }
.error { color: #b00020; }
.ok { color: var(--brand-main); font-weight: 600; }
</style>
