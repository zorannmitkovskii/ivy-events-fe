<template>
  <div class="agency-figures">
    <PageHead :title="t('agencyScreens.reports.title')" :subtitle="words('subtitle')">
      <template v-if="report.file" #actions>
        <button type="button" class="btn btn-ghost btn-sm" :disabled="!view || loading || busy || report.empty(view)" @click="exportCsv">{{ t('agencyScreens.reports.export') }}</button>
      </template>
    </PageHead>
    <ReportTabs :current="`agency.reports.${kind}`" />

    <form class="report-filters" @submit.prevent>
      <label><span>{{ t('agencyScreens.reports.from') }}</span><input v-model="filters.dateFrom" type="date" :max="filters.dateTo || undefined" data-testid="figures-from" /></label>
      <label><span>{{ t('agencyScreens.reports.to') }}</span><input v-model="filters.dateTo" type="date" :min="filters.dateFrom || undefined" data-testid="figures-to" /></label>
      <label v-if="report.choices">
        <span>{{ words('choice') }}</span>
        <select :value="filters.choice || report.chosen?.(view ?? {}) || ''" data-testid="figures-choice" @change="filters.choice = $event.target.value">
          <option v-if="!report.mustChoose" value="">{{ words('allChoices') }}</option>
          <option v-for="one in choices" :key="one.value" :value="one.value">{{ one.label }}</option>
        </select>
      </label>
      <div class="presets">
        <button v-for="preset in presets" :key="preset" type="button" class="btn btn-ghost btn-sm" @click="choose(preset)">{{ t(`agencyScreens.reports.preset.${preset}`) }}</button>
      </div>
    </form>
    <p v-if="backwards" class="error" role="alert">{{ t('agencyScreens.reports.backwards') }}</p>
    <p v-else-if="needsPeriod" class="error" role="alert">{{ t('agencyFigures.needsPeriod') }}</p>
    <p class="quiet-note">{{ words('explained') }}</p>
    <p v-if="fileError" class="error" role="alert">{{ fileError }}</p>

    <p v-if="error" class="error" role="alert">
      {{ t('agencyScreens.reports.failed') }} {{ error }}
      <button type="button" class="btn btn-ghost btn-sm" @click="load">{{ t('directory.retry') }}</button>
    </p>
    <p v-else-if="loading && !view" class="quiet-note">{{ t('common.loading') }}</p>
    <template v-else-if="view && !backwards && !needsPeriod">
      <p v-if="report.empty(view)" class="card" data-testid="figures-empty">{{ words('empty') }}</p>
      <template v-else>
        <ReportTable v-for="table in tables" :key="table.key" v-bind="tableProps(table)" :data-testid="`figures-${table.key}`" />
        <p v-for="note in notes" :key="note" class="quiet-note">{{ note }}</p>
      </template>
    </template>
  </div>
</template>

<script setup>
/**
 * One of the agency's reports whose lines open what they were counted from. The server
 * counts; one period and one choice hold for every line on the screen and in the file.
 */
import { computed, reactive, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRoute } from 'vue-router'
import PageHead from '@/components/dashboard/shell/PageHead.vue'
import ReportTable from '@/components/agency/reports/ReportTable.vue'
import ReportTabs from '@/components/agency/reports/ReportTabs.vue'
import { financeReport } from '@/components/agency/reports/financeReport.js'
import { requestsReport } from '@/components/agency/reports/requestsReport.js'
import { teamReport } from '@/components/agency/reports/teamReport.js'
import { vendorsReport } from '@/components/agency/reports/vendorsReport.js'
import { saveBlob } from '@/composables/useGuestImport'
import { localToday } from '@/composables/useLeadPipeline'
import { agencyWorkspaceService } from '@/services/agencyWorkspace.service'
import { getErrorMessage } from '@/services/apiError'
import { formatDay, formatMoney } from '@/utils/agencyFormat.js'

const REPORTS = { requests: requestsReport, team: teamReport, vendors: vendorsReport, finance: financeReport }
const props = defineProps({ kind: { type: String, required: true } })
const report = REPORTS[props.kind]

const { t, locale } = useI18n()
const words = (key) => t(`agencyFigures.${props.kind}.${key}`)
const route = useRoute()

const periodOf = (preset) => {
  const [year, month] = localToday().split('-')
  const lastDay = new Date(Number(year), Number(month), 0).getDate()
  return { month: [`${year}-${month}-01`, `${year}-${month}-${lastDay}`], year: [`${year}-01-01`, `${year}-12-31`], all: ['', ''] }[preset]
}
const [dateFrom, dateTo] = periodOf(report.preset)
const filters = reactive({ dateFrom, dateTo, choice: '' })
const presets = report.needsPeriod ? ['month', 'year'] : ['month', 'year', 'all']
function choose(preset) {
  const [from, to] = periodOf(preset)
  Object.assign(filters, { dateFrom: from, dateTo: to })
}
const backwards = computed(() => Boolean(filters.dateFrom && filters.dateTo && filters.dateFrom > filters.dateTo))
const needsPeriod = computed(() => Boolean(report.needsPeriod && !(filters.dateFrom && filters.dateTo)))

const view = ref(null)
const loading = ref(false)
const error = ref('')
let asked = 0
async function load() {
  if (backwards.value || needsPeriod.value) return
  const mine = ++asked
  loading.value = true
  error.value = ''
  try {
    const answer = await report.read(agencyWorkspaceService, { ...filters })
    // An answer to an older choice must not replace the newer one.
    if (mine === asked) view.value = answer?.data?.data ?? answer?.data
  } catch (failure) {
    if (mine === asked) error.value = getErrorMessage(failure)
  } finally {
    if (mine === asked) loading.value = false
  }
}
watch(filters, load, { immediate: true })

const tools = computed(() => ({
  t, lang: route?.params?.lang || 'mk', locale: locale.value,
  day: (iso) => formatDay(iso, locale.value),
  money: (amounts) => Object.entries(amounts).map(([currency, amount]) => formatMoney(amount, currency, locale.value)).join(' + ') || null,
}))
const choices = computed(() => (view.value && report.choices ? report.choices(view.value, tools.value) : []))
const tables = computed(() => report.tables(view.value, tools.value))
const notes = computed(() => report.notes?.(view.value, tools.value) ?? [])
const tableProps = ({ title, first, columns, lines }) => ({ title, first, columns, lines })

const busy = ref(false)
const fileError = ref('')
async function exportCsv() {
  busy.value = true
  fileError.value = ''
  try {
    saveBlob(await report.file(agencyWorkspaceService, { ...filters, choice: filters.choice || view.value.category }), `agency-${props.kind}-${localToday()}.csv`)
  } catch (failure) {
    fileError.value = getErrorMessage(failure)
  } finally {
    busy.value = false
  }
}
</script>

<style scoped src="../agency-panels.css"></style>
<style scoped src="./report-filters.css"></style>
