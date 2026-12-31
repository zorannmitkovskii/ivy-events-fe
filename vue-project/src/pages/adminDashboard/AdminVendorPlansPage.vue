<template>
  <div class="vendor-plans" data-testid="admin-vendor-plans">
    <header class="head">
      <h1>{{ t('vendorPlan.admin.title') }}</h1>
      <p class="sub">{{ t('vendorPlan.admin.subtitle') }}</p>
    </header>

    <div class="filters tabs" role="group" :aria-label="t('vendorPlan.admin.title')">
      <button v-for="name in ['plans', 'featured']" :key="name" type="button" :aria-pressed="tab === name"
              :data-testid="`plans-tab-${name}`" @click="tab = name">{{ t(`vendorPlan.admin.tabs.${name}`) }}</button>
    </div>

    <FeaturedPlacesPanel v-if="tab === 'featured'" />

    <template v-else>
    <nav class="filters" :aria-label="t('vendorPlan.admin.title')">
      <button
        v-for="option in FILTERS"
        :key="option.key"
        type="button"
        :aria-pressed="filter === option.key"
        :data-testid="`plans-filter-${option.key}`"
        @click="select(option.key)"
      >{{ t(`vendorPlan.admin.filters.${option.key}`) }}</button>
    </nav>

    <p v-if="error" class="error" role="alert">{{ error }}</p>
    <p v-if="notice" class="notice" role="status">{{ notice }}</p>
    <p v-if="loading" class="muted">{{ t('vendorPlan.loading') }}</p>
    <p v-else-if="!rows.length" class="muted">{{ t('vendorPlan.admin.empty') }}</p>

    <div v-else class="table-wrap">
      <table class="table">
        <thead>
          <tr>
            <th>{{ t('vendorPlan.admin.vendor') }}</th>
            <th>{{ t('vendorPlan.admin.status') }}</th>
            <th>{{ t('vendorPlan.admin.paidUntil') }}</th>
            <th>{{ t('vendorPlan.founder') }}</th>
            <th>{{ t('vendorPlan.admin.company') }}</th>
            <th>{{ t('vendorPlan.admin.actions') }}</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="row in rows" :key="row.vendorId" :data-testid="`plan-row-${row.vendorId}`">
            <td>
              <strong>{{ row.name }}</strong>
              <div class="muted small">{{ row.city }}<template v-if="row.slug"> · {{ row.slug }}</template></div>
            </td>
            <td><span :class="['pill', (row.status || '').toLowerCase()]">{{ t(`vendorPlan.admin.statuses.${row.status}`) }}</span></td>
            <td>{{ day(row.paidUntil) }}</td>
            <td>{{ row.founder ? '★' : '—' }}</td>
            <td class="small">{{ row.companyName || '—' }}<div v-if="row.taxId" class="muted">{{ row.taxId }}</div></td>
            <td class="actions">
              <button type="button" class="btn" @click="openExtend(row)">{{ t('vendorPlan.admin.extend') }}</button>
              <button type="button" class="btn" @click="toggleExempt(row)">
                {{ row.status === 'EXEMPT' ? t('vendorPlan.admin.exemptOff') : t('vendorPlan.admin.exemptOn') }}
              </button>
              <button type="button" class="btn" @click="toggleFounder(row)">
                {{ row.founder ? t('vendorPlan.admin.founderOff') : t('vendorPlan.admin.founderOn') }}
              </button>
            </td>
          </tr>
        </tbody>
      </table>
    </div>

    <form v-if="extending" class="extend" data-testid="extend-form" @submit.prevent="extend">
      <h2>{{ t('vendorPlan.admin.extendTitle', { name: extending.name }) }}</h2>
      <label class="field"><span>{{ t('vendorPlan.admin.until') }}</span><input v-model="until" type="date" required /></label>
      <label class="field"><span>{{ t('vendorPlan.admin.note') }}</span><input v-model.trim="note" maxlength="500" /></label>
      <div class="form-actions">
        <button type="button" class="btn" @click="extending = null">{{ t('vendorPlan.admin.cancel') }}</button>
        <button type="submit" class="btn-main" :disabled="busy">{{ t('vendorPlan.admin.extend') }}</button>
      </div>
    </form>
    </template>
  </div>
</template>

<script setup>
/**
 * TD-12 §5: Admin → "Vendor plans". The table, the filters (ends within 7
 * days, GRACE, HIDDEN, founders), a free extension, "no charge" and the
 * founder flag. Every action asks for a note and lands in the audit log.
 */
import { onMounted, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { adminVendorPlanService, unwrapPlan } from '@/services/vendorPlan.service'
import { getErrorMessage } from '@/services/apiError'
import { endOfSkopjeDay } from '@/utils/skopjeDay'
import FeaturedPlacesPanel from '@/components/admin/FeaturedPlacesPanel.vue'

const FILTERS = [
  { key: 'all', params: {} },
  { key: 'expiring', params: { expiresInDays: 7 } },
  { key: 'grace', params: { status: 'GRACE' } },
  { key: 'hidden', params: { status: 'HIDDEN' } },
  { key: 'founders', params: { founder: true } },
]

const { t, locale } = useI18n()
const rows = ref([])
const filter = ref('all')
const tab = ref('plans')
const loading = ref(true)
const busy = ref(false)
const error = ref('')
const notice = ref('')
const extending = ref(null)
const until = ref('')
const note = ref('')

const LOCALES = { mk: 'mk-MK', sq: 'sq-AL', en: 'en-GB' }
function day(iso) {
  if (!iso) return '—'
  return new Date(iso).toLocaleDateString(LOCALES[locale.value] || 'mk-MK',
    { day: '2-digit', month: '2-digit', year: 'numeric', timeZone: 'Europe/Skopje' })
}

async function load() {
  loading.value = true
  try {
    const params = FILTERS.find((f) => f.key === filter.value)?.params ?? {}
    rows.value = unwrapPlan(await adminVendorPlanService.list(params)) ?? []
    error.value = ''
  } catch (e) {
    error.value = getErrorMessage(e)
  } finally {
    loading.value = false
  }
}

function select(key) {
  filter.value = key
  notice.value = ''
  load()
}

function openExtend(row) {
  extending.value = row
  until.value = ''
  note.value = ''
}

async function act(run, done) {
  busy.value = true
  try {
    await run()
    notice.value = done
    error.value = ''
    await load()
  } catch (e) {
    error.value = getErrorMessage(e)
  } finally {
    busy.value = false
  }
}

function extend() {
  const row = extending.value
  act(() => adminVendorPlanService.extend(row.vendorId, { until: endOfSkopjeDay(until.value), note: note.value }),
    t('vendorPlan.admin.extended', { name: row.name })).then(() => { extending.value = null })
}

function askNote() {
  return typeof window !== 'undefined' ? window.prompt(t('vendorPlan.admin.note')) : ''
}

function toggleExempt(row) {
  const why = askNote()
  if (why === null) return
  act(() => adminVendorPlanService.exempt(row.vendorId, { on: row.status !== 'EXEMPT', note: why }),
    t('vendorPlan.admin.changed', { name: row.name }))
}

function toggleFounder(row) {
  const why = askNote()
  if (why === null) return
  act(() => adminVendorPlanService.founder(row.vendorId, { on: !row.founder, note: why }),
    t('vendorPlan.admin.changed', { name: row.name }))
}

onMounted(load)
</script>

<style scoped>
.vendor-plans { display: grid; grid-template-columns: minmax(0, 1fr); gap: 16px; }
.head h1 { margin: 0; }
.sub, .muted { color: var(--ink-3); }
.small { font-size: 13px; }
.filters { display: flex; flex-wrap: wrap; gap: 8px; }
.filters.tabs { margin: 0; padding-bottom: 12px; border-bottom: 1px solid var(--line); }
.filters button {
  padding: 6px 14px; border-radius: 999px; border: 1px solid var(--line); background: var(--card); cursor: pointer;
}
.filters button[aria-pressed='true'] { background: var(--brand-main); border-color: var(--brand-main); color: var(--on-ivy); }
.table-wrap { min-width: 0; overflow-x: auto; }
.table { width: 100%; border-collapse: collapse; background: var(--card); }
.table th, .table td { padding: 10px 12px; text-align: left; border-bottom: 1px solid var(--sunken); vertical-align: top; }
.actions { display: flex; flex-wrap: wrap; gap: 6px; }
.pill { padding: 2px 8px; border-radius: 999px; font-size: 12px; background: var(--sunken); }
.pill.grace { background: #fff1d6; color: #7a5a12; }
.pill.hidden { background: #fdecee; color: #8a1020; }
.pill.active { background: #e3f2e8; color: #1E3D30; }
.pill.exempt { background: #e8eefc; color: #23408e; }
.extend { display: grid; gap: 10px; max-width: 480px; padding: 16px; border: 1px solid var(--line); border-radius: 12px; background: var(--card); }
.extend h2 { margin: 0; font-size: 17px; }
.field { display: grid; gap: 4px; }
.form-actions { display: flex; justify-content: flex-end; gap: 8px; }
.error { color: #b00020; }
.notice { color: var(--brand-main); font-weight: 600; }
</style>
