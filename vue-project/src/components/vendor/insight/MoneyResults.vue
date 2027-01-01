<template>
  <section class="card" aria-labelledby="results-title" data-testid="results">
    <div class="head">
      <h3 id="results-title">{{ t('moneyResults.title') }}</h3>
      <button v-if="can('vendor:finance-export') && seen?.lines.length" type="button" class="btn btn-ghost btn-sm" :disabled="saving" @click="save">{{ t('moneyResults.export') }}</button>
    </div>
    <p class="lede">{{ t('moneyResults.hint') }}</p>
    <p v-if="error" class="error" role="alert">{{ error }}</p>
    <template v-if="seen">
      <div v-if="seen.months.length" class="scroll">
        <table>
          <thead><tr><th scope="col">{{ t('moneyResults.month') }}</th><th v-for="what in WHAT" :key="what" scope="col">{{ t(`moneyResults.what.${what}`) }}</th></tr></thead>
          <tbody>
            <tr v-for="one in seen.months" :key="one.month + one.currency">
              <th scope="row">{{ monthText(one.month) }} · {{ one.currency }}</th>
              <td v-for="what in WHAT" :key="what">
                <button v-if="Number(one[FIELD[what]])" type="button" class="sum" :aria-pressed="isPicked(one, what)" @click="pick(one, what)">{{ formatMoney(one[FIELD[what]], one.currency, locale) }}</button>
                <span v-else>{{ formatMoney(0, one.currency, locale) }}</span>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
      <p v-else class="lede">{{ t('vendorWork.insights.noData') }}</p>
      <template v-if="picked">
        <h4>{{ t(`moneyResults.what.${picked.what}`) }} · {{ monthText(picked.month) }} · {{ picked.currency }}</h4>
        <ul class="lines" data-testid="results-rows">
          <li v-for="(line, index) in rows" :key="index" class="line">
            <RouterLink :to="{ name: 'vendor.job', params: { lang: locale, bookingId: line.bookingId } }"><b>{{ line.title || t('deals.booking') }}</b><small>{{ dayText(line.day, locale) }}</small></RouterLink>
            <b>{{ formatMoney(line.amount, line.currency, locale) }}</b>
          </li>
        </ul>
      </template>
    </template>
  </section>
</template>

<script setup>
/** Agreed, received and owed, by month and currency; each sum opens the rows it is made of (VD-64). */
import { computed, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { dayText } from '@/composables/useAdminNames'
import { saveBlob } from '@/composables/useGuestImport'
import { usePrivileges } from '@/composables/usePrivileges'
import { getErrorMessage } from '@/services/apiError'
import { vendorNumbersService } from '@/services/vendorNumbers.service'
import { formatMoney } from '@/utils/agencyFormat.js'

const WHAT = ['AGREED', 'RECEIVED', 'OPEN']
const FIELD = { AGREED: 'agreed', RECEIVED: 'received', OPEN: 'open' }

const props = defineProps({ from: { type: String, required: true }, to: { type: String, required: true } })
const { t, locale } = useI18n()
const { can } = usePrivileges()
const seen = ref(null)
const picked = ref(null)
const error = ref('')
const saving = ref(false)

const monthText = (month) => month.split('-').reverse().join('.')
const isPicked = (one, what) => picked.value?.month === one.month && picked.value?.currency === one.currency && picked.value?.what === what
const pick = (one, what) => { picked.value = isPicked(one, what) ? null : { month: one.month, currency: one.currency, what } }
const rows = computed(() => seen.value.lines.filter((line) => line.what === picked.value.what && line.currency === picked.value.currency && line.day.startsWith(picked.value.month)))

async function save() {
  saving.value = true
  error.value = ''
  try {
    saveBlob(await vendorNumbersService.resultsFile(props.from, props.to), `ivy-${props.from}-${props.to}.csv`)
  } catch (failure) {
    error.value = getErrorMessage(failure)
  } finally {
    saving.value = false
  }
}

watch(() => [props.from, props.to], async ([from, to]) => {
  picked.value = null
  try {
    const found = await vendorNumbersService.results(from, to)
    if (from !== props.from || to !== props.to) return
    seen.value = found
    error.value = ''
  } catch (failure) {
    error.value = getErrorMessage(failure)
  }
}, { immediate: true })
</script>

<style scoped src="../../agency/agency-panels.css"></style>
<style scoped src="./numbers.css"></style>
<style scoped>
.head { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 10px; }
h4 { margin: 16px 0 4px; font-size: 15px; }
.sum { min-height: 32px; padding: 0 4px; border: 0; background: none; color: inherit; font: inherit; text-decoration: underline; text-underline-offset: 3px; cursor: pointer; }
.sum[aria-pressed='true'] { font-weight: 700; }
.line a { min-width: 0; color: inherit; overflow-wrap: anywhere; }
</style>
