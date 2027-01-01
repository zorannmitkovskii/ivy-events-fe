<template>
  <div class="admin-table">
    <Toolbar v-if="searchPlaceholder || $slots.filters" v-model:search="search" :searchable="Boolean(searchPlaceholder)" :search-placeholder="searchPlaceholder">
      <template #filters><slot name="filters" /></template>
    </Toolbar>
    <slot name="above" />

    <div class="admin-table__card">
      <div v-if="loading" class="admin-table__state" role="status"><span class="spinner" aria-hidden="true"></span>{{ t('common.loading') }}</div>
      <EmptyState v-else-if="error" tone="error" :title="errorTitle || t('adminTable.failed')" :body="typeof error === 'string' ? error : ''" data-testid="table-failed">
        <template #action><button type="button" class="admin-table__details" @click="emit('retry')">{{ t('adminTable.retry') }}</button></template>
      </EmptyState>
      <EmptyState v-else-if="!rows.length" tone="no-results" :title="emptyTitle" data-testid="table-empty" />

      <!-- The roles are written out: on a phone the rows are drawn as cards, and a browser forgets them then. -->
      <div v-else class="admin-table__scroll">
        <table role="table" :aria-label="label">
          <thead role="rowgroup">
            <tr role="row">
              <th v-for="col in columns" :key="col.key" role="columnheader" scope="col" :class="classOf(col)">
                <slot :name="`head-${col.key}`">{{ col.label }}</slot>
              </th>
              <th role="columnheader" scope="col" class="is-actions"><span class="sr-only">{{ t('adminTable.actions') }}</span></th>
            </tr>
          </thead>
          <tbody role="rowgroup">
            <tr v-for="row in rows" :key="row[rowKey]" role="row" :data-row="row[rowKey]" :class="rowClass?.(row)">
              <td v-for="col in columns" :key="col.key" role="cell" :class="classOf(col)">
                <slot :name="`cell-${col.key}`" :row="row">{{ row[col.key] ?? '—' }}</slot>
              </td>
              <td role="cell" class="is-actions">
                <div>
                  <button type="button" class="admin-table__details" :aria-label="t('adminTable.detailsFor', { name: nameOf(row) })" data-testid="row-details" @click="emit('details', row)">{{ t('adminTable.details') }}</button>
                  <RowMenu v-if="actionsOf(row).length" :name="nameOf(row)" :actions="actionsOf(row)" />
                </div>
              </td>
            </tr>
          </tbody>
        </table>
      </div>

      <div v-if="total > 0 && !error" class="admin-table__foot">
        <ListPager v-model:page="page" :total-pages="totalPages" :from="from" :to="to" :total="total" :more="more" />
      </div>
    </div>
  </div>
</template>

<script setup>
/**
 * One list for the administrator's screens: search and filters, rows, pages (AUI-02).
 *
 * A row shows its name, its status in words and one button, "Details"; what is
 * done rarely is in a menu by name. On a narrow screen a row keeps the columns
 * marked `phone`, and the rest is in the details.
 */
import { useI18n } from 'vue-i18n'
import RowMenu from '@/components/admin/RowMenu.vue'
import EmptyState from '@/components/ui/EmptyState.vue'
import ListPager from '@/components/ui/ListPager.vue'
import Toolbar from '@/components/ui/Toolbar.vue'

const props = defineProps({
  /** `[{ key, label, align?: 'right', phone?: 'main' | 'status' | 'date' | 'sum' }]` */
  columns: { type: Array, required: true },
  rows: { type: Array, default: () => [] },
  rowKey: { type: String, default: 'id' },
  label: { type: String, required: true },
  /** `(row) => text`: who a button is about, for a screen reader. */
  rowName: { type: Function, required: true },
  rowClass: { type: Function, default: null },
  /** `(row) => [{ key, label, run, danger?, testid? }]` */
  actions: { type: Function, default: null },
  searchPlaceholder: { type: String, default: '' },
  loading: { type: Boolean, default: false },
  error: { type: [String, Boolean], default: false },
  errorTitle: { type: String, default: '' },
  emptyTitle: { type: String, default: '' },
  totalPages: { type: Number, default: 1 },
  from: { type: Number, default: 0 },
  to: { type: Number, default: 0 },
  total: { type: Number, default: 0 },
  more: { type: Boolean, default: false },
})
const emit = defineEmits(['details', 'retry'])
const search = defineModel('search', { type: String, default: '' })
const page = defineModel('page', { type: Number, default: 1 })

const { t } = useI18n()
const nameOf = (row) => props.rowName(row) || '—'
const actionsOf = (row) => props.actions?.(row) ?? []
const classOf = (col) => ({ 'is-right': col.align === 'right', [`on-phone-${col.phone}`]: col.phone, 'not-on-phone': !col.phone, 'is-check': !col.label })
</script>

<style scoped>
.admin-table { container-type: inline-size; font-family: var(--font-ui); }
.admin-table__card { border: 1px solid var(--line); border-radius: var(--radius-md); background: var(--surface); }
.admin-table__scroll { overflow-x: auto; }
.is-check { width: 44px; }
table { width: 100%; border-collapse: collapse; font-size: 15px; }
th { padding: 12px 16px; border-bottom: 1px solid var(--line); background: var(--sunken); text-align: left; font-size: 13px; font-weight: 600; color: var(--ink-2); white-space: nowrap; }
td { height: 52px; padding: 6px 16px; border-bottom: 1px solid var(--line); color: var(--ink); vertical-align: middle; }
tbody tr:last-child td { border-bottom: 0; }
tbody tr:hover, tbody tr:focus-within { background: var(--dash-sage-ghost); }
.is-right { text-align: right; font-variant-numeric: tabular-nums; white-space: nowrap; }
.on-phone-main { overflow-wrap: anywhere; min-width: 180px; }
/* What a cell says second. */
td :deep(small) { display: block; font-size: 13px; line-height: 1.4; color: var(--ink-2); }
td :deep(.pill) { height: 26px; font-size: 13px; }
.is-actions { width: 1%; }
.is-actions > div { display: flex; justify-content: flex-end; gap: 8px; }
.admin-table__details { min-height: 40px; padding: 0 14px; border: 1px solid var(--brand); border-radius: 8px; background: var(--surface); color: var(--brand); font: 600 14px var(--font-ui); white-space: nowrap; cursor: pointer; }
.admin-table__details:hover { background: var(--brand-pale); }
.admin-table__details:focus-visible { outline: 2px solid var(--brand); outline-offset: 2px; }
.admin-table__foot { padding: 12px 16px; border-top: 1px solid var(--line); }
.admin-table__state { display: flex; align-items: center; justify-content: center; gap: 10px; min-height: 160px; font-size: 15px; color: var(--ink-2); }
.spinner { width: 16px; height: 16px; border: 2px solid var(--line-2); border-top-color: var(--brand); border-radius: 50%; animation: spin 0.7s linear infinite; }
.sr-only { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); white-space: nowrap; }
@keyframes spin { to { transform: rotate(360deg); } }
@media (prefers-reduced-motion: reduce) { .spinner { animation: none; } }

/* No room for everything in one row: what the details say too goes first. */
@container (max-width: 860px) {
  .not-on-phone:not(.is-check) { display: none; }
  th, td { padding-inline: 12px; }
}
@container (max-width: 620px) {
  thead { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); }
  table, tbody { display: block; }
  tbody tr { display: grid; grid-template-columns: auto 1fr auto; grid-template-areas: 'main main go' 'status date go' 'sum sum go'; align-items: center; gap: 6px 10px; padding: 12px 14px; border-bottom: 1px solid var(--line); }
  tbody tr:last-child { border-bottom: 0; }
  td { height: auto; padding: 0; border: 0; }
  .not-on-phone, .is-actions :deep(.row-menu) { display: none; }
  .on-phone-main { grid-area: main; min-width: 0; }
  .on-phone-status { grid-area: status; }
  .on-phone-date { grid-area: date; font-size: 13px; color: var(--ink-2); }
  .on-phone-sum { grid-area: sum; text-align: left; font-weight: 600; }
  .is-actions { grid-area: go; width: auto; }
  .admin-table__details { min-height: 44px; }
}
</style>
