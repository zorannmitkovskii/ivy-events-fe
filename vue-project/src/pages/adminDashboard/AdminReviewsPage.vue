<template>
  <div class="admin-page">
    <!-- Header -->
    <PageHeader :title="$t('admin.reviews.title')" :subtitle="$t('admin.reviews.subtitle')" />

    <!-- Toolbar -->
    <Toolbar v-model:search="search" :search-placeholder="$t('admin.reviews.searchPh')">
      <template #filters>
        <select v-model="ratingFilter" class="filter-select">
        <option value="">{{ $t('admin.reviews.allRatings') }}</option>
        <option v-for="n in 5" :key="n" :value="n">{{ n }} {{ n === 1 ? $t('admin.reviews.star') : $t('admin.reviews.stars') }}</option>
        </select>
      </template>
    </Toolbar>

    <!-- Table Card -->
    <DataTable
      :columns="columns"
      :rows="paginated"
      row-key="id"
      :loading="loading"
      :loading-label="$t('admin.reviews.loading') "
    >
      <template #empty>
        <AdminListNothing :failed="failed" :filtered="hasFilters" :empty="$t('admin.reviews.none')" @retry="fetchData" @clear="clearFilters" />
      </template>
      <template #cell-guest="{ row }">
        <div class="cell-title">{{ row.guestName || row.guestId || '—' }}</div>
      </template>

      <template #cell-event="{ row }">
        <div class="cell-title">{{ row.eventName || row.eventId || '—' }}</div>
      </template>

      <template #cell-rating="{ row }">
        <StarRating :model-value="row.rating" :readonly="true" :size="14" />
      </template>

      <template #cell-comment="{ row }">
        <div class="text-sub text-sub--wide">{{ row.comment || '—' }}</div>
      </template>

      <template #cell-date="{ row }">
        <span class="text-sub">{{ formatDate(row.createdAt) }}</span>
      </template>
      <template v-if="filtered.length" #footer>
        <ListPager v-model:page="page" :total-pages="totalPages" :from="startIndex" :to="endIndex" :total="filtered.length" />
      </template>
    </DataTable>
  </div>
</template>

<script setup>
import { useAdminNames } from '@/composables/useAdminNames'
import AdminListNothing from '@/components/admin/AdminListNothing.vue'
import { hasText, useAdminList } from '@/composables/useAdminList'
import DataTable from '@/components/ui/DataTable.vue'
import ListPager from '@/components/ui/ListPager.vue'
import { useI18n } from 'vue-i18n'
import Toolbar from '@/components/ui/Toolbar.vue'
import PageHeader from '@/components/ui/PageHeader.vue'
import { ref, computed } from "vue";
import StarRating from "@/components/ui/StarRating.vue";
import { feedbackService } from "@/services/feedback.service";

const { t: tt } = useI18n()

const columns = computed(() => [
  { key: 'guest', label: tt('admin.reviews.thGuest') },
  { key: 'event', label: tt('admin.reviews.thEvent') },
  { key: 'rating', label: tt('admin.reviews.thRating') },
  { key: 'comment', label: tt('admin.reviews.thComment') },
  { key: 'date', label: tt('admin.reviews.thDate') },
])

/* ---- list ---- */
const search = ref("");
const ratingFilter = ref("");

const {
  loading, failed, reload: fetchData, hasFilters, clearFilters, filtered, page, totalPages, paginated, startIndex, endIndex,
} = useAdminList(() => feedbackService.listAll(), { search, ratingFilter }, (row) =>
  hasText(search.value, row.guestName || row.guestId, row.eventName || row.eventId, row.comment)
    && (!ratingFilter.value || row.rating === Number(ratingFilter.value)));


const { momentDay: formatDate } = useAdminNames()
</script>

<style scoped>

.filter-select {
  padding: 9px 14px; border: 1px solid var(--line); border-radius: 10px;
  font-size: 14px; background: var(--card); cursor: pointer; outline: none; min-width: 160px;
}
.filter-select:focus { border-color: var(--brand-main); }

@keyframes spin { to { transform: rotate(360deg); } }

.table thead tr { background: var(--sunken); border-bottom: 1px solid var(--line); }
.table th { padding: 14px 20px; font-size: 11px; font-weight: 600; color: var(--ink-3); text-transform: uppercase; letter-spacing: 0.05em; white-space: nowrap; }
.table td { padding: 14px 20px; font-size: 14px; border-bottom: 1px solid var(--sunken); vertical-align: middle; }
.table tbody tr:last-child td { border-bottom: none; }

.row-hover:hover { background: var(--sunken); }

.cell-title { font-weight: 600; color: var(--brand-main); }
.text-sub { font-size: 12px; color: var(--ink-4); margin-top: 2px; max-width: 200px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.text-sub--wide { max-width: 300px; }

.pagination-info strong { color: var(--ink); }
.pagination-btns { display: flex; gap: 4px; }

.pg-btn {
  padding: 6px 14px; border: 1px solid var(--line); border-radius: 8px;
  font-size: 13px; font-weight: 500; background: var(--card); color: var(--ink-2);
  cursor: pointer; transition: all 0.15s;
}
.pg-btn:hover:not(:disabled) { background: var(--sunken); }
.pg-btn:disabled { opacity: 0.4; cursor: not-allowed; }
.pg-btn--active { background: var(--brand-main); color: var(--on-ivy); border-color: var(--brand-main); }
.pg-btn--active:hover { background: var(--brand-dark); }

@media (max-width: 600px) {
  }
</style>
