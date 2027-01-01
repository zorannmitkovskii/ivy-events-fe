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
        <select v-model="filters.action" data-testid="filter-action">
          <option value="">{{ t('auditLog.filter.allActions') }}</option>
          <option v-for="each in actions" :key="each.code" :value="each.code">{{ each.name }}</option>
        </select>
      </label>
      <label>
        <span>{{ t('auditLog.filter.entityType') }}</span>
        <select v-model="filters.entityType" data-testid="filter-entityType">
          <option value="">{{ t('auditLog.filter.allEntities') }}</option>
          <option v-for="each in entities" :key="each.code" :value="each.code">{{ each.name }}</option>
        </select>
      </label>
      <label>
        <span>{{ t('auditLog.filter.entityId') }}</span>
        <input v-model="filters.entityId" type="text" autocomplete="off" spellcheck="false" data-testid="filter-entityId" />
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
                <th>{{ t('auditLog.th.action') }}</th>
                <th>{{ t('auditLog.th.entity') }}</th>
                <th>{{ t('auditLog.th.actor') }}</th>
                <th>{{ t('auditLog.th.details') }}</th>
              </tr>
            </thead>
            <tbody>
              <template v-for="row in rows" :key="row.id">
                <tr :data-testid="`audit-row-${row.id}`">
                  <td class="nowrap">{{ when(row.occurredAt) }}</td>
                  <td class="what">{{ actionName(row.action) }}</td>
                  <td>{{ entityName(row.entityType) }}</td>
                  <td>
                    {{ actorOf(row) }}
                    <span v-if="roleOf(row)" class="muted block">{{ roleOf(row) }}</span>
                  </td>
                  <td>
                    <button
                      class="link-btn"
                      type="button"
                      :aria-expanded="open.has(row.id)"
                      :data-testid="`audit-toggle-${row.id}`"
                      @click="toggle(row.id)"
                    >{{ open.has(row.id) ? t('auditLog.hideDetails') : t('auditLog.showDetails') }}</button>
                  </td>
                </tr>
                <tr v-if="open.has(row.id)" class="details-row">
                  <td colspan="5" :data-testid="`audit-details-${row.id}`">
                    <dl>
                      <div v-for="[label, value] in technical(row)" :key="label"><dt>{{ t(`auditLog.d.${label}`) }}</dt><dd class="mono">{{ value }}</dd></div>
                    </dl>
                    <button
                      v-if="row.eventId"
                      class="link-btn"
                      type="button"
                      :data-testid="`audit-event-${row.id}`"
                      @click="filterByEvent(row.eventId)"
                    >{{ t('auditLog.filterByEvent') }}</button>
                    <pre v-if="hasDetails(row)">{{ pretty(row.details) }}</pre>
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
import { useAdminNames } from '@/composables/useAdminNames'
import { computed, onMounted, reactive, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRoute } from 'vue-router'
import { getErrorMessage } from '@/services/apiError'
import { auditService } from '@/services/audit.service'
import { AUDIT_ACTIONS, AUDIT_ENTITIES, actionKey } from '@/config/auditActions'

/**
 * The audit log, for the platform's administrators (IVA-8.3): a plain table
 * over `GET /v1/api/admin/audit`, newest first, with the server's filters.
 * A row says it in words; the codes and whole ids are in its details (AD-10).
 */

const { t, te, locale } = useI18n()

/** A code the page has no words for yet is shown as the server wrote it. */
const named = (key, code) => (te(key) || te(key, 'en') ? t(key) : code)
const actionName = (code) => (code ? named(`auditLog.actions.${actionKey(code)}`, code) : '—')
const entityName = (type) => (type ? named(`auditLog.entities.${type.toLowerCase()}`, type) : '—')
const byName = (codes, nameOf) => codes.map((code) => ({ code, name: nameOf(code) })).sort((a, b) => a.name.localeCompare(b.name, locale.value))
const actions = computed(() => byName(AUDIT_ACTIONS, actionName))
const entities = computed(() => byName(AUDIT_ENTITIES, entityName))

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-/i
const isSystem = (row) => /^(system|scheduler)\b/.test(row.actorId || '')

/** The person's name; an account that cannot be read keeps the same short mark in every row. */
function actorOf(row) {
  if (!row.actorId) return t('auditLog.nobody')
  if (isSystem(row)) return t('auditLog.system')
  if (row.actorName) return row.actorName
  return UUID.test(row.actorId) ? t('auditLog.account', { id: row.actorId.slice(0, 8) }) : row.actorId
}

/** The first role that means something to a person; Keycloak's own ones stay in the details. */
const ROLES = ['ADMIN', 'AGENCY', 'AGENCY_MEMBER', 'VENDOR', 'VENDOR_MEMBER']
function roleOf(row) {
  const held = String(row.actorRole || '').split(',')
  const role = isSystem(row) ? null : ROLES.find((each) => held.includes(each))
  return role ? t(`auditLog.roles.${role}`) : ''
}

const technical = (row) => [
  ['action', row.action], ['entityType', row.entityType], ['entityId', row.entityId], ['eventId', row.eventId],
  ['actorId', row.actorId], ['roles', String(row.actorRole || '').split(',').join(', ')], ['ip', row.ip],
].filter(([, value]) => value)

const PAGE_SIZE = 50

const blank = () => ({ eventId: '', actorId: '', action: '', entityType: '', entityId: '', from: '', to: '' })

/** A screen that links here says which record it means (AUI-03). */
const route = useRoute()
const linked = () => Object.fromEntries(Object.keys(blank()).map((key) => [key, typeof route?.query?.[key] === 'string' ? route.query[key] : '']))

/** What is typed in the form; `applied` is what the list on screen was asked with. */
const filters = reactive(linked())
let applied = { ...filters }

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
      entityId: applied.entityId,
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

const { moment } = useAdminNames()
/** To the second: the order of two actions in one minute is what a log is read for. */
const when = (value) => moment(value, { seconds: true })
</script>

<style scoped>
.audit { display: flex; flex-direction: column; gap: 16px; padding: 4px; }
.head h1 { margin: 0; font-size: 22px; }
.sub { margin: 4px 0 0; font-size: 13px; color: var(--ink-2); }

.card { padding: 16px; border-radius: 10px; background: var(--surface); border: 1px solid var(--line); }

.filters { display: grid; grid-template-columns: repeat(auto-fit, minmax(190px, 1fr)); gap: 12px; align-items: end; }
.filters label { display: flex; flex-direction: column; gap: 4px; font-size: 12.5px; color: var(--ink-3); min-width: 0; }
.filters :is(input, select) { min-height: 36px; padding: 6px 10px; border-radius: 8px; border: 1px solid var(--line); background: var(--surface); color: inherit; font-size: 13.5px; min-width: 0; }
.filter-actions { display: flex; gap: 8px; flex-wrap: wrap; }
.filters .error { grid-column: 1 / -1; margin: 0; }

.btn { min-height: 36px; padding: 6px 14px; border-radius: 8px; border: 1px solid var(--line); background: var(--surface); color: inherit; font-size: 13.5px; cursor: pointer; }
.btn.primary { background: var(--brand); border-color: var(--brand); color: var(--on-ivy); }
.btn:disabled { opacity: .5; cursor: default; }

.table-wrap { overflow-x: auto; }
table { width: 100%; border-collapse: collapse; font-size: 13.5px; }
th, td { padding: 9px 10px; text-align: left; border-bottom: 1px solid var(--line); vertical-align: top; }
th { font-size: 12px; font-weight: 600; color: var(--ink-3); white-space: nowrap; }
.nowrap { white-space: nowrap; }
.mono { font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace; font-size: 12.5px; overflow-wrap: anywhere; }
.muted { color: var(--ink-3); }
.block { display: block; }

.what { font-weight: 600; }
td { overflow-wrap: break-word; }
dl { display: grid; gap: 6px; margin: 0 0 8px; }
dl div { display: grid; grid-template-columns: 140px minmax(0, 1fr); gap: 8px; }
dt { color: var(--ink-3); }
dd { margin: 0; }
.details-row td { background: color-mix(in srgb, var(--line) 35%, transparent); }
pre { margin: 0; font-size: 12.5px; white-space: pre-wrap; overflow-wrap: anywhere; }

.link-btn { min-height: 32px; border: 0; background: none; color: var(--brand); cursor: pointer; font-size: 13px; padding: 0; text-align: left; }

.pager { display: flex; align-items: center; justify-content: space-between; gap: 12px; flex-wrap: wrap; margin-top: 12px; font-size: 13px; color: var(--ink-2); }

.state { color: var(--ink-2); margin: 0; }
.error { font-size: 13px; color: var(--error); }

/* On a phone an entry is a card: five columns would leave a few letters to each. */
@media (max-width: 640px) {
  thead { display: none; }
  table, tbody { display: block; }
  tr { display: flex; flex-wrap: wrap; gap: 2px 12px; padding: 12px 0; border-bottom: 1px solid var(--line); }
  td { padding: 0; border: 0; }
  td.nowrap, .details-row td { flex: 0 0 100%; }
  .what { flex: 1 0 100%; }
  .block { display: inline; }
  .link-btn { min-height: 44px; padding: 0 4px; }
  .details-row { padding: 0; }
  .details-row td { padding: 12px; }
  dl div { grid-template-columns: minmax(0, 1fr); gap: 0; }
}
</style>
