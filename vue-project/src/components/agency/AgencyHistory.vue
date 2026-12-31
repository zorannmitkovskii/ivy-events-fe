<template>
  <section data-testid="agency-history">
    <p class="intro">{{ t('agencyHistory.intro') }}</p>

    <div class="filters">
      <label><span>{{ t('agencyHistory.event') }}</span>
        <select v-model="filters.eventId" data-testid="history-event">
          <option value="">{{ t('agencyHistory.allEvents') }}</option>
          <option v-for="event in events" :key="event.id" :value="event.id">{{ event.name }}</option>
        </select>
      </label>
      <label><span>{{ t('agencyHistory.kind') }}</span>
        <select v-model="filters.kind" data-testid="history-kind">
          <option value="">{{ t('agencyHistory.allKinds') }}</option>
          <option v-for="kind in KINDS" :key="kind" :value="kind">{{ t(`agencyHistory.kinds.${kind}`) }}</option>
        </select>
      </label>
      <label><span>{{ t('agencyHistory.from') }}</span><input v-model="filters.from" type="date" data-testid="history-from" /></label>
      <label><span>{{ t('agencyHistory.to') }}</span><input v-model="filters.to" type="date" data-testid="history-to" /></label>
    </div>

    <p v-if="badPeriod" class="error" role="alert">{{ t('agencyHistory.badPeriod') }}</p>
    <p v-else-if="error" class="error" role="alert">{{ error }}</p>
    <p v-else-if="!rows.length" class="state" role="status">{{ loading ? t('agencyHistory.loading') : t('agencyHistory.empty') }}</p>

    <template v-else>
      <ol class="rows" :aria-busy="loading">
        <li v-for="row in rows" :key="row.id" data-testid="history-row">
          <div class="what">
            <b>{{ nameOf(row.action) }}</b>
            <span v-if="row.eventName" class="event">{{ row.eventName }}</span>
          </div>
          <p v-for="line in describe(row, words)" :key="line" class="line">{{ line }}</p>
          <p class="who">{{ actorOf(row) }} · <time :datetime="row.at">{{ momentText(row.at, locale) }}</time></p>
        </li>
      </ol>
      <div class="foot">
        <span>{{ t('agencyHistory.shown', { n: rows.length, all: total }) }}</span>
        <button v-if="rows.length < total" type="button" class="btn btn-ghost btn-sm" :disabled="loading" data-testid="history-more" @click="load(page + 1)">
          {{ t('agencyHistory.more') }}
        </button>
      </div>
    </template>
  </section>
</template>

<script setup>
import { computed, onMounted, reactive, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { actionKey } from '@/config/auditActions'
import { dayText, momentText } from '@/composables/useAdminNames'
import { agencyWorkspaceService } from '@/services/agencyWorkspace.service'
import { getErrorMessage } from '@/services/apiError'
import { auditService } from '@/services/audit.service'
import { describe } from '@/utils/agencyHistory'

/** Who changed what in the agency, for its owner (AG-56). Read only. */

const KINDS = ['PERMISSION', 'IMPORT', 'STATUS', 'EXPORT', 'FINANCE']

const { t, te, locale } = useI18n()
const filters = reactive({ eventId: '', kind: '', from: '', to: '' })
const events = ref([])
const rows = ref([])
const total = ref(0)
const page = ref(0)
const loading = ref(false)
const error = ref('')

const badPeriod = computed(() => Boolean(filters.from && filters.to && filters.from > filters.to))
const words = computed(() => ({
  t,
  te,
  number: (value) => Number(value).toLocaleString(locale.value === 'en' ? 'en-GB' : 'de-DE', { maximumFractionDigits: 2 }),
  day: (value) => (value ? dayText(value, locale.value) : null),
}))

const nameOf = (action) => {
  const key = `auditLog.actions.${actionKey(action)}`
  return te(key) || te(key, 'en') ? t(key) : t('agencyHistory.kind')
}
const actorOf = (row) => row.actor || t(row.bySystem ? 'agencyHistory.system' : 'agencyHistory.unknown')

/** The start of a day picked here, on this device; the last day counts whole. */
function dayStart(value, addDays = 0) {
  if (!value) return null
  const [year, month, day] = value.split('-').map(Number)
  return new Date(year, month - 1, day + addDays).toISOString()
}

let asked = 0
async function load(toPage = 0) {
  const mine = ++asked
  loading.value = true
  error.value = ''
  try {
    const found = await auditService.ofAgency({
      eventId: filters.eventId, kind: filters.kind, from: dayStart(filters.from), to: dayStart(filters.to, 1), page: toPage,
    })
    if (mine !== asked) return
    const more = found?.content ?? []
    // A change made meanwhile moves the pages by one; the same row is not drawn twice.
    const shown = toPage ? new Set(rows.value.map((row) => row.id)) : new Set()
    rows.value = toPage ? [...rows.value, ...more.filter((row) => !shown.has(row.id))] : more
    page.value = toPage
    total.value = Math.max(found?.totalElements ?? 0, more.length ? rows.value.length : 0)
    if (!more.length) total.value = rows.value.length
  } catch (e) {
    if (mine !== asked) return
    if (!toPage) rows.value = []
    error.value = getErrorMessage(e)
  } finally {
    if (mine === asked) loading.value = false
  }
}

watch(filters, () => { if (!badPeriod.value) load(0) })

onMounted(() => {
  load(0)
  agencyWorkspaceService.events({}).then((response) => {
    const list = response?.data ?? response
    events.value = (list?.rows ?? []).map((row) => ({ id: row.id ?? row.eventId, name: row.name ?? row.eventName }))
  }).catch(() => {})
})
</script>

<style scoped>
.intro, .state, .foot { color: var(--ink-3); font-size: 13.5px; }
.filters { display: grid; grid-template-columns: minmax(0, 2fr) minmax(0, 1.4fr) repeat(2, minmax(0, 1fr)); gap: 12px; margin: 14px 0; }
.filters label span { display: block; margin-bottom: 5px; color: var(--ink-3); font-size: 12.5px; font-weight: 600; }
.filters select, .filters input {
  width: 100%; min-height: 40px; padding: 6px 10px; border: 1px solid var(--line); border-radius: 8px;
  background: var(--card); color: var(--ink); font: inherit; font-size: 14px;
}
.rows { margin: 0; padding: 0; list-style: none; }
.rows li { padding: 12px 0; border-top: 1px solid var(--line); }
.what { display: flex; flex-wrap: wrap; gap: 4px 10px; align-items: baseline; }
.event { color: var(--ink-3); font-size: 13.5px; }
.line { margin: 3px 0 0; font-size: 14px; overflow-wrap: anywhere; }
.who { margin: 4px 0 0; color: var(--ink-3); font-size: 12.5px; }
.foot { display: flex; align-items: center; justify-content: space-between; gap: 12px; padding-top: 12px; border-top: 1px solid var(--line); }
.error { color: var(--rose-ink); }
@media (max-width: 760px) { .filters { grid-template-columns: repeat(2, minmax(0, 1fr)); } .filters label:nth-child(-n + 2) { grid-column: 1 / -1; } }
</style>
