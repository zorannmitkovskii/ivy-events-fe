<template>
  <div class="audit">
    <header class="head">
      <h1>{{ t('auditLog.title') }}</h1>
      <p class="sub">{{ t('auditLog.subtitle') }}</p>
    </header>

    <form class="card filters" data-testid="audit-filters" @submit.prevent="applyFilters">
      <label>
        <span>{{ t('auditLog.filter.eventId') }}</span>
        <input v-model="filters.eventId" type="text" autocomplete="off" spellcheck="false" data-testid="filter-eventId" />
      </label>
      <label>
        <span>{{ t('auditLog.filter.actorId') }}</span>
        <input v-model="filters.actorId" type="text" autocomplete="off" spellcheck="false" data-testid="filter-actorId" />
      </label>
      <label>
        <span>{{ t('auditLog.filter.action') }}</span>
        <input v-model="filters.action" type="text" autocomplete="off" spellcheck="false" data-testid="filter-action" />
      </label>
      <label>
        <span>{{ t('auditLog.filter.entityType') }}</span>
        <input v-model="filters.entityType" type="text" autocomplete="off" spellcheck="false" data-testid="filter-entityType" />
      </label>
      <label>
        <span>{{ t('auditLog.filter.from') }}</span>
        <input v-model="filters.from" type="date" data-testid="filter-from" />
      </label>
      <label>
        <span>{{ t('auditLog.filter.to') }}</span>
        <input v-model="filters.to" type="date" data-testid="filter-to" />
      </label>
      <div class="filter-actions">
        <button class="btn primary" type="submit" :disabled="loading" data-testid="filter-apply">{{ t('auditLog.filter.apply') }}</button>
        <button class="btn" type="button" :disabled="loading" data-testid="filter-clear" @click="clearFilters">{{ t('auditLog.filter.clear') }}</button>
      </div>
      <p v-if="filterError" class="error" role="alert" data-testid="filter-error">{{ filterError }}</p>
    </form>

    <p v-if="error" class="error" role="alert">{{ error }}</p>

    <p v-if="loading" class="state" data-testid="audit-loading">{{ t('auditLog.loading') }}</p>

    <template v-else-if="loaded">
      <p v-if="!rows.length" class="state" data-testid="audit-empty">{{ t('auditLog.empty') }}</p>

      <section v-else class="card">
        <div class="table-wrap">
          <table data-testid="audit-table">
            <thead>
              <tr>
                <th>{{ t('auditLog.th.occurredAt') }}</th>
                <th>{{ t('auditLog.th.actor') }}</th>
                <th>{{ t('auditLog.th.action') }}</th>
                <th>{{ t('auditLog.th.entity') }}</th>
                <th>{{ t('auditLog.th.eventId') }}</th>
                <th>{{ t('auditLog.th.ip') }}</th>
                <th>{{ t('auditLog.th.details') }}</th>
              </tr>
            </thead>
            <tbody>
              <template v-for="row in rows" :key="row.id">
                <tr :data-testid="`audit-row-${row.id}`">
                  <td class="nowrap">{{ when(row.occurredAt) }}</td>
                  <td>
                    <span class="mono">{{ row.actorId || '—' }}</span>
                    <span v-if="row.actorRole" class="muted block">{{ row.actorRole }}</span>
                  </td>
                  <td class="mono">{{ row.action || '—' }}</td>
                  <td>
                    {{ row.entityType || '—' }}
                    <span v-if="row.entityId" class="mono muted block">{{ row.entityId }}</span>
                  </td>
                  <td>
                    <button
                      v-if="row.eventId"
                      class="link-btn mono"
                      type="button"
                      :title="t('auditLog.filterByEvent')"
                      :data-testid="`audit-event-${row.id}`"
                      @click="filterByEvent(row.eventId)"
                    >{{ row.eventId }}</button>
                    <span v-else>—</span>
                  </td>
                  <td class="mono">{{ row.ip || '—' }}</td>
                  <td>
                    <button
                      v-if="hasDetails(row)"
                      class="link-btn"
                      type="button"
                      :aria-expanded="open.has(row.id)"
                      :data-testid="`audit-toggle-${row.id}`"
                      @click="toggle(row.id)"
                    >{{ open.has(row.id) ? t('auditLog.hideDetails') : t('auditLog.showDetails') }}</button>
                    <span v-else>—</span>
                  </td>
                </tr>
                <tr v-if="open.has(row.id)" class="details-row">
                  <td colspan="7">
                    <pre :data-testid="`audit-details-${row.id}`">{{ pretty(row.details) }}</pre>
                  </td>
                </tr>
              </template>
            </tbody>
          </table>
        </div>

        <nav class="pager" :aria-label="t('auditLog.pager.label')">
          <button class="btn" type="button" :disabled="page <= 0" data-testid="audit-prev" @click="goTo(page - 1)">
            {{ t('auditLog.pager.prev') }}
          </button>
          <span data-testid="audit-page">{{ t('auditLog.pager.status', { page: page + 1, pages: Math.max(totalPages, 1), total: totalElements }) }}</span>
          <button class="btn" type="button" :disabled="page + 1 >= totalPages" data-testid="audit-next" @click="goTo(page + 1)">
            {{ t('auditLog.pager.next') }}
          </button>
        </nav>
      </section>
    </template>
  </div>
</template>

<script setup>
import { onMounted, reactive, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { getErrorMessage } from '@/services/apiError'
import { auditService } from '@/services/audit.service'

/**
 * The audit log, for the platform's administrators (IVA-8.3): a plain table
 * over `GET /v1/api/admin/audit`, newest first, with the server's filters.
 */

const { t, locale } = useI18n()

const PAGE_SIZE = 50

const blank = () => ({ eventId: '', actorId: '', action: '', entityType: '', from: '', to: '' })

/** What is typed in the form; `applied` is what the list on screen was asked with. */
const filters = reactive(blank())
let applied = blank()

const rows = ref([])
const page = ref(0)
const totalPages = ref(0)
const totalElements = ref(0)
const loading = ref(true)
const loaded = ref(false)
const error = ref('')
const filterError = ref('')
const open = ref(new Set())

onMounted(() => load(0))

/** A day picked in the form, as the instant it starts at on this device; `addDays` moves it. */
function dayStart(value, addDays = 0) {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value || '')
  if (!match) return ''
  const date = new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]) + addDays)
  return Number.isNaN(date.getTime()) ? '' : date.toISOString()
}

async function load(toPage) {
  loading.value = true
  error.value = ''
  try {
    const response = await auditService.list({
      eventId: applied.eventId,
      actorId: applied.actorId,
      action: applied.action,
      entityType: applied.entityType,
      from: dayStart(applied.from),
      // The server's `to` is exclusive and the form's last day is included.
      to: dayStart(applied.to, 1),
      page: toPage,
      size: PAGE_SIZE,
    })
    const data = response?.data ?? response ?? {}
    rows.value = Array.isArray(data.content) ? data.content : []
    page.value = Number(data.page ?? toPage) || 0
    totalPages.value = Number(data.totalPages) || 0
    totalElements.value = Number(data.totalElements) || 0
    open.value = new Set()
    loaded.value = true
  } catch (e) {
    error.value = getErrorMessage(e)
  } finally {
    loading.value = false
  }
}

function applyFilters() {
  filterError.value = ''
  if (filters.from && filters.to && filters.from > filters.to) {
    filterError.value = t('auditLog.filter.badPeriod')
    return
  }
  applied = { ...filters }
  load(0)
}

function clearFilters() {
  Object.assign(filters, blank())
  applyFilters()
}

function filterByEvent(eventId) {
  filters.eventId = eventId
  applyFilters()
}

function goTo(toPage) {
  if (toPage < 0 || loading.value) return
  load(toPage)
}

function toggle(id) {
  const next = new Set(open.value)
  if (!next.delete(id)) next.add(id)
  open.value = next
}

function hasDetails(row) {
  const details = row.details
  if (details == null) return false
  return typeof details === 'object' ? Object.keys(details).length > 0 : String(details).length > 0
}

function pretty(details) {
  if (typeof details === 'string') return details
  try {
    return JSON.stringify(details, null, 2)
  } catch {
    return String(details)
  }
}

function when(value) {
  if (!value) return '—'
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return '—'
  return date.toLocaleString(locale.value, { dateStyle: 'short', timeStyle: 'medium' })
}
</script>

<style scoped>
.audit { display: flex; flex-direction: column; gap: 16px; padding: 4px; }
.head h1 { margin: 0; font-size: 22px; }
.sub { margin: 4px 0 0; font-size: 13px; color: var(--ink-2); }

.card { padding: 16px; border-radius: 10px; background: var(--surface); border: 1px solid var(--line); }

.filters { display: grid; grid-template-columns: repeat(auto-fit, minmax(190px, 1fr)); gap: 12px; align-items: end; }
.filters label { display: flex; flex-direction: column; gap: 4px; font-size: 12.5px; color: var(--ink-3); min-width: 0; }
.filters input { min-height: 36px; padding: 6px 10px; border-radius: 8px; border: 1px solid var(--line); background: var(--surface); color: inherit; font-size: 13.5px; min-width: 0; }
.filter-actions { display: flex; gap: 8px; flex-wrap: wrap; }
.filters .error { grid-column: 1 / -1; margin: 0; }

.btn { min-height: 36px; padding: 6px 14px; border-radius: 8px; border: 1px solid var(--line); background: var(--surface); color: inherit; font-size: 13.5px; cursor: pointer; }
.btn.primary { background: var(--brand); border-color: var(--brand); color: #fff; }
.btn:disabled { opacity: .5; cursor: default; }

.table-wrap { overflow-x: auto; }
table { width: 100%; border-collapse: collapse; font-size: 13.5px; }
th, td { padding: 9px 10px; text-align: left; border-bottom: 1px solid var(--line); vertical-align: top; }
th { font-size: 12px; font-weight: 600; color: var(--ink-3); white-space: nowrap; }
.nowrap { white-space: nowrap; }
.mono { font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace; font-size: 12.5px; overflow-wrap: anywhere; }
.muted { color: var(--ink-3); }
.block { display: block; }

.details-row td { background: color-mix(in srgb, var(--line) 35%, transparent); }
pre { margin: 0; font-size: 12.5px; white-space: pre-wrap; overflow-wrap: anywhere; }

.link-btn { min-height: 32px; border: 0; background: none; color: var(--brand); cursor: pointer; font-size: 13px; padding: 0; text-align: left; }

.pager { display: flex; align-items: center; justify-content: space-between; gap: 12px; flex-wrap: wrap; margin-top: 12px; font-size: 13px; color: var(--ink-2); }

.state { color: var(--ink-2); margin: 0; }
.error { font-size: 13px; color: var(--error); }
</style>
