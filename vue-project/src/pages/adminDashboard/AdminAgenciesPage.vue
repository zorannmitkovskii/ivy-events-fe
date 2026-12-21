<template>
  <div class="admin-page">
    <PageHeader :title="t('adminAgencies.title')" :subtitle="t('adminAgencies.subtitle')" />

    <!--
      Agencies are businesses; the people in them are a second view of the same
      screen. The old organizer directory lives on as the "People" view, so its
      workload drill-down is not lost.
    -->
    <div class="view-switch" role="tablist" :aria-label="t('adminAgencies.viewLabel')">
      <button
        type="button"
        role="tab"
        :aria-selected="view === 'agencies'"
        :class="{ active: view === 'agencies' }"
        @click="view = 'agencies'"
      >{{ t('adminAgencies.viewAgencies') }}</button>
      <button
        type="button"
        role="tab"
        :aria-selected="view === 'people'"
        :class="{ active: view === 'people' }"
        data-testid="view-people"
        @click="view = 'people'"
      >{{ t('adminAgencies.viewPeople') }}</button>
    </div>

    <AdminOrganizersPage v-if="view === 'people'" class="people-view" />

    <template v-else>
      <div class="status-tabs" role="tablist" :aria-label="t('adminAgencies.statusLabel')">
        <button
          v-for="tab in TABS"
          :key="tab"
          type="button"
          role="tab"
          :aria-selected="status === tab"
          :class="{ active: status === tab }"
          :data-testid="`tab-${tab}`"
          @click="selectTab(tab)"
        >
          {{ t(`adminAgencies.tabs.${tab}`) }}
          <span v-if="countOf(tab) !== null" class="tab-count" :class="{ attention: tab === 'PENDING' && countOf(tab) > 0 }">
            {{ countOf(tab) }}
          </span>
        </button>
      </div>

      <Toolbar v-model:search="search" :search-placeholder="t('adminAgencies.search')" />

      <p v-if="actionError" class="load-error" role="alert">{{ actionError }}</p>
      <p v-if="notice" class="notice" role="status">{{ notice }}</p>

      <DataTable
        :columns="columns"
        :rows="visibleRows"
        row-key="id"
        :loading="loading"
        :error="error"
        :error-title="t('adminAgencies.loadFailed')"
        :empty-title="t(`adminAgencies.empty.${status}`)"
      >
        <template #cell-name="{ row }">
          <div class="agency-name">{{ row.name }}</div>
          <div class="text-sub">{{ placeOf(row) }}</div>
          <a v-if="row.website" class="text-sub link" :href="websiteHref(row.website)" target="_blank" rel="noopener">{{ row.website }}</a>
        </template>

        <template #cell-owner="{ row }">
          <div>{{ row.ownerName || '—' }}</div>
          <div class="text-sub">{{ row.ownerEmail }}</div>
          <div v-if="row.phone" class="text-sub">{{ row.phone }}</div>
          <div v-if="row.status === 'PENDING' && !row.ownerVerified" class="text-sub warn" data-testid="unverified">
            {{ t('adminAgencies.unverified') }}
          </div>
        </template>

        <template #cell-status="{ row }">
          <StatusPill :tone="TONES[row.status]" :label="t(`adminAgencies.status.${row.status}`)" />
          <div v-if="row.statusReason" class="text-sub reason">{{ row.statusReason }}</div>
        </template>

        <template #cell-members="{ row }">
          <span class="num">{{ isLive(row) ? row.members : '—' }}</span>
        </template>

        <template #cell-openEvents="{ row }">
          <span class="num">{{ isLive(row) ? row.openEvents : '—' }}</span>
        </template>

        <template #cell-createdAt="{ row }">
          <span class="text-sub">{{ formatDate(row.createdAt) }}</span>
        </template>

        <template #cell-actions="{ row }">
          <div class="td-actions">
            <template v-if="row.status === 'PENDING'">
              <button
                type="button"
                class="action primary"
                :disabled="busy === row.id || !row.ownerVerified"
                :title="row.ownerVerified ? '' : t('adminAgencies.unverified')"
                data-testid="approve"
                @click="approve(row)"
              >{{ t('adminAgencies.approve') }}</button>
              <button type="button" class="action" :disabled="busy === row.id" @click="openDecision(row, 'reject')">
                {{ t('adminAgencies.reject') }}
              </button>
            </template>
            <template v-else-if="row.status === 'ACTIVE'">
              <button type="button" class="action" :disabled="busy === row.id" @click="openEdit(row)">
                {{ t('adminAgencies.edit') }}
              </button>
              <button type="button" class="action danger" :disabled="busy === row.id" @click="openDecision(row, 'suspend')">
                {{ t('adminAgencies.suspend') }}
              </button>
            </template>
            <template v-else-if="row.status === 'SUSPENDED'">
              <button type="button" class="action" :disabled="busy === row.id" @click="reactivate(row)">
                {{ t('adminAgencies.reactivate') }}
              </button>
            </template>
          </div>
        </template>
      </DataTable>
    </template>

    <!-- Reject / suspend: the reason is what the owner is told. -->
    <div v-if="decision" class="dialog-overlay" @click.self="decision = null">
      <form class="dialog" @submit.prevent="confirmDecision">
        <div class="dialog-header">
          <h3>{{ t(`adminAgencies.${decision.kind}Title`, { name: decision.row.name }) }}</h3>
          <button type="button" class="dialog-close" :aria-label="t('adminAgencies.cancel')" @click="decision = null">&times;</button>
        </div>
        <div class="dialog-body">
          <label class="field">
            <span>{{ t('adminAgencies.reason') }}</span>
            <textarea v-model="decision.reason" rows="3" maxlength="1000" data-testid="decision-reason" />
          </label>
          <p class="text-sub">{{ t(`adminAgencies.${decision.kind}Hint`) }}</p>
        </div>
        <div class="dialog-footer">
          <button type="button" class="action" @click="decision = null">{{ t('adminAgencies.cancel') }}</button>
          <button type="submit" class="action danger" :disabled="busy === decision.row.id" data-testid="decision-confirm">
            {{ t(`adminAgencies.${decision.kind}`) }}
          </button>
        </div>
      </form>
    </div>

    <!-- The administrator correcting an agency's details. -->
    <div v-if="editing" class="dialog-overlay" @click.self="editing = null">
      <form class="dialog" @submit.prevent="saveEdit">
        <div class="dialog-header">
          <h3>{{ t('adminAgencies.editTitle') }}</h3>
          <button type="button" class="dialog-close" :aria-label="t('adminAgencies.cancel')" @click="editing = null">&times;</button>
        </div>
        <div class="dialog-body form-grid">
          <label class="field wide"><span>{{ t('adminAgencies.fields.name') }}</span><input v-model="editing.name" required maxlength="160" /></label>
          <label class="field"><span>{{ t('adminAgencies.fields.city') }}</span><input v-model="editing.city" maxlength="120" /></label>
          <label class="field"><span>{{ t('adminAgencies.fields.phone') }}</span><input v-model="editing.phone" maxlength="40" /></label>
          <label class="field"><span>{{ t('adminAgencies.fields.website') }}</span><input v-model="editing.website" maxlength="255" /></label>
          <label class="field"><span>{{ t('adminAgencies.fields.taxId') }}</span><input v-model="editing.taxId" maxlength="40" /></label>
        </div>
        <div class="dialog-footer">
          <button type="button" class="action" @click="editing = null">{{ t('adminAgencies.cancel') }}</button>
          <button type="submit" class="action primary" :disabled="busy === editing.id">{{ t('adminAgencies.save') }}</button>
        </div>
      </form>
    </div>
  </div>
</template>

<script setup>
/**
 * Agencies on the platform, as businesses (the "Organizers" screen before).
 *
 * <p>Opens on the applications waiting for a decision, because that is the
 * part only the administrator can move. An approval needs the owner to have
 * confirmed their email; the button says so instead of failing.
 */
import { computed, onMounted, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import PageHeader from '@/components/ui/PageHeader.vue'
import Toolbar from '@/components/ui/Toolbar.vue'
import StatusPill from '@/components/ui/StatusPill.vue'
import DataTable from '@/components/ui/DataTable.vue'
import AdminOrganizersPage from '@/pages/adminDashboard/AdminOrganizersPage.vue'
import { agencyRegistryService, unwrap } from '@/services/agencyRegistry.service'
import { getErrorMessage } from '@/services/apiError'

const TABS = ['PENDING', 'ACTIVE', 'SUSPENDED', 'REJECTED', 'ALL']
const TONES = { PENDING: 'warn', ACTIVE: 'ok', SUSPENDED: 'error', REJECTED: 'neutral' }

const { t, locale } = useI18n()

const view = ref('agencies')
const status = ref('PENDING')
const rows = ref([])
const counts = ref(null)
const loading = ref(true)
const error = ref('')
const actionError = ref('')
const notice = ref('')
const busy = ref(null)
const search = ref('')
const decision = ref(null)
const editing = ref(null)

// An application has no team and no weddings yet; those two columns would be
// a row of dashes taking the room the decision buttons need.
const showsWork = computed(() => !['PENDING', 'REJECTED'].includes(status.value))

const columns = computed(() => [
  { key: 'name', label: t('adminAgencies.columns.agency') },
  { key: 'owner', label: t('adminAgencies.columns.owner') },
  { key: 'status', label: t('adminAgencies.columns.status') },
  ...(showsWork.value ? [
    { key: 'members', label: t('adminAgencies.columns.members'), align: 'right' },
    { key: 'openEvents', label: t('adminAgencies.columns.openEvents'), align: 'right' },
  ] : []),
  { key: 'createdAt', label: t('adminAgencies.columns.created') },
  { key: 'actions', label: t('adminAgencies.columns.actions'), align: 'right' },
])

const visibleRows = computed(() => {
  const query = search.value.trim().toLowerCase()
  if (!query) return rows.value
  return rows.value.filter((row) =>
    [row.name, row.city, row.ownerName, row.ownerEmail, row.phone]
      .some((value) => String(value || '').toLowerCase().includes(query)))
})

onMounted(async () => {
  await load()
  // Nothing waiting: open on the working agencies rather than an empty tab.
  if (status.value === 'PENDING' && counts.value && counts.value.pending === 0 && counts.value.active > 0) {
    selectTab('ACTIVE')
  }
})

async function load() {
  loading.value = true
  error.value = ''
  try {
    const data = unwrap(await agencyRegistryService.list(status.value === 'ALL' ? null : status.value))
    rows.value = data?.items || []
    counts.value = data?.counts || null
  } catch (e) {
    error.value = getErrorMessage(e)
    rows.value = []
  } finally {
    loading.value = false
  }
}

function selectTab(tab) {
  if (status.value === tab) return
  status.value = tab
  load()
}

function countOf(tab) {
  if (!counts.value) return null
  const c = counts.value
  if (tab === 'ALL') return c.pending + c.active + c.suspended + c.rejected
  return c[tab.toLowerCase()] ?? null
}

function isLive(row) {
  return row.status === 'ACTIVE' || row.status === 'SUSPENDED'
}

function placeOf(row) {
  const country = row.country ? t(`adminAgencies.countries.${row.country}`) : ''
  return [row.city, country].filter(Boolean).join(', ') || '—'
}

function websiteHref(value) {
  const text = String(value || '').trim()
  if (/^https?:\/\//i.test(text)) return text
  if (text.startsWith('@')) return `https://instagram.com/${text.slice(1)}`
  return `https://${text}`
}

function formatDate(value) {
  if (!value) return '—'
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return '—'
  return date.toLocaleDateString(locale.value === 'en' ? 'en-GB' : locale.value, {
    day: 'numeric', month: 'short', year: 'numeric',
  })
}

async function act(row, work, message) {
  busy.value = row.id
  actionError.value = ''
  notice.value = ''
  try {
    await work()
    notice.value = message
    await load()
    return true
  } catch (e) {
    actionError.value = getErrorMessage(e)
    return false
  } finally {
    busy.value = null
  }
}

function approve(row) {
  return act(row, () => agencyRegistryService.approve(row.id), t('adminAgencies.approved', { name: row.name }))
}

function reactivate(row) {
  return act(row, () => agencyRegistryService.reactivate(row.id), t('adminAgencies.reactivated', { name: row.name }))
}

function openDecision(row, kind) {
  decision.value = { row, kind, reason: '' }
}

async function confirmDecision() {
  const { row, kind, reason } = decision.value
  const work = kind === 'reject'
    ? () => agencyRegistryService.reject(row.id, reason)
    : () => agencyRegistryService.suspend(row.id, reason)
  const ok = await act(row, work, t(`adminAgencies.${kind}ed`, { name: row.name }))
  if (ok) decision.value = null
}

function openEdit(row) {
  editing.value = {
    id: row.id,
    name: row.name,
    country: row.country,
    city: row.city || '',
    phone: row.phone || '',
    website: row.website || '',
    taxId: row.taxId || '',
  }
}

async function saveEdit() {
  const details = { ...editing.value }
  const ok = await act(details, () => agencyRegistryService.update(details.id, details), t('adminAgencies.saved'))
  if (ok) editing.value = null
}
</script>

<style scoped>
.view-switch,
.status-tabs {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  margin: 0 0 16px;
}

.view-switch button,
.status-tabs button {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  padding: 7px 14px;
  border: 1px solid var(--line);
  border-radius: 999px;
  background: #fff;
  font-size: 13px;
  font-weight: 600;
  color: var(--ink-2);
  cursor: pointer;
}

.view-switch button.active,
.status-tabs button.active {
  background: var(--brand-main, #1e3d30);
  border-color: var(--brand-main, #1e3d30);
  color: #fff;
}

.tab-count {
  min-width: 20px;
  padding: 1px 7px;
  border-radius: 999px;
  background: var(--sunken);
  color: var(--ink-2);
  font-size: 12px;
  text-align: center;
}

.active .tab-count {
  background: rgba(255, 255, 255, 0.2);
  color: #fff;
}

.tab-count.attention {
  background: #f59e0b;
  color: #fff;
}

.people-view :deep(.page-header) {
  display: none;
}

.load-error {
  color: #b91c1c;
  font-size: 14px;
  margin: 0 0 12px;
}

.notice {
  color: #166534;
  background: #f0fdf4;
  border: 1px solid #bbf7d0;
  border-radius: 10px;
  padding: 8px 12px;
  font-size: 14px;
  margin: 0 0 12px;
}

.agency-name { font-weight: 600; min-width: 14ch; }
.text-sub { font-size: 12px; color: #556070; margin-top: 2px; }
.text-sub.warn { color: #92400e; }
.text-sub.reason { max-width: 28ch; white-space: normal; }
.link { display: inline-block; color: var(--brand-main, #1e3d30); }
.num { font-variant-numeric: tabular-nums; font-weight: 600; }

.td-actions {
  display: flex;
  justify-content: flex-end;
  flex-wrap: wrap;
  gap: 6px;
}

.action {
  padding: 5px 12px;
  border: 1px solid var(--line);
  border-radius: 8px;
  background: #fff;
  font-size: 13px;
  cursor: pointer;
}

.action:hover:not(:disabled) { background: var(--sunken); }
.action:disabled { opacity: 0.45; cursor: not-allowed; }
.action.primary { background: var(--brand-main, #1e3d30); border-color: var(--brand-main, #1e3d30); color: #fff; }
.action.primary:hover:not(:disabled) { opacity: 0.9; background: var(--brand-main, #1e3d30); }
.action.danger { color: #b91c1c; border-color: #fecaca; }

.dialog-overlay {
  position: fixed; inset: 0; z-index: 1000; background: rgba(0, 0, 0, 0.4);
  display: flex; align-items: center; justify-content: center; padding: 24px;
}
.dialog {
  background: #fff; border-radius: 16px; width: 100%; max-width: 560px;
  max-height: 90vh; display: flex; flex-direction: column;
}
.dialog-header { display: flex; justify-content: space-between; align-items: center; gap: 12px; padding: 20px 24px; border-bottom: 1px solid var(--line); }
.dialog-header h3 { margin: 0; font-size: 18px; font-weight: 700; }
.dialog-close { background: none; border: none; font-size: 24px; color: var(--ink-4); cursor: pointer; }
.dialog-body { padding: 20px 24px; overflow-y: auto; overflow-x: hidden; }
.dialog-footer { display: flex; justify-content: flex-end; gap: 8px; padding: 14px 24px; border-top: 1px solid var(--line); }

.form-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 12px;
}

.field { display: flex; flex-direction: column; gap: 6px; font-size: 13px; color: var(--ink-2); min-width: 0; }
.field.wide { grid-column: 1 / -1; }
.field input,
.field textarea {
  width: 100%;
  min-width: 0;
  padding: 9px 12px;
  border: 1px solid var(--line);
  border-radius: 10px;
  font: inherit;
  font-size: 14px;
  box-sizing: border-box;
}

@media (max-width: 560px) {
  .form-grid { grid-template-columns: 1fr; }
}
</style>
