<template>
  <div class="agency-reports">
    <PageHead :title="t('agencyScreens.reports.title')" :subtitle="t('agencyScreens.reports.subtitle')">
      <template #actions>
        <button type="button" class="btn btn-ghost btn-sm" :disabled="!rows.length || backwards || loading" @click="exportCsv">
          {{ t('agencyScreens.reports.export') }}
        </button>
      </template>
    </PageHead>

    <form class="report-filters" @submit.prevent>
      <label><span>{{ t('agencyScreens.reports.from') }}</span><input v-model="filters.dateFrom" type="date" :max="filters.dateTo || undefined" data-testid="report-from" /></label>
      <label><span>{{ t('agencyScreens.reports.to') }}</span><input v-model="filters.dateTo" type="date" :min="filters.dateFrom || undefined" data-testid="report-to" /></label>
      <label>
        <span>{{ t('agencyWork.table.lead') }}</span>
        <select v-model="filters.leadId">
          <option value="">{{ t('agencyWork.events.allLeads') }}</option>
          <option v-for="person in leads" :key="person.id" :value="person.id">{{ person.name || '—' }}</option>
        </select>
      </label>
      <div class="presets">
        <button v-for="preset in PRESETS" :key="preset" type="button" class="btn btn-ghost btn-sm" @click="choose(preset)">{{ t(`agencyScreens.reports.preset.${preset}`) }}</button>
      </div>
    </form>
    <p v-if="backwards" class="error" role="alert">{{ t('agencyScreens.reports.backwards') }}</p>
    <p v-else class="quiet-note period" aria-live="polite">{{ periodLine }}</p>

    <p v-if="exportError" class="error" role="alert">{{ exportError }}</p>
    <p v-if="error" class="error" role="alert">
      {{ t('agencyScreens.reports.failed') }} {{ error }}
      <button type="button" class="btn btn-ghost btn-sm" @click="load">{{ t('directory.retry') }}</button>
    </p>
    <p v-else-if="loading && !rows.length" class="quiet-note">{{ t('common.loading') }}</p>

    <template v-else-if="!backwards">
      <div class="kpis report-kpis">
        <RouterLink class="kpi" :to="listOf({ status: 'ACTIVE' })" data-testid="report-active">
          <span>{{ t('agencyScreens.reports.kpiActive') }}</span>
          <strong>{{ report.active }}</strong>
          <small>{{ t('agencyScreens.reports.def.active') }}</small>
        </RouterLink>
        <RouterLink class="kpi" :to="listOf({ status: 'DRAFT' })" data-testid="report-drafts">
          <span>{{ t('agencyScreens.reports.kpiDrafts') }}</span>
          <strong>{{ report.drafts }}</strong>
          <small>{{ t('agencyScreens.reports.def.drafts') }}</small>
        </RouterLink>
        <RouterLink class="kpi" :to="listOf()" data-testid="report-rsvp">
          <span>{{ t('agencyScreens.reports.kpiRsvp') }}</span>
          <strong>{{ report.rate == null ? '—' : `${report.rate}%` }}</strong>
          <small>{{ report.rate == null ? t('agencyScreens.reports.noGuests') : t('agencyScreens.reports.kpiRsvpNote', { answered: report.answered, invited: report.invited }) }}</small>
        </RouterLink>
        <RouterLink :class="['kpi', { danger: report.overdue > 0 }]" :to="listOf({ status: 'ACTIVE' })" data-testid="report-overdue">
          <span>{{ t('agencyScreens.reports.kpiOverdue') }}</span>
          <strong>{{ report.overdue }}</strong>
          <small>{{ t('agencyScreens.reports.def.overdue') }}</small>
        </RouterLink>
        <RouterLink class="kpi" :to="listOf()" data-testid="report-spent">
          <span>{{ t('agencyScreens.reports.kpiSpent') }}</span>
          <strong class="money">{{ money(report.spent) }}</strong>
          <small>{{ report.spent ? t('agencyScreens.reports.kpiSpentNote', { amount: money(report.planned) }) : t('agencyScreens.reports.noBudget') }}</small>
        </RouterLink>
      </div>

      <div class="two-col">
        <section class="card">
          <h3>{{ t('agencyScreens.reports.byMonth') }}</h3>
          <p class="lede">{{ t('agencyScreens.reports.byMonthHint') }}</p>
          <div v-if="report.months.length" class="bars" role="img" :aria-label="t('agencyScreens.reports.byMonth')">
            <div v-for="point in report.months" :key="point.month" class="bar">
              <b>{{ point.count }}</b>
              <i :style="{ height: `${barHeight(point.count)}px` }"></i>
              <span>{{ monthLabel(point.month) }}</span>
            </div>
          </div>
          <p v-else class="quiet-note">{{ t('agencyScreens.reports.noMonths') }}</p>
          <p v-if="report.undated" class="quiet-note">{{ t('agencyScreens.reports.undated', { n: report.undated }) }}</p>
        </section>

        <section class="card" data-testid="report-now">
          <h3>{{ t('agencyScreens.reports.intervention') }}</h3>
          <p class="lede">{{ t('agencyScreens.reports.interventionHint') }}</p>
          <p v-if="!kpis" class="quiet-note">{{ t('agencyScreens.reports.nowUnavailable') }}</p>
          <ul v-else class="lines">
            <li v-for="line in nowLines" :key="line.key" class="line">
              <div>
                <b>{{ line.text }}</b>
                <small>{{ line.note }}</small>
              </div>
              <RouterLink class="btn btn-ghost btn-sm" :to="line.to">{{ t('agencyScreens.reports.open') }}</RouterLink>
            </li>
          </ul>
        </section>
      </div>

      <p class="quiet-note">{{ t('agencyScreens.reports.note') }}</p>
    </template>
  </div>
</template>

<script setup>
/**
 * The agency's reports (2026 agency design, "Извештаи").
 *
 * <p>Only numbers the agency's own data can back: events, RSVP answers,
 * overdue work and budget against recorded expenses. Revenue, client payments
 * and margin are not here — they need financial data Ivy does not hold, and
 * the page says so rather than showing a guess.
 *
 * <p>Every figure is counted from the rows of the chosen period, and opens
 * the list with the same filters; the file is asked for with them too, so the
 * three cannot disagree (AG-118). What needs attention is the board's own
 * count for today, whatever period is chosen, and says so.
 */
import { computed, onMounted, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { RouterLink, useRoute } from 'vue-router'
import PageHead from '@/components/dashboard/shell/PageHead.vue'
import { agencyWorkspaceService } from '@/services/agencyWorkspace.service'
import { getErrorMessage } from '@/services/apiError'
import { formatDay, formatMoney } from '@/utils/agencyFormat.js'
import { boardLinks } from '@/utils/agencyBoardLinks.js'
import { useAgencyPreferences } from '@/composables/useAgencyPreferences'
import { useAgencyReport } from '@/composables/useAgencyReport'
import { localToday } from '@/composables/useLeadPipeline'

/** The tallest bar, in pixels. */
const CHART_HEIGHT = 130
const PRESETS = ['month', 'year', 'all']

const { t, locale } = useI18n()

/** Each currency has its own total; the agency's own stands in where none is known (AG-46). */
const { currency, load: loadPreferences } = useAgencyPreferences()
loadPreferences()
const route = useRoute()
const lang = computed(() => route.params.lang || 'mk')
const { filters, query, rows, leads, loading, error, backwards, load, report } = useAgencyReport()

const listOf = (more = {}) => ({ path: `/${lang.value}/agency/events`, query: { ...query.value, ...more } })
const money = (amounts) => (amounts
  ? amounts.map((one) => formatMoney(one.amount, one.currency || currency.value, locale.value)).join(' + ')
  : '—')

function choose(preset) {
  const today = localToday()
  const [year, month] = today.split('-')
  const lastDay = new Date(Number(year), Number(month), 0).getDate()
  const [from, to] = {
    month: [`${year}-${month}-01`, `${year}-${month}-${lastDay}`],
    year: [`${year}-01-01`, `${year}-12-31`],
    all: ['', ''],
  }[preset]
  Object.assign(filters, { dateFrom: from, dateTo: to })
}

const periodLine = computed(() => {
  const { dateFrom: from, dateTo: to } = filters
  if (!from && !to) return t('agencyScreens.reports.periodAll')
  return t('agencyScreens.reports.periodOf', {
    from: from ? formatDay(from, locale.value) : '…',
    to: to ? formatDay(to, locale.value) : '…',
  })
})

const maxCount = computed(() => Math.max(1, ...report.value.months.map((point) => point.count)))
const barHeight = (count) => Math.max(4, Math.round((count / maxCount.value) * CHART_HEIGHT))
const monthLabel = (month) => new Date(`${month}-01T12:00:00`).toLocaleDateString(locale.value, { month: 'short', year: '2-digit' })

/** Null until read, and when it could not be: never a row of zeros. */
const kpis = ref(null)
const nowLines = computed(() => {
  const links = boardLinks(lang.value, true)
  const { overdueTasks = 0, awaitingRsvp = 0, overBudgetEvents } = kpis.value
  const over = overBudgetEvents ?? 0
  return [
    { key: 'overdue', text: t('agencyScreens.reports.overdueLine', { n: overdueTasks }), note: t('agencyScreens.reports.rsvpLineNote'), to: links.overdue },
    { key: 'rsvp', text: t('agencyScreens.reports.rsvpLine', { n: awaitingRsvp }), note: t('agencyScreens.reports.rsvpLineNote'), to: links.active },
    { key: 'budget', text: t('agencyScreens.reports.budgetLine', { n: over }, over), note: t('agencyScreens.reports.budgetLineNote'), to: links.overBudget },
  ]
})

onMounted(() => {
  load()
  agencyWorkspaceService.home()
    .then((response) => { kpis.value = (response?.data?.data ?? response?.data)?.kpis ?? null })
    .catch(() => { kpis.value = null })
})

/** Built on the server from the same rows, with the same filters. A failure leaves the figures where they are. */
const exportError = ref('')
async function exportCsv() {
  exportError.value = ''
  try {
    const blob = await agencyWorkspaceService.exportEvents(query.value)
    const period = [filters.dateFrom, filters.dateTo].filter(Boolean).join('_') || localToday()
    saveFile(blob, `agency-report-${period}.csv`)
  } catch (failure) {
    exportError.value = getErrorMessage(failure)
  }
}

function saveFile(blob, filename) {
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = filename
  link.click()
  URL.revokeObjectURL(url)
}
</script>

<style scoped src="../../components/agency/agency-panels.css"></style>

<style scoped>
/* `.kpis`, `.kpi` and `.card` are the design's, in `ivy/dash.css`. */
.kpis.report-kpis {
  grid-template-columns: repeat(auto-fit, minmax(190px, 1fr));
}

a.kpi {
  color: inherit;
  font-family: var(--ui);
  text-decoration: none;
}

.report-filters {
  display: flex;
  flex-wrap: wrap;
  align-items: flex-end;
  gap: 12px;
}

.report-filters label {
  display: grid;
  flex: 1 1 150px;
  gap: 6px;
  max-width: 260px;
  color: var(--ink-3);
  font-size: 12.5px;
  font-weight: 700;
}

.report-filters input,
.report-filters select {
  width: 100%;
  min-width: 0;
  min-height: 44px;
  padding: 0 12px;
  border: 1px solid var(--line);
  border-radius: 10px;
  background: var(--card);
  color: var(--ink);
  font: inherit;
  font-size: 14px;
  font-weight: 400;
}

.presets {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}

.quiet-note.period {
  margin: 10px 0 14px;
}

.kpi.danger strong {
  color: var(--rose-ink);
}

.kpi strong.money {
  font-size: 22px;
}

.two-col {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 16px;
}

.card h3 {
  margin: 0 0 4px;
  font-size: 19px;
}

.bars {
  display: flex;
  align-items: flex-end;
  gap: 18px;
  height: 180px;
  padding-top: 8px;
  border-bottom: 1px solid var(--line);
}

.bar {
  flex: 1;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: flex-end;
  gap: 6px;
  height: 100%;
}

.bar i {
  display: block;
  width: 60%;
  max-width: 44px;
  border-radius: 6px 6px 2px 2px;
  background: var(--ivy);
}

.bar b {
  font-size: 13px;
}

.bar span {
  color: var(--ink-3);
  font-size: 12px;
}

.quiet-note {
  margin-top: 14px;
  color: var(--ink-3);
  font-size: 12.5px;
}

.error {
  color: var(--rose-ink);
}

@media (max-width: 560px) {
  .report-filters label {
    max-width: none;
  }

  .bars {
    gap: 6px;
  }

  .bar span {
    font-size: 10.5px;
  }
}

@media (max-width: 900px) {
  .two-col {
    grid-template-columns: 1fr;
  }
}
</style>
