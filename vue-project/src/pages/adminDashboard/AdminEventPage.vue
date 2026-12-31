<template>
  <div class="admin-page">
    <!-- Header -->
    <PageHeader :title="t('adminEvents.title')" :subtitle="t('adminEvents.subtitle')">
      <template #actions>
        <button class="btn-create" @click="openCreate">
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 5v14M5 12h14"/></svg>
        {{ t('adminEvents.create') }}
        </button>
      </template>
    </PageHeader>

    <!-- Toolbar -->
    <Toolbar v-model:search="searchQuery" :search-placeholder="t('adminEvents.search')">
      <template #filters>
        <select v-model="selectedCategory" class="filter-select">
        <option value="">{{ t('adminEvents.allCategories') }}</option>
        <option v-for="cat in categoryOptions" :key="cat" :value="cat">{{ kindName(cat) }}</option>
        </select>
        <select v-model="selectedStatus" class="filter-select" :aria-label="t('adminEvents.status')" data-testid="status-filter">
          <option value="">{{ t('adminEvents.allStatuses') }}</option>
          <option v-for="status in STATUSES" :key="status" :value="status">{{ t(`adminOverview.status.${status}`) }}</option>
        </select>
      </template>
    </Toolbar>

    <!-- The service and the day are two things (AD-08). -->
    <p v-if="selectedStatus === 'ACTIVE'" class="text-sub" data-testid="active-note">{{ t('adminEvents.activeNote') }}</p>

<!-- Bulk Actions -->
    <Transition name="bulk-fade">
      <div v-if="selected.size > 0" class="bulk-bar">
        <span class="bulk-count">{{ t('adminEvents.selected', { n: selected.size }) }}</span>
        <button class="bulk-btn bulk-btn--danger" @click="bulkDelete">
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/></svg>
          {{ $t('common.delete') }}
        </button>
        <button class="bulk-btn" @click="clearSelection">{{ t('adminEvents.clear') }}</button>
        <span v-if="bulkError" class="bulk-error">{{ bulkError }}</span>
      </div>
    </Transition>

    <!-- Table Card -->
    <DataTable
      :columns="columns"
      :rows="events"
      row-key="id"
      :loading="loading"
      :error="loadError"
      :error-title="t('adminEvents.loadFailed')"
      :empty-title="t('adminEvents.empty')"
    >
      <template #head-checkbox>
        <input type="checkbox" :checked="allPageSelected" :indeterminate="somePageSelected" @change="toggleAllPage" />
      </template>

      <template #cell-checkbox="{ row }">
        <input type="checkbox" :checked="selected.has(row.id)" @change="toggleRow(row.id)" />
      </template>

      <template #cell-eventName="{ row }">
        <div class="cell-main">
        <div class="icon-box icon-box--indigo">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4" width="18" height="18" rx="2"/><path d="M16 2v4M8 2v4M3 10h18"/></svg>
        </div>
        <div>
        <div class="cell-title cell-title--link" @click="openDetail(row)">{{ row.name || '—' }}</div>
        <div class="text-sub">ID: {{ row.id }}</div>
        </div>
        </div>
      </template>

      <template #cell-category="{ row }">
        <StatusPill tone="info">{{ kindName(row.categoryType) }}</StatusPill>
      </template>

      <template #cell-date="{ row }">
        <span>{{ row.date ? day(row.date) : t('adminOverview.undated') }}</span>
        <span v-if="isPast(row.date)" class="text-sub past" data-testid="past">{{ t('adminEvents.past') }}</span>
      </template>

      <template #cell-status="{ row }">
        <span class="status" :class="statusClass(row.status)">
        <span class="status-dot"></span>
        {{ eventStatus(row.status) }}
        </span>
      </template>

      <template #cell-actions="{ row }">
        <div class="actions">
        <button
        v-if="row.status !== 'ACTIVE'"
        class="action-btn action-btn--activate"
        @click="openActivate(row)"
        :title="$t('adminEvents.activateAssign')"
        >
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"/><polyline points="22 4 12 14.01 9 11.01"/></svg>
        </button>
        <button class="action-btn action-btn--edit" @click="openEdit(row)" :title="t('adminEvents.edit')">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/><path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"/></svg>
        </button>
        <button class="action-btn action-btn--danger" @click="remove(row)" :title="t('adminEvents.delete')">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/></svg>
        </button>
        </div>
      </template>
      <template v-if="total > 0" #footer>
        <ListPager v-model:page="page" :total-pages="totalPages" :from="startIndex" :to="endIndex" :total="total" />
      </template>
    </DataTable>

    <!-- Delete error -->
    <p v-if="deleteError" class="inline-error">{{ deleteError }}</p>

    <!-- Detail Dialog -->
    <div v-if="detailOpen" class="dialog-overlay" @click.self="closeDetail">
      <div class="dialog dialog--wide">
        <div class="dialog-header">
          <h3>{{ detail?.name || t('adminEvents.info') }}</h3>
          <button class="dialog-close" @click="closeDetail">&times;</button>
        </div>

        <div class="dialog-body" v-if="detailLoading">
          <div class="loading"><div class="spinner"></div><span>{{ $t('adminEvents.loading') }}</span></div>
        </div>

        <div class="dialog-body" v-else-if="detail">
          <!-- Info -->
          <div class="detail-section">
            <h4 class="detail-heading">{{ t('adminEvents.info') }}</h4>
            <div class="detail-grid">
              <div class="detail-item"><span class="detail-label">{{ t('adminEvents.category') }}</span><StatusPill tone="info">{{ kindName(detail.categoryType) }}</StatusPill></div>
              <div class="detail-item"><span class="detail-label">{{ t('adminEvents.status') }}</span><span class="status" :class="statusClass(detail.status)"><span class="status-dot"></span>{{ eventStatus(detail.status) }}</span></div>
              <div class="detail-item"><span class="detail-label">{{ t('adminEvents.date') }}</span><span>{{ detail.date ? day(detail.date) : t('adminOverview.undated') }}</span></div>
              <div class="detail-item"><span class="detail-label">{{ t('adminEvents.adminCreated') }}</span><span>{{ t(detail.adminCreated ? 'common.yes' : 'common.no') }}</span></div>
              <div v-if="detail.groomName" class="detail-item"><span class="detail-label">{{ t('adminEvents.groom') }}</span><span>{{ detail.groomName }}</span></div>
              <div v-if="detail.brideName" class="detail-item"><span class="detail-label">{{ t('adminEvents.bride') }}</span><span>{{ detail.brideName }}</span></div>
            </div>
          </div>

          <!-- URLs / QR -->
          <div class="detail-section" v-if="detail.galleryUrl || detail.invitationUrl">
            <h4 class="detail-heading">{{ t('adminEvents.urlsQr') }}</h4>
            <div class="qr-grid">
              <div v-if="detail.galleryUrl" class="qr-card">
                <div class="qr-label">{{ $t('adminEvents.qrGallery') }}</div>
                <img :src="qrUrl(detail.galleryUrl)" alt="Gallery QR" class="qr-img" />
                <a :href="detail.galleryUrl" target="_blank" class="qr-link">{{ detail.galleryUrl }}</a>
              </div>
              <div v-if="detail.invitationUrl" class="qr-card">
                <div class="qr-label">{{ $t('adminEvents.qrInvitation') }}</div>
                <img :src="qrUrl(detail.invitationUrl)" alt="Invitation QR" class="qr-img" />
                <a :href="detail.invitationUrl" target="_blank" class="qr-link">{{ detail.invitationUrl }}</a>
              </div>
              <div v-if="detail.privateInvitationUrl" class="qr-card">
                <div class="qr-label">{{ t('adminEvents.privateInvite') }}</div>
                <img :src="qrUrl(detail.privateInvitationUrl)" alt="Private QR" class="qr-img" />
                <a :href="detail.privateInvitationUrl" target="_blank" class="qr-link">{{ detail.privateInvitationUrl }}</a>
              </div>
            </div>
          </div>

          <!-- Packages -->
          <div class="detail-section">
            <h4 class="detail-heading">{{ t('adminEvents.packagesHeading') }}</h4>
            <div v-if="!detail.packages?.length" class="detail-empty">{{ t('adminEvents.noPackages') }}</div>
            <div v-else class="pkg-list">
              <div v-for="pkg in detail.packages" :key="pkg.id" class="pkg-card">
                <div class="pkg-header">
                  <StatusPill tone="info">{{ packageName(pkg.packageType) }}</StatusPill>
                  <span class="status" :class="pkg.status === 'ACTIVE' ? 'status--green' : 'status--red'">
                    <span class="status-dot"></span>{{ packageStatus(pkg.status) }}
                  </span>
                </div>
                <div class="pkg-details">
                  <span>{{ t('adminEvents.storageLimit') }}: {{ pkg.storageLimitFormatted || '—' }}</span>
                  <span v-if="pkg.accessUntil">{{ t('adminEvents.accessUntil') }}: {{ momentDay(pkg.accessUntil) }}</span>
                </div>
              </div>
            </div>
          </div>

          <!-- Storage -->
          <div class="detail-section">
            <h4 class="detail-heading">{{ t('adminEvents.galleryStorageH') }}</h4>
            <div class="storage-bar-wrap">
              <div class="storage-info">
                <span>{{ $t('ui.used') }}: <strong>{{ detail.storageUsedFormatted }}</strong></span>
                <span v-if="storageLimit">/ {{ storageLimit }}</span>
              </div>
              <div v-if="storagePct !== null" class="storage-bar">
                <div class="storage-fill" :style="{ width: Math.min(storagePct, 100) + '%' }" :class="{ 'storage-fill--warn': storagePct > 80 }"></div>
              </div>
            </div>
          </div>
        </div>

        <div class="dialog-footer">
          <button class="btn-cancel" @click="closeDetail">{{ t('adminEvents.close') }}</button>
        </div>
      </div>
    </div>

    <!-- Activate Dialog -->
    <div v-if="activateDialogOpen" class="dialog-overlay" @click.self="closeActivateDialog">
      <div class="dialog">
        <div class="dialog-header">
          <h3>{{ t('adminEvents.activate') }}</h3>
          <button class="dialog-close" @click="closeActivateDialog">&times;</button>
        </div>

        <div class="dialog-body">
          <p class="activate-info">
            {{ $t('ui.activateExplain', { name: activateTarget?.name }) }}
          </p>

          <div class="form-group">
            <label>{{ t('adminEvents.packageType') }} <span class="req">*</span></label>
            <select v-model="activatePackageType" class="form-input">
              <option value="" disabled>{{ t('adminEvents.selectPackage') }}</option>
              <option v-for="pt in packageTypeOptions" :key="pt" :value="pt">{{ packageName(pt) }}</option>
            </select>
          </div>

          <p v-if="activateError" class="form-error">{{ activateError }}</p>
        </div>

        <div class="dialog-footer">
          <button class="btn-cancel" @click="closeActivateDialog">{{ t('adminEvents.cancel') }}</button>
          <button class="btn-activate" :disabled="activating" @click="activateEvent">
            {{ activating ? $t('common.loading') : $t('ui.activate') }}
          </button>
        </div>
      </div>
    </div>

    <!-- Create/Edit Dialog -->
    <div v-if="dialogOpen" class="dialog-overlay" @click.self="closeDialog">
      <div class="dialog">
        <div class="dialog-header">
          <h3>{{ t(editingId ? 'adminEvents.editTitle' : 'adminEvents.createTitle') }}</h3>
          <button class="dialog-close" @click="closeDialog">&times;</button>
        </div>

        <div class="dialog-body">
          <div class="form-grid">
            <div class="form-group form-group--full">
              <label>{{ t('adminEvents.eventName') }} <span class="req">*</span></label>
              <input v-model="form.name" type="text" :placeholder="t('adminEvents.namePlaceholder')" class="form-input" />
            </div>
            <div class="form-group">
              <label>{{ t('adminEvents.category') }} <span class="req">*</span></label>
              <select v-model="form.categoryType" class="form-input">
                <option value="" disabled>{{ t('adminEvents.selectCategory') }}</option>
                <option v-for="cat in categoryOptions" :key="cat" :value="cat">{{ kindName(cat) }}</option>
              </select>
            </div>
            <div class="form-group">
              <label>{{ t('adminEvents.eventDate') }}</label>
              <input
                v-model="form.dateDisplay"
                type="text"
                :placeholder="t('adminEvents.dateMask')"
                maxlength="10"
                class="form-input"
                @input="onDateInput"
              />
            </div>
            <div class="form-group">
              <label>{{ t('adminEvents.groomName') }}</label>
              <input v-model="form.groomName" type="text" :placeholder="t('adminEvents.groomPlaceholder')" class="form-input" />
            </div>
            <div class="form-group">
              <label>{{ t('adminEvents.brideName') }}</label>
              <input v-model="form.brideName" type="text" :placeholder="t('adminEvents.bridePlaceholder')" class="form-input" />
            </div>
            <div class="form-group form-group--full">
              <AuthLocationInput
                v-model="form.location"
                :label="t('adminEvents.location')"
                :placeholder="t('adminEvents.venuePlaceholder')"
              />
            </div>
            <div v-if="!editingId" class="form-group form-group--full">
              <label>{{ t('adminEvents.invitationTpl') }}</label>
              <select v-model="form.invitationName" class="form-input">
                <option value="">{{ t('adminEvents.noneSetLater') }}</option>
                <option v-for="tpl in templates" :key="tpl.id" :value="tpl.path">
                  {{ tpl.name }}
                </option>
              </select>
            </div>
          </div>

          <p v-if="formError" class="form-error">{{ formError }}</p>
        </div>

        <div class="dialog-footer">
          <button class="btn-cancel" @click="closeDialog">{{ t('adminEvents.cancel') }}</button>
          <button class="btn-save" :disabled="saving" @click="save">
            {{ saving ? t('common.loading') : t(editingId ? 'adminEvents.save' : 'adminEvents.create') }}
          </button>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup>
import { useAdminNames } from '@/composables/useAdminNames'
import { confirmDialog } from '@/composables/useConfirm'
import DataTable from '@/components/ui/DataTable.vue'
import ListPager from '@/components/ui/ListPager.vue'
import StatusPill from '@/components/ui/StatusPill.vue'
import Toolbar from '@/components/ui/Toolbar.vue'
import PageHeader from '@/components/ui/PageHeader.vue'
import { useI18n } from "vue-i18n";

const { t: tt } = useI18n()

const columns = computed(() => [
  { key: 'checkbox', label: '' },
  { key: 'eventName', label: tt('adminEvents.eventName') },
  { key: 'category', label: tt('adminEvents.category') },
  { key: 'date', label: tt('adminEvents.date') },
  { key: 'status', label: tt('adminEvents.status') },
  { key: 'actions', label: tt('adminEvents.actions'), align: 'right' },
])

const { t } = useI18n();
const { kindName, eventStatus, packageName, packageStatus, day, momentDay } = useAdminNames();
import { ref, reactive, computed, onBeforeUnmount, onMounted, watch } from "vue";
import { useRoute, useRouter } from "vue-router";
import { eventsService } from "@/services/events.service";
import { adminEventsSource } from "@/services/pagedSources";
import { invitationTemplateService } from "@/services/invitationTemplate.service";
import { todayInSkopje } from "@/utils/gift";
import { EventCategoryEnum } from "@/enums/EventCategory";
import { getErrorMessage } from "@/services/apiError";
import AuthLocationInput from "@/components/auth/AuthLocationInput.vue";

const categoryOptions = Object.values(EventCategoryEnum);
/** The rows of the page on screen: the server pages the list (IVA-12.4). */
const events = ref([]);
const paginated = events;
const loading = ref(true);
const loadError = ref("");
const templates = ref([]);

/* ---- filters and paging, kept in the address ---- */
// CPay round 2 (5): the payments console links an event here as ?q=<name>.
const route = useRoute();
const router = useRouter();
const inAddress = (key) => (typeof route?.query?.[key] === "string" ? route.query[key] : "");

const searchQuery = ref(inAddress("q"));
const selectedCategory = ref(categoryOptions.includes(inAddress("category")) ? inAddress("category") : "");
/** As on the server; PLANNING is an agency's own word and no event's status. */
const STATUSES = ["DRAFT", "PENDING", "ACTIVE", "COMPLETED", "SUSPENDED", "ARCHIVED"];
const selectedStatus = ref(STATUSES.includes(inAddress("status")) ? inAddress("status") : "");
const page = ref(Math.max(1, Number.parseInt(inAddress("page"), 10) || 1));
const perPage = 10;
const SEARCH_DEBOUNCE_MS = 300;

const total = ref(0);
const totalPages = ref(1);
const startIndex = computed(() => (total.value === 0 ? 0 : (page.value - 1) * perPage + 1));
const endIndex = computed(() => Math.min((page.value - 1) * perPage + events.value.length, total.value));

const source = adminEventsSource();
/** Only the newest answer counts: a slow page must not overwrite the one asked for after it. */
let asked = 0;

/** @param fresh something was created, changed or deleted: a whole list held for an old server is stale */
async function fetchEvents({ fresh = false } = {}) {
  const turn = ++asked;
  loading.value = true;
  loadError.value = "";
  try {
    if (fresh) source.invalidate();
    const found = await source.load({
      q: searchQuery.value.trim(),
      categoryType: selectedCategory.value,
      status: selectedStatus.value,
      page: page.value - 1,
      size: perPage,
    });
    if (turn !== asked) return;
    events.value = found.content;
    total.value = found.totalElements;
    totalPages.value = Math.max(1, found.totalPages);
    // The last row of the last page was just deleted: step back to a page that exists.
    if (page.value > totalPages.value) page.value = totalPages.value;
  } catch (e) {
    if (turn !== asked) return;
    console.error("Failed to load events:", e);
    events.value = [];
    total.value = 0;
    totalPages.value = 1;
    loadError.value = getErrorMessage(e);
  } finally {
    if (turn === asked) loading.value = false;
  }
}

/** The address follows the screen; defaults are left out so a plain link stays plain. */
function writeAddress() {
  if (!router?.replace) return;
  const query = { ...route.query };
  const put = (key, value) => (value ? (query[key] = value) : delete query[key]);
  put("q", searchQuery.value.trim());
  put("category", selectedCategory.value);
  put("status", selectedStatus.value);
  put("page", page.value > 1 ? String(page.value) : "");
  router.replace({ query })?.catch?.(() => {});
}

function reload() {
  writeAddress();
  return fetchEvents();
}

/** A new filter starts from its first page. */
function filtersChanged() {
  if (page.value === 1) reload();
  else page.value = 1;
}

onMounted(() => fetchEvents());
watch(page, reload);
watch([selectedCategory, selectedStatus], filtersChanged);

let searchTimer = null;
watch(searchQuery, () => {
  clearTimeout(searchTimer);
  searchTimer = setTimeout(filtersChanged, SEARCH_DEBOUNCE_MS);
});
onBeforeUnmount(() => clearTimeout(searchTimer));


/* ---- selection ---- */
const selected = ref(new Set());

function toggleRow(id) {
  const s = new Set(selected.value);
  if (s.has(id)) s.delete(id); else s.add(id);
  selected.value = s;
}

const allPageSelected = computed(() =>
  paginated.value.length > 0 && paginated.value.every(r => selected.value.has(r.id))
);

const somePageSelected = computed(() =>
  !allPageSelected.value && paginated.value.some(r => selected.value.has(r.id))
);

function toggleAllPage() {
  const s = new Set(selected.value);
  if (allPageSelected.value) {
    paginated.value.forEach(r => s.delete(r.id));
  } else {
    paginated.value.forEach(r => s.add(r.id));
  }
  selected.value = s;
}

function clearSelection() {
  selected.value = new Set();
}

const bulkError = ref("");

async function bulkDelete() {
  const ids = [...selected.value];
  if (!ids.length) return;
  bulkError.value = "";
  try {
    await eventsService.bulkDelete(ids);
    selected.value = new Set();
    await fetchEvents({ fresh: true });
  } catch (e) {
    bulkError.value = getErrorMessage(e);
  }
}

/* ---- dialog ---- */
const dialogOpen = ref(false);
const editingId = ref(null);
const saving = ref(false);
const formError = ref("");

const defaultForm = () => ({
  name: "",
  categoryType: "",
  date: "",
  dateDisplay: "",
  groomName: "",
  brideName: "",
  location: { name: "", address: "", lat: null, lng: null, placeId: null },
  invitationName: "",
});

function onDateInput(e) {
  let v = e.target.value.replace(/[^0-9]/g, "");
  if (v.length > 8) v = v.slice(0, 8);
  // The dots come by themselves: dd.mm.yyyy
  if (v.length >= 5) v = v.slice(0, 2) + "." + v.slice(2, 4) + "." + v.slice(4);
  else if (v.length >= 3) v = v.slice(0, 2) + "." + v.slice(2);
  form.value.dateDisplay = v;
  // Parse to ISO when complete
  if (v.length === 10) {
    const [dd, mm, yyyy] = v.split(".");
    form.value.date = `${yyyy}-${mm}-${dd}`;
  } else {
    form.value.date = "";
  }
}

const form = ref(defaultForm());

async function fetchTemplates(category) {
  if (!category) { templates.value = []; return; }
  try {
    templates.value = await invitationTemplateService.listByCategory(category);
  } catch { templates.value = []; }
}

watch(() => form.value.categoryType, (cat) => {
  if (!editingId.value) fetchTemplates(cat);
});

function openCreate() {
  editingId.value = null;
  form.value = defaultForm();
  formError.value = "";
  dialogOpen.value = true;
}

async function openEdit(event) {
  editingId.value = event.id;
  formError.value = "";
  form.value = defaultForm();
  dialogOpen.value = true;

  try {
    const full = await eventsService.getById(event.id);
    const loc = full.location || {};
    const isoDate = full.date ? full.date.substring(0, 10) : "";
    form.value = {
      name: full.name || "",
      categoryType: full.categoryType || "",
      date: isoDate,
      dateDisplay: isoDate ? isoDate.slice(8, 10) + "." + isoDate.slice(5, 7) + "." + isoDate.slice(0, 4) : "",
      groomName: full.invitation?.groomName || "",
      brideName: full.invitation?.brideName || "",
      location: {
        name: loc.name || "",
        address: loc.addressLine || loc.address || "",
        lat: loc.latitude ?? loc.lat ?? null,
        lng: loc.longitude ?? loc.lng ?? null,
        placeId: loc.placeId ?? null,
      },
      invitationName: full.invitation?.invitationName || "",
    };
  } catch {
    formError.value = t("adminEvents.detailsFailed");
  }
}

function closeDialog() {
  dialogOpen.value = false;
  editingId.value = null;
  formError.value = "";
}

async function save() {
  formError.value = "";

  if (!form.value.name.trim()) { formError.value = t("adminEvents.need.name"); return; }
  if (!form.value.categoryType) { formError.value = t("adminEvents.need.category"); return; }

  const loc = form.value.location || {};
  const hasLocation = loc.name || loc.address || loc.lat != null;
  const payload = {
    name: form.value.name.trim(),
    categoryType: form.value.categoryType,
    date: form.value.date || null,
    groomName: form.value.groomName.trim() || null,
    brideName: form.value.brideName.trim() || null,
    location: hasLocation ? {
      name: loc.name || loc.address || null,
      type: "VENUE",
      addressLine: loc.address || null,
      latitude: loc.lat,
      longitude: loc.lng,
      isActive: true,
    } : null,
    invitationName: form.value.invitationName || null,
  };

  saving.value = true;
  try {
    if (editingId.value) {
      const updated = await eventsService.update(editingId.value, payload);
      const idx = events.value.findIndex(e => e.id === editingId.value);
      if (idx !== -1) events.value[idx] = { ...events.value[idx], ...updated }; source.invalidate();
    } else {
      await eventsService.createAdmin(payload);
      // Newest first: the new event is on the first page.
      if (page.value === 1) await fetchEvents({ fresh: true });
      else { source.invalidate(); page.value = 1; }
    }
    closeDialog();
  } catch (e) {
    formError.value = getErrorMessage(e);
  } finally {
    saving.value = false;
  }
}

/* ---- activate ---- */
const packageTypeOptions = [
  "INV_BASIC", "INV_PRO", "INV_PREMIUM",
  "GALLERY_BASIC", "GALLERY_PREMIUM"
];
const activateDialogOpen = ref(false);
const activateTarget = ref(null);
const activatePackageType = ref("");
const activating = ref(false);
const activateError = ref("");

function openActivate(event) {
  activateTarget.value = event;
  activatePackageType.value = "";
  activateError.value = "";
  activateDialogOpen.value = true;
}

function closeActivateDialog() {
  activateDialogOpen.value = false;
  activateTarget.value = null;
  activateError.value = "";
}

async function activateEvent() {
  activateError.value = "";
  if (!activatePackageType.value) {
    activateError.value = t("adminEvents.need.package");
    return;
  }

  activating.value = true;
  try {
    const result = await eventsService.activateEvent(activateTarget.value.id, activatePackageType.value);
    const updated = result?.data ?? result;
    const idx = events.value.findIndex(e => e.id === activateTarget.value.id);
    if (idx !== -1) events.value[idx] = { ...events.value[idx], ...updated }; source.invalidate();
    closeActivateDialog();
  } catch (e) {
    activateError.value = getErrorMessage(e);
  } finally {
    activating.value = false;
  }
}

/* ---- detail ---- */
const detailOpen = ref(false);
const detail = ref(null);
const detailLoading = ref(false);

async function openDetail(row) {
  detailOpen.value = true;
  detailLoading.value = true;
  detail.value = null;
  try {
    const res = await eventsService.getAdminDetail(row.id);
    detail.value = res?.data ?? res;
  } catch (e) {
    console.error("Failed to load event detail:", e);
  } finally {
    detailLoading.value = false;
  }
}

function closeDetail() {
  detailOpen.value = false;
  detail.value = null;
}

const storageLimit = computed(() => {
  if (!detail.value?.packages?.length) return null;
  const active = detail.value.packages.find(p => p.status === "ACTIVE");
  return active?.storageLimitFormatted || null;
});

const storagePct = computed(() => {
  if (!detail.value?.packages?.length) return null;
  const active = detail.value.packages.find(p => p.status === "ACTIVE");
  if (!active || !active.storageLimitBytes) return null;
  return (detail.value.storageUsedBytes / active.storageLimitBytes) * 100;
});

/**
 * QR codes are drawn in the browser (IVA-4.4): the gallery address carries
 * the link's token now, and handing it to an outside QR service would give
 * the gallery away.
 */
const qrImages = reactive({});
const qrAsked = new Set();
function qrUrl(text) {
  if (!text) return "";
  if (!qrAsked.has(text)) {
    qrAsked.add(text);
    import("qrcode")
      .then((QRCode) => QRCode.toDataURL(text, { width: 150, margin: 1 }))
      .then((dataUrl) => { qrImages[text] = dataUrl; })
      .catch(() => {});
  }
  return qrImages[text] || "";
}


/* ---- delete ---- */
const deleteError = ref("");

async function remove(ev) {
  if (!(await confirmDialog(t("adminCommon.confirmDeleteEvent", { name: ev.name }), { danger: true }))) return;
  deleteError.value = "";
  try {
    await eventsService.remove(ev.id);
    await fetchEvents({ fresh: true });
  } catch (e) {
    deleteError.value = getErrorMessage(e);
  }
}

function statusClass(status) {
  if (status === "ACTIVE") return "status--green";
  if (status === "DRAFT") return "status--yellow";
  if (status === "PENDING") return "status--blue";
  return "status--red";
}

/** Its day is over in Skopje; today is not past yet. */
function isPast(date) {
  return Boolean(date) && String(date).slice(0, 10) < todayInSkopje();
}
</script>

<style scoped>
/* ---- Bulk bar ---- */
.past { display: block; }
.bulk-bar {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 12px 20px;
  background: var(--sunken);
  border: 1px solid var(--line);
  border-radius: 10px;
  margin-bottom: 16px;
}
.bulk-count { font-size: 13px; font-weight: 600; color: var(--ink-2); }
.bulk-btn {
  display: inline-flex; align-items: center; gap: 5px;
  padding: 6px 14px; border: 1px solid var(--line); border-radius: 8px;
  font-size: 13px; font-weight: 500; background: var(--card); color: var(--ink-2);
  cursor: pointer; transition: all 0.15s;
}
.bulk-btn:hover { background: var(--sunken); }
.bulk-btn--danger { color: #dc2626; border-color: #fecaca; }
.bulk-btn--danger:hover { background: #fef2f2; }

.bulk-error {
  font-size: 13px;
  color: #dc2626;
  font-weight: 500;
  margin-left: auto;
}

.inline-error {
  margin: 10px 0 0;
  padding: 10px 16px;
  background: #fef2f2;
  border: 1px solid #fecaca;
  border-radius: 10px;
  color: #dc2626;
  font-size: 13px;
  font-weight: 500;
}

.bulk-fade-enter-active, .bulk-fade-leave-active { transition: opacity 0.2s, transform 0.2s; }
.bulk-fade-enter-from, .bulk-fade-leave-to { opacity: 0; transform: translateY(-8px); }

/* ---- Selection ---- */
.th-check, .td-check { width: 40px; text-align: center; }
.th-check input, .td-check input { width: 16px; height: 16px; cursor: pointer; accent-color: var(--brand-main); }
.row-selected { background: #f0f4ff !important; }


.btn-create {
  display: inline-flex; align-items: center; gap: 6px;
  padding: 10px 20px; border: none; border-radius: 10px;
  background: var(--brand-main); color: var(--on-ivy);
  font-size: 14px; font-weight: 600; cursor: pointer;
  transition: background 0.2s;
}
.btn-create:hover { background: var(--brand-dark); }

/* Toolbar */

.filter-select {
  padding: 9px 14px; border: 1px solid var(--line); border-radius: 10px;
  font-size: 14px; background: var(--card); cursor: pointer; outline: none;
  min-width: 160px;
}
.filter-select:focus { border-color: var(--brand-main); }

/* Loading */
.loading { display: flex; align-items: center; justify-content: center; gap: 12px; padding: 60px 0; color: var(--ink-3); font-size: 14px; }
.spinner { width: 20px; height: 20px; border: 2.5px solid var(--line); border-top-color: var(--brand-main); border-radius: 50%; animation: spin 0.6s linear infinite; }
@keyframes spin { to { transform: rotate(360deg); } }

/* Table card */

.table thead tr { background: var(--sunken); border-bottom: 1px solid var(--line); }
.table th { padding: 14px 20px; font-size: 11px; font-weight: 600; color: var(--ink-3); text-transform: uppercase; letter-spacing: 0.05em; white-space: nowrap; }
.table td { padding: 14px 20px; font-size: 14px; border-bottom: 1px solid var(--sunken); vertical-align: middle; }
.table tbody tr:last-child td { border-bottom: none; }

.row-hover:hover { background: var(--sunken); }

.empty { text-align: center; color: var(--ink-4); padding: 40px 20px !important; }

/* Cell styles */
.cell-main { display: flex; align-items: center; gap: 12px; }
.icon-box { width: 38px; height: 38px; border-radius: 10px; display: flex; align-items: center; justify-content: center; flex-shrink: 0; }
.icon-box svg { width: 18px; height: 18px; }
.icon-box--indigo { background: #eef2ff; color: #4f46e5; }

.cell-title { font-weight: 600; color: var(--brand-main); }
.cell-title--link { cursor: pointer; text-decoration: underline; text-underline-offset: 2px; }
.cell-title--link:hover { opacity: 0.8; }
.text-sub { font-size: 12px; color: var(--ink-4); margin-top: 2px; }
.text-muted { color: var(--ink-3); }

/* Pills & status */

.status { display: inline-flex; align-items: center; gap: 6px; padding: 3px 10px; border-radius: 999px; font-size: 12px; font-weight: 600; }
.status-dot { width: 6px; height: 6px; border-radius: 50%; }
.status--green { background: #ecfdf5; color: #059669; border: 1px solid #a7f3d0; }
.status--green .status-dot { background: #10b981; }
.status--red { background: #fef2f2; color: #dc2626; border: 1px solid #fecaca; }
.status--red .status-dot { background: #ef4444; }
.status--yellow { background: #fffbeb; color: #d97706; border: 1px solid #fde68a; }
.status--yellow .status-dot { background: #f59e0b; }
.status--blue { background: #eff6ff; color: #2563eb; border: 1px solid #bfdbfe; }
.status--blue .status-dot { background: #3b82f6; }

/* Actions */
.td-actions { text-align: right; }
/* Always visible: DataTable rows carry no hover class, and touch screens have no hover. */
.actions { display: flex; justify-content: flex-end; gap: 6px; }

.action-btn {
  width: 32px; height: 32px; border-radius: 8px; border: none;
  display: inline-flex; align-items: center; justify-content: center;
  cursor: pointer; transition: all 0.15s; background: transparent; color: var(--ink-4);
}
.action-btn svg { width: 16px; height: 16px; }
.action-btn--activate:hover { background: #ecfdf5; color: #059669; }
.action-btn--edit:hover { background: #eff6ff; color: #2563eb; }
.action-btn--danger:hover { background: #fef2f2; color: #dc2626; }

/* Pagination */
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

/* ---- Dialog ---- */
.dialog-overlay {
  position: fixed; inset: 0; z-index: 1000;
  background: rgba(0,0,0,0.4);
  display: flex; align-items: center; justify-content: center;
  padding: 24px;
}

.dialog {
  background: var(--card); border-radius: 16px;
  width: 100%; max-width: 540px; max-height: 90vh;
  display: flex; flex-direction: column;
  box-shadow: 0 20px 60px rgba(0,0,0,0.15);
}

.dialog-header {
  display: flex; justify-content: space-between; align-items: center;
  padding: 20px 24px; border-bottom: 1px solid var(--line);
}
.dialog-header h3 { margin: 0; font-size: 18px; font-weight: 700; color: var(--ink); }
.dialog-close {
  background: none; border: none; font-size: 24px; color: var(--ink-4);
  cursor: pointer; line-height: 1; padding: 0;
}
.dialog-close:hover { color: var(--ink-2); }

.dialog-body {
  padding: 24px; overflow-y: auto; flex: 1;
}

.form-grid {
  display: grid; grid-template-columns: 1fr 1fr; gap: 16px;
}

.form-group { display: flex; flex-direction: column; gap: 4px; }
.form-group--full { grid-column: 1 / -1; }
.form-group label { font-size: 13px; font-weight: 600; color: var(--ink-2); }
.req { color: #dc2626; }

.form-input {
  padding: 9px 12px; border: 1px solid var(--line); border-radius: 8px;
  font-size: 14px; background: var(--card); outline: none;
  transition: border-color 0.2s;
}
.form-input:focus { border-color: var(--brand-main); }

.form-textarea {
  padding: 9px 12px; border: 1px solid var(--line); border-radius: 8px;
  font-size: 14px; background: var(--card); outline: none; resize: vertical;
  transition: border-color 0.2s; font-family: inherit;
}
.form-textarea:focus { border-color: var(--brand-main); }

.form-error {
  margin-top: 12px; padding: 8px 12px; background: #fef2f2;
  border: 1px solid #fecaca; border-radius: 8px;
  color: #dc2626; font-size: 13px; font-weight: 500;
}

.dialog-footer {
  display: flex; justify-content: flex-end; gap: 10px;
  padding: 16px 24px; border-top: 1px solid var(--line);
}

.btn-cancel {
  padding: 9px 20px; border: 1px solid var(--line); border-radius: 8px;
  background: var(--card); color: var(--ink-2); font-size: 14px; font-weight: 500;
  cursor: pointer; transition: all 0.15s;
}
.btn-cancel:hover { background: var(--sunken); }

.btn-save {
  padding: 9px 24px; border: none; border-radius: 8px;
  background: var(--brand-main); color: var(--on-ivy);
  font-size: 14px; font-weight: 600; cursor: pointer;
  transition: background 0.2s;
}
.btn-save:hover:not(:disabled) { background: var(--brand-dark); }
.btn-save:disabled { opacity: 0.6; cursor: not-allowed; }

.btn-activate {
  padding: 9px 24px; border: none; border-radius: 8px;
  background: #059669; color: #fff;
  font-size: 14px; font-weight: 600; cursor: pointer;
  transition: background 0.2s;
}
.btn-activate:hover:not(:disabled) { background: #047857; }
.btn-activate:disabled { opacity: 0.6; cursor: not-allowed; }

.activate-info {
  font-size: 14px; color: var(--ink-2); margin: 0 0 16px;
  line-height: 1.5;
}

/* ---- Detail dialog ---- */
.dialog--wide { max-width: 720px; }

.detail-section { margin-bottom: 20px; }
.detail-section:last-child { margin-bottom: 0; }
.detail-heading { font-size: 14px; font-weight: 700; color: var(--ink); margin: 0 0 10px; padding-bottom: 6px; border-bottom: 1px solid var(--sunken); }

.detail-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 8px 24px; }
.detail-item { display: flex; align-items: center; gap: 8px; font-size: 13px; }
.detail-label { color: var(--ink-3); font-weight: 500; min-width: 110px; }
.detail-empty { font-size: 13px; color: var(--ink-4); }

.qr-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(180px, 1fr)); gap: 16px; }
.qr-card { background: var(--sunken); border: 1px solid var(--line); border-radius: 12px; padding: 14px; text-align: center; }
.qr-label { font-size: 12px; font-weight: 700; color: var(--ink-2); text-transform: uppercase; letter-spacing: 0.05em; margin-bottom: 8px; }
.qr-img { width: 120px; height: 120px; border-radius: 8px; }
.qr-link { display: block; margin-top: 8px; font-size: 11px; color: #2563eb; word-break: break-all; text-decoration: none; }
.qr-link:hover { text-decoration: underline; }

.pkg-list { display: flex; flex-direction: column; gap: 8px; }
.pkg-card { background: var(--sunken); border: 1px solid var(--line); border-radius: 10px; padding: 12px 16px; }
.pkg-header { display: flex; align-items: center; gap: 10px; margin-bottom: 6px; }
.pkg-details { display: flex; gap: 20px; font-size: 12px; color: var(--ink-3); }

.storage-bar-wrap { padding: 4px 0; }
.storage-info { font-size: 13px; color: var(--ink-2); margin-bottom: 6px; }
.storage-info strong { color: var(--ink); }
.storage-bar { height: 8px; background: var(--line); border-radius: 4px; overflow: hidden; }
.storage-fill { height: 100%; background: #059669; border-radius: 4px; transition: width 0.3s; }
.storage-fill--warn { background: #d97706; }

@media (max-width: 600px) {
  .form-grid { grid-template-columns: 1fr; }
  }
</style>
