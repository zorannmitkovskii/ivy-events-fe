<template>
  <div class="vendor-insights">
    <PageHead :title="t('vendorWork.insights.title')" :subtitle="t('vendorWork.insights.subtitle')">
      <template #actions>
        <RouterLink v-if="isOwner" class="btn btn-ghost btn-sm" :to="{ name: 'vendor.history' }">{{ t('vendorHistory.title') }}</RouterLink>
        <select v-model.number="windowDays" class="window" :aria-label="t('vendorWork.insights.window')">
          <option v-for="days in WINDOWS" :key="days" :value="days">{{ t('vendorWork.insights.lastDays', { n: days }) }}</option>
        </select>
      </template>
    </PageHead>

    <p v-if="error" class="error" role="alert">{{ error }}</p>
    <p v-else-if="!data" class="muted">{{ t('common.loading') }}</p>

    <template v-else>
      <div class="kpis">
        <div class="kpi">
          <span>{{ t('vendorWork.insights.views') }}</span>
          <strong>{{ notPublicYet ? '—' : data.profileViews ?? '—' }}</strong>
          <small>{{ notPublicYet ? t('vendorWork.insights.viewsNotPublic') : t('vendorWork.insights.viewsNote') }}</small>
        </div>
        <div class="kpi">
          <span>{{ t('vendorWork.insights.inquiries') }}</span>
          <strong>{{ data.inquiries }}</strong>
          <small>{{ t('vendorWork.insights.inquiriesNote') }}</small>
        </div>
        <div class="kpi">
          <span>{{ t('vendorWork.inbox.fromMicrosite') }}</span>
          <strong>{{ data.bySource?.MICROSITE ?? 0 }}</strong>
          <small>{{ t('vendorWork.inbox.sourceNote') }}</small>
        </div>
        <div class="kpi">
          <span>{{ t('vendorWork.insights.bookings') }}</span>
          <strong>{{ data.confirmedBookings }}</strong>
          <small>{{ t('vendorWork.insights.bookingsNote') }}</small>
        </div>
      </div>

      <div class="two-col">
        <section class="card">
          <h3>{{ t('vendorWork.insights.bySource') }}</h3>
          <p class="lede">{{ t('vendorWork.insights.bySourceHint') }}</p>
          <ul class="lines">
            <li v-for="source in SOURCES" :key="source" class="line">
              <div><b>{{ t(`vendorWork.source.${source}`) }}</b><small>{{ t(`vendorWork.insights.sourceNote.${source}`) }}</small></div>
              <b>{{ data.bySource?.[source] ?? 0 }}</b>
            </li>
          </ul>
        </section>

        <section class="card">
          <h3>{{ t('vendorWork.insights.pipeline') }}</h3>
          <p class="lede">{{ t('vendorWork.insights.pipelineHint') }}</p>
          <ul class="lines">
            <li v-for="status in WORKFLOW" :key="status" class="line">
              <span>{{ t(`vendorWork.workflow.${status}`) }}</span>
              <span class="bar-cell">
                <i class="bar" :style="{ width: `${share(status)}%` }"></i>
                <b>{{ data.byWorkflow?.[status] ?? 0 }}</b>
              </span>
            </li>
            <li class="line">
              <span>{{ t('vendorWork.insights.median') }}</span>
              <b>{{ data.medianResponseMinutes == null ? t('vendorWork.insights.noData') : t('vendorWork.inbox.minutes', { n: data.medianResponseMinutes }) }}</b>
            </li>
          </ul>
        </section>
      </div>
      <section v-if="outside.some((one) => one.jobs)" class="card outside" data-testid="outside-counts">
        <h3>{{ t('outsideJob.counts') }}</h3>
        <p class="lede">{{ t('outsideJob.countsHint') }}</p>
        <ul class="lines">
          <li v-for="one in outside" :key="one.source" class="line">
            <span>{{ t(`vendorWork.source.${one.source}`) }}</span>
            <b>{{ [one.jobs, ...one.amounts.map((sum) => formatMoney(sum.amount, sum.currency, locale))].join(' · ') }}</b>
          </li>
        </ul>
      </section>
      <VendorNumbers />
      <p class="note">{{ t('vendorWork.insights.note') }}</p>
    </template>
  </div>
</template>

<script setup>
/**
 * What is working (2026 vendor design, "Увид"), only from numbers with a real
 * source: profile views, inquiries by where they came from, where they stand,
 * and confirmed bookings. An inquiry's status is not a sale, and the page does
 * not pretend otherwise.
 */
import { computed, onMounted, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import PageHead from '@/components/dashboard/shell/PageHead.vue'
import VendorNumbers from '@/components/vendor/insight/VendorNumbers.vue'
import { unwrap, vendorWorkspaceService } from '@/services/vendorWorkspace.service'
import { INQUIRY_SOURCES } from '@/config/inquirySources.js'
import { getErrorMessage } from '@/services/apiError'
import { hasRole } from '@/services/auth.service'
import { formatMoney } from '@/utils/agencyFormat.js'
import { usePublicContent } from '@/composables/usePublicContent'

const WINDOWS = [30, 90, 365]
const SOURCES = INQUIRY_SOURCES
const WORKFLOW = ['NEW', 'IN_CONVERSATION', 'ANSWERED', 'BOOKED', 'CLOSED']

const { t, locale } = useI18n()
const isOwner = hasRole('VENDOR')

const windowDays = ref(90)
/** Nobody can look at a profile that is not on show: no views then says nothing about interest (VS-11). */
const { has, load: askWhatIsPublic } = usePublicContent()
const notPublicYet = computed(() => has.vendors === false)
onMounted(() => askWhatIsPublic(locale.value))
const data = ref(null)
const outside = ref([])
const error = ref('')

async function load() {
  error.value = ''
  try {
    data.value = unwrap(await vendorWorkspaceService.insights(windowDays.value))
  } catch (failure) {
    error.value = getErrorMessage(failure)
  }
}

function share(status) {
  const total = data.value?.inquiries || 0
  return total ? Math.round(((data.value.byWorkflow?.[status] ?? 0) * 100) / total) : 0
}

/** Beside the rest: without it the page still says what Ivy brought. */
async function countOutside() {
  try {
    const counts = unwrap(await vendorWorkspaceService.outsideCounts(windowDays.value))
    outside.value = Array.isArray(counts) ? counts : []
  } catch {
    outside.value = []
  }
}

watch(windowDays, () => { load(); countOutside() }, { immediate: true })
</script>

<style scoped src="../../components/agency/agency-panels.css"></style>

<style scoped>
.window {
  min-height: 38px;
  padding: 0 10px;
  border: 1px solid var(--line);
  border-radius: 8px;
  background: var(--card);
  font: inherit;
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

.bar-cell {
  display: flex;
  align-items: center;
  gap: 10px;
  min-width: 140px;
  justify-content: flex-end;
}

.bar {
  display: block;
  height: 6px;
  max-width: 100px;
  border-radius: 6px;
  background: var(--moss);
}

.outside {
  margin-top: 16px;
}

.note {
  margin-top: 14px;
  color: var(--ink-3);
  font-size: 12.5px;
}

.error {
  color: var(--rose-ink);
}

.muted {
  color: var(--ink-3);
}

@media (max-width: 900px) {
  .two-col {
    grid-template-columns: 1fr;
  }
}
</style>
