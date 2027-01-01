<template>
  <div class="traffic-page">
    <PageHeader :title="t('siteAnalytics.title')">
      <template #actions>
        <p class="sub">{{ t('siteAnalytics.subtitle') }}</p>
      </template>
    </PageHeader>

    <nav class="periods" :aria-label="t('siteAnalytics.periodLabel')">
      <template v-for="group in PERIOD_GROUPS" :key="group.key">
        <span class="group-label">{{ t('siteAnalytics.groups.' + group.key) }}</span>
        <button
          v-for="option in group.options"
          :key="option"
          type="button"
          class="chip"
          :class="{ active: period === option }"
          :aria-pressed="period === option"
          :data-track="'traffic-period-' + option"
          @click="period = option"
        >
          {{ t('siteAnalytics.periods.' + option) }}
        </button>
      </template>
    </nav>

    <p v-if="error" class="error" role="alert">{{ error }}</p>
    <p v-else-if="loading" class="muted">{{ t('siteAnalytics.loading') }}</p>

    <template v-if="report">
      <!--
        The window is printed above the figures rather than implied by the
        chosen chip. "Last week" means different things to different people and
        the dates end the argument before it starts.
      -->
      <p class="window">{{ windowLabel }}</p>

      <dl class="tiles">
        <div>
          <dt>{{ t('siteAnalytics.visits') }}</dt>
          <dd>{{ report.visitors.toLocaleString() }}</dd>
        </div>
        <div>
          <dt>{{ t('siteAnalytics.pageViews') }}</dt>
          <dd>{{ report.pageViews.toLocaleString() }}</dd>
        </div>
        <div>
          <dt>{{ t('siteAnalytics.clicks') }}</dt>
          <dd>{{ report.clicks.toLocaleString() }}</dd>
        </div>
        <div>
          <dt>{{ t('siteAnalytics.purchases') }}</dt>
          <dd>{{ report.purchases.toLocaleString() }}</dd>
        </div>
        <div>
          <dt>{{ t('siteAnalytics.revenue') }}</dt>
          <dd>{{ money(report.revenue) }}</dd>
        </div>
        <div>
          <dt>{{ t('siteAnalytics.conversion') }}</dt>
          <dd>{{ report.conversionRate }}%</dd>
        </div>
      </dl>

      <p class="muted hint" data-testid="traffic-visits-hint">{{ t('siteAnalytics.visitsHint') }}</p>
      <p class="muted hint">{{ t('siteAnalytics.purchasesHint') }}</p>

      <!--
        Median beside the average, never instead of it. One tab left open over a
        weekend pulls an average into nonsense, and the gap between the two is
        what tells a reader whether to trust either.
      -->
      <p class="dwell">
        {{ t('siteAnalytics.timeOnSite') }}:
        <strong>{{ duration(report.medianVisitMs) }}</strong>
        <span class="muted"> ({{ t('siteAnalytics.median') }})</span>
        <span class="muted"> · {{ duration(report.avgVisitMs) }} {{ t('siteAnalytics.average') }}</span>
      </p>

      <section class="tables">
        <TopTable :title="t('siteAnalytics.topPages')" :rows="report.topPages" />
        <TopTable :title="t('siteAnalytics.topClicks')" :rows="report.topClicks" />
        <TopTable :title="t('siteAnalytics.previousPage')" :hint="t('siteAnalytics.previousPageHint')"
                  :rows="report.topReferrers" :empty="t('siteAnalytics.noPreviousPage')" />
      </section>

      <!-- Which post brings customers: every source to its last step. -->
      <section class="sources" data-testid="traffic-sources">
        <h2>{{ t('siteAnalytics.sources.title') }}</h2>
        <p class="muted hint">{{ t('siteAnalytics.sources.hint') }}</p>
        <p class="muted hint">{{ t('siteAnalytics.sources.testHint', { tag: TEST_TAG }) }}</p>
        <p v-if="!report.sources?.length" class="muted">{{ t('siteAnalytics.sources.empty') }}</p>
        <div v-else class="scroll" tabindex="0" role="region" :aria-label="t('siteAnalytics.sources.title')">
          <table>
            <thead>
              <tr>
                <th scope="col">{{ t('siteAnalytics.sources.cols.name') }}</th>
                <th v-for="col in SOURCE_COLS" :key="col" scope="col" class="num">{{ t('siteAnalytics.sources.cols.' + col) }}</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="row in report.sources" :key="row.name">
                <th scope="row">
                  {{ row.name || t('siteAnalytics.sources.unknown') }}
                  <StatusPill v-if="isTestSource(row.name)" tone="neutral">{{ t('siteAnalytics.sources.test') }}</StatusPill>
                </th>
                <td v-for="col in SOURCE_COLS" :key="col" class="num">{{ col === 'revenue' ? money(row.revenue) : row[col].toLocaleString() }}</td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>

      <BuyingSteps :paths="report.paths" :orders="report.orders" />

      <!-- From the price list to publishing, an invitation and a gallery apart. -->
      <section class="sources" data-testid="traffic-paths">
        <h2>{{ t('siteAnalytics.paths.title') }}</h2>
        <p class="muted hint">{{ t('siteAnalytics.paths.hint') }} {{ pathsSince }}</p>
        <div v-if="report.paths?.length" class="scroll" tabindex="0" role="region" :aria-label="t('siteAnalytics.paths.title')">
          <table>
            <thead>
              <tr>
                <th scope="col">{{ t('siteAnalytics.paths.by') }}</th>
                <th v-for="col in PATH_COLS" :key="col" scope="col" class="num">{{ t('siteAnalytics.paths.cols.' + col) }}</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="row in cuts" :key="row.by + row.name">
                <th scope="row">{{ pathName(row) }}</th>
                <td v-for="col in PATH_COLS" :key="col" class="num">{{ (row[col] ?? 0).toLocaleString() }}</td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>

      <!-- Errors visitors ran into: the first place to look when a page loses people. -->
      <dl class="tiles errors" data-testid="traffic-errors">
        <div>
          <dt>{{ t('siteAnalytics.errors') }}</dt>
          <dd :class="{ bad: report.errors > 0 }">{{ (report.errors ?? 0).toLocaleString() }}</dd>
        </div>
        <div>
          <dt>{{ t('siteAnalytics.errorVisitors') }}</dt>
          <dd>{{ (report.errorVisitors ?? 0).toLocaleString() }}</dd>
        </div>
      </dl>
      <section class="tables">
        <TopTable :title="t('siteAnalytics.topErrors')" :rows="report.topErrors"
                  :empty="t('siteAnalytics.noErrors')" />
        <TopTable :title="t('siteAnalytics.topErrorPages')" :rows="report.topErrorPages"
                  :empty="t('siteAnalytics.noErrors')" />
      </section>
    </template>

    <section v-if="funnel" class="funnel" data-testid="traffic-funnel">
      <h2>{{ t('siteAnalytics.funnel.title') }}</h2>
      <p class="muted hint">{{ t('siteAnalytics.funnel.hint') }}</p>
      <p v-if="!funnelStarted" class="muted">{{ t('siteAnalytics.funnel.empty') }}</p>
      <ol v-else>
        <li v-for="(step, index) in funnel.steps" :key="step.step" :style="{ '--share': step.ofCreated + '%' }">
          <span class="step-name">{{ t('siteAnalytics.funnel.steps.' + step.step) }}</span>
          <strong class="step-count">{{ step.reached.toLocaleString() }}</strong>
          <span class="muted step-share">
            {{ t('siteAnalytics.funnel.ofCreated', { pct: step.ofCreated }) }}
            <!-- A share of nobody is not 0%: when the step before reached no one,
                 there is no share to show. -->
            <template v-if="index > 0 && funnel.steps[index - 1].reached > 0">· {{ t('siteAnalytics.funnel.ofPrevious', { pct: step.ofPrevious }) }}</template>
            <template v-else-if="index > 0">· —</template>
          </span>
        </li>
      </ol>
    </section>

    <section v-if="sessions" class="sessions" data-testid="traffic-sessions">
      <h2>{{ t('siteAnalytics.sessions.title') }}</h2>
      <p class="muted hint">{{ t('siteAnalytics.sessions.hint') }}</p>
      <p v-if="!sessions.length" class="muted">{{ t('siteAnalytics.sessions.empty') }}</p>
      <!--
        Native details/summary: keyboard and screen readers get an expandable
        row for free, and the list stays readable with everything closed.
      -->
      <details v-for="visit in sessions" :key="visit.id" class="visit">
        <summary>
          <span class="when">{{ time(visit.startedAt) }}</span>
          <span class="entry">{{ visit.entryPath || '—' }}</span>
          <span class="from">
            {{ visit.source || t('siteAnalytics.sources.unknown') }}
            <StatusPill v-if="isTestSource(visit.source)" tone="neutral">{{ t('siteAnalytics.sources.test') }}</StatusPill>
          </span>
          <span class="counts">
            {{ t('siteAnalytics.sessions.pages') }} {{ visit.pageViews }} ·
            {{ t('siteAnalytics.sessions.clicks') }} {{ visit.clicks }}
            <span v-if="visit.errors" class="bad"> · {{ t('siteAnalytics.sessions.errors') }} {{ visit.errors }}</span>
            <span v-if="visit.purchased" class="good"> · {{ t('siteAnalytics.sessions.paid') }}</span>
          </span>
        </summary>
        <ol class="steps">
          <li v-for="(step, index) in visit.steps" :key="index" :class="'step-' + step.type.toLowerCase()">
            <span class="when">{{ clock(step.at) }}</span>
            <span class="kind">{{ t('siteAnalytics.sessions.types.' + step.type) }}</span>
            <span class="what">{{ stepText(step) }}</span>
            <span v-if="step.type !== 'PAGE_VIEW' && step.path" class="muted where">{{ step.path }}</span>
          </li>
        </ol>
      </details>
    </section>

    <p v-if="report" class="privacy">{{ t('siteAnalytics.privacy') }}</p>
  </div>
</template>

<script setup>
import StatusPill from '@/components/ui/StatusPill.vue'
import PageHeader from '@/components/ui/PageHeader.vue'
import BuyingSteps from '@/components/admin/analytics/BuyingSteps.vue'
import TopTable from '@/components/admin/analytics/TopTable.vue'
import { computed, onMounted, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { useAdminNames } from '@/composables/useAdminNames'
import { TEST_TAG, isTestSource } from '@/utils/visitSource'
import { siteAnalyticsService } from '@/services/siteAnalytics.service'
import { getErrorMessage } from '@/services/apiError'
import { categoryLabelKey } from '@/helper/CategoryMapping.helper.js'

/**
 * Site traffic (IVY-906).
 *
 * <p>Grouped by unit rather than laid out as one long row of chips, because
 * "this week" and "last week" are a pair a reader flips between and the pairing
 * should be visible.
 */
const PERIOD_GROUPS = [
  { key: 'day', options: ['TODAY', 'YESTERDAY'] },
  { key: 'week', options: ['THIS_WEEK', 'LAST_WEEK'] },
  { key: 'month', options: ['THIS_MONTH', 'LAST_MONTH'] },
  { key: 'year', options: ['THIS_YEAR', 'LAST_YEAR', 'LAST_5_YEARS'] },
]

const SOURCE_COLS = ['visitors', 'designs', 'editors', 'signups', 'checkouts', 'purchases', 'revenue']

const PATH_COLS = ['prices', 'chosen', 'signedIn', 'started', 'saved', 'summaries', 'checkouts', 'published']

const { t, te, locale } = useI18n()
const { moment: time, momentDay } = useAdminNames()

/** An occasion by its name; a package, device or language by its code. */
function pathName({ by, name }) {
  const label = by === 'occasion' && categoryLabelKey(name)
  return `${t(`siteAnalytics.paths.cuts.${by}`)}: ${label ? t(label) : name}`
}

function stepText(step) {
  if (step.type === 'PAGE_VIEW') return step.path
  const key = `siteAnalytics.sessions.stepNames.${step.label}`
  return step.type === 'STEP' && te(key) ? t(key) : step.label
}

const report = ref(null)
/** The products have their own place above, step by step. */
const cuts = computed(() => (report.value?.paths || []).filter(({ by }) => by !== 'product'))
const period = ref('THIS_MONTH')
const error = ref('')
const loading = ref(false)

function unwrap(response) {
  return response?.data ?? response ?? null
}

const windowLabel = computed(() => {
  if (!report.value) return ''
  return `${momentDay(report.value.from)} – ${momentDay(report.value.to)} (${report.value.zone})`
})

/** The first day there is something to read: an empty week before it is not a week without visits. */
const pathsSince = computed(() => (report.value?.pathsSince
  ? t('siteAnalytics.paths.since', { date: momentDay(report.value.pathsSince) })
  : t('siteAnalytics.paths.empty')))

function money(amount) {
  const value = Number(amount ?? 0)
  try {
    return new Intl.NumberFormat(locale.value, {
      style: 'currency',
      currency: report.value?.currency || 'MKD',
      maximumFractionDigits: 0,
    }).format(value)
  } catch {
    // An unknown currency code must not blank the whole dashboard.
    return `${value.toLocaleString()} ${report.value?.currency ?? ''}`.trim()
  }
}

/** Minutes and seconds — milliseconds are not a unit anybody reads a visit in. */
function duration(ms) {
  const total = Math.round(Number(ms ?? 0) / 1000)
  if (total <= 0) return t('siteAnalytics.noData')
  const minutes = Math.floor(total / 60)
  const seconds = total % 60
  return minutes ? `${minutes}m ${seconds}s` : `${seconds}s`
}

const funnel = ref(null)
const sessions = ref(null)

const funnelStarted = computed(() => (funnel.value?.steps?.[0]?.reached ?? 0) > 0)

function clock(iso) {
  return time(iso, { seconds: true }).split(', ')[1]
}

onMounted(load)
watch(period, load)

async function load() {
  loading.value = true
  try {
    // The three load together but fail apart: a slow visit list must not
    // blank the totals, which are what most readers came for.
    const [stats, steps, visits] = await Promise.allSettled([
      siteAnalyticsService.stats(period.value),
      siteAnalyticsService.funnel(period.value),
      siteAnalyticsService.sessions(period.value),
    ])
    if (stats.status === 'rejected') throw stats.reason
    report.value = unwrap(stats.value)
    funnel.value = steps.status === 'fulfilled' ? unwrap(steps.value) : null
    sessions.value = visits.status === 'fulfilled' ? unwrap(visits.value) || [] : null
    error.value = ''
  } catch (failure) {
    error.value = getErrorMessage(failure)
  } finally {
    loading.value = false
  }
}
</script>

<style scoped>
.sources {
  margin: 0 0 1.5rem;
}

.sources h2 {
  font-size: 0.95rem;
  margin: 0 0 0.25rem;
}

.sources .scroll {
  overflow-x: auto;
}

.sources table {
  width: 100%;
  border-collapse: collapse;
  font-size: 0.85rem;
}

.sources th,
.sources td {
  padding: 0.4rem 0.6rem;
  border-bottom: 1px solid var(--line, #eee);
  text-align: left;
  font-weight: 400;
}

.sources thead th {
  color: var(--ink-3, #777);
  white-space: nowrap;
}

.sources .num {
  text-align: right;
  font-variant-numeric: tabular-nums;
}

.traffic-page {
  padding: 1.5rem;
}

.sub {
  color: var(--ink-2, #666);
  margin: 0.25rem 0 1rem;
}

.periods {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.4rem;
  margin-bottom: 0.75rem;
}

.group-label {
  font-size: 0.75rem;
  text-transform: uppercase;
  letter-spacing: 0.04em;
  color: var(--ink-3, #777);
  margin-left: 0.6rem;
}

.group-label:first-child {
  margin-left: 0;
}

.chip {
  border: 1px solid var(--line, #ddd);
  background: var(--card, #fff);
  color: inherit;
  border-radius: 999px;
  padding: 0.25rem 0.75rem;
  cursor: pointer;
  font-size: 0.85rem;
}

.chip.active {
  background: var(--ivy, #1e3d30);
  color: var(--on-ivy, #fff);
  border-color: var(--ivy, #1e3d30);
}

.window {
  color: var(--ink-2, #555);
  font-size: 0.88rem;
  margin: 0 0 1rem;
}

.tiles {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(140px, 1fr));
  gap: 1rem;
  margin: 0 0 1rem;
}

.tiles dt {
  font-size: 0.8rem;
  color: var(--ink-3, #777);
}

.tiles dd {
  margin: 0;
  font-size: 1.5rem;
  font-weight: 600;
}

.dwell {
  margin: 0 0 1.5rem;
}

.tables {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(260px, 1fr));
  gap: 1.5rem;
}

.muted {
  color: var(--ink-3, #777);
}

.error {
  color: #b3261e;
}

.tiles.errors {
  margin-top: 2rem;
}

.bad {
  color: #b3261e;
}

.good {
  color: var(--ivy, #1e3d30);
}

.funnel,
.sessions {
  margin-top: 2rem;
}

.funnel h2,
.sessions h2 {
  font-size: 1.1rem;
  margin: 0 0 0.25rem;
}

.hint {
  font-size: 0.85rem;
  margin: 0 0 0.75rem;
}

.funnel ol {
  list-style: none;
  padding: 0;
  margin: 0;
  display: grid;
  gap: 0.4rem;
}

/* The bar is the share of created events, so every step reads on one scale. */
.funnel li {
  display: grid;
  grid-template-columns: minmax(140px, 1fr) auto;
  gap: 0.15rem 1rem;
  padding: 0.5rem 0.75rem;
  border-radius: 6px;
  background: linear-gradient(90deg, rgba(30, 61, 48, 0.14) var(--share), transparent var(--share));
  border: 1px solid var(--line, #ddd);
}

.step-count {
  text-align: right;
}

.step-share {
  grid-column: 1 / -1;
  font-size: 0.8rem;
}

.visit {
  border: 1px solid var(--line, #ddd);
  border-radius: 6px;
  margin-bottom: 0.4rem;
  background: var(--card, #fff);
}

.visit summary {
  display: flex;
  flex-wrap: wrap;
  gap: 0.25rem 1rem;
  padding: 0.5rem 0.75rem;
  cursor: pointer;
  font-size: 0.88rem;
}

.visit .from {
  color: var(--ink-3);
  overflow-wrap: anywhere;
}

.visit .entry {
  font-family: ui-monospace, monospace;
  overflow-wrap: anywhere;
}

.visit .counts {
  margin-left: auto;
}

.steps {
  margin: 0;
  padding: 0.25rem 0.75rem 0.75rem 2rem;
  font-size: 0.85rem;
}

.steps li {
  display: flex;
  flex-wrap: wrap;
  gap: 0.2rem 0.75rem;
  padding: 0.15rem 0;
}

.steps .kind {
  min-width: 4.5rem;
  color: var(--ink-3, #777);
}

.steps .what {
  overflow-wrap: anywhere;
}

.step-error .what,
.step-error .kind {
  color: #b3261e;
}

.privacy {
  color: var(--ink-3, #777);
  font-size: 0.82rem;
  margin-top: 1.5rem;
}
</style>
