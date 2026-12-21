<template>
  <div class="dash-page">
    <PageHeader :title="t('weddingDetails.title')" :subtitle="t('weddingDetails.subtitle')" />

    <div class="toolbar">
      <div></div>
      <button class="btn-add" :disabled="allTypesUsed" @click="openCreate">
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 5v14M5 12h14"/></svg>
        {{ t('weddingDetails.addBtn') }}
      </button>
    </div>

    <!-- Loading -->
    <div v-if="loading" class="loading-msg">
      <div class="spinner"></div>
      <span>{{ t('weddingDetails.loading') }}</span>
    </div>

    <!-- Empty -->
    <div v-else-if="items.length === 0" class="empty-card">
      <div class="empty-icon">
        <svg width="48" height="48" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round">
          <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/>
          <polyline points="14 2 14 8 20 8"/>
          <line x1="16" y1="13" x2="8" y2="13"/>
          <line x1="16" y1="17" x2="8" y2="17"/>
          <polyline points="10 9 9 9 8 9"/>
        </svg>
      </div>
      <h3 class="empty-title">{{ t('weddingDetails.emptyTitle') }}</h3>
      <p class="empty-sub">{{ t('weddingDetails.emptyMessage') }}</p>
      <button class="btn-add" @click="openCreate">{{ t('weddingDetails.addBtn') }}</button>
    </div>

    <!-- Hero Image -->
    <div v-if="!loading" class="hero-image-card">
      <div class="hero-image-header">
        <div>
          <h3 class="hero-image-title">{{ t('weddingDetails.heroImage') }}</h3>
          <p class="hero-image-desc">{{ t('weddingDetails.heroImageDesc') }}</p>
        </div>
      </div>

      <input ref="heroFileInput" type="file" accept="image/*" class="hidden-file" @change="onHeroFileChange" />

      <div v-if="heroImageUrl" class="hero-preview-wrap">
        <img :src="heroImageUrl" alt="Hero" class="hero-preview-img" />
        <button class="hero-change-btn" :disabled="heroUploading" @click="heroFileInput?.click()">
          {{ heroUploading ? t('weddingDetails.heroUploading') : t('weddingDetails.changeHeroImage') }}
        </button>
      </div>

      <div v-else class="hero-upload-area" @click="heroFileInput?.click()">
        <div v-if="heroUploading" class="hero-uploading">
          <div class="spinner"></div>
          <span>{{ t('weddingDetails.heroUploading') }}</span>
        </div>
        <template v-else>
          <svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round">
            <rect x="3" y="3" width="18" height="18" rx="2" ry="2"/>
            <circle cx="8.5" cy="8.5" r="1.5"/>
            <polyline points="21 15 16 10 5 21"/>
          </svg>
          <span class="hero-upload-text">{{ t('weddingDetails.uploadHeroImage') }}</span>
        </template>
      </div>
    </div>

    <!-- Cards Grid -->
    <div v-if="!loading && items.length > 0" class="details-grid">
      <div v-for="item in sorted" :key="item.id" class="detail-card">
        <div class="detail-card-head">
          <div class="detail-icon" v-if="item.type">
            <span>{{ EventDetailTypeIcon[item.type] }}</span>
          </div>
          <div class="detail-actions">
            <button class="action-btn" @click="openEdit(item)" :title="$t('common.edit')">
              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/><path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"/></svg>
            </button>
            <button class="action-btn action-btn--delete" @click="onDelete(item)" :title="$t('common.delete')">
              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/></svg>
            </button>
          </div>
        </div>
        <h4 class="detail-title">{{ t('detailTypes.' + item.type) }}</h4>
        <p class="detail-meta" v-if="item.date || item.time">
          {{ item.date }}{{ item.date && item.time ? ' \u2022 ' : '' }}{{ item.time }}
        </p>
        <div v-if="item.location?.venueName || item.location?.address" class="detail-location">
          <span class="detail-location-name">\u{1F4CD} {{ item.location.venueName || item.location.address }}</span>
          <a v-if="getMapUrl(item.location)" :href="getMapUrl(item.location)" target="_blank" rel="noopener" class="detail-map-btn">
            {{ t('weddingDetails.showOnMap') }}
          </a>
        </div>
      </div>
    </div>

    <!-- Create/Edit Modal -->
    <BaseModal :open="modalOpen" :title="isEditing ? t('weddingDetails.editTitle') : t('weddingDetails.createTitle')" @close="closeModal">
      <div class="modal-form">
        <div class="form-group">
          <label class="form-label">{{ t('weddingDetails.fields.type') }} *</label>
          <select v-model="form.type" class="form-input" :disabled="isEditing">
            <option value="" disabled>{{ t('weddingDetails.fields.typePh') }}</option>
            <option v-if="isEditing && form.type" :value="form.type">{{ t('detailTypes.' + form.type) }}</option>
            <template v-if="!isEditing">
              <option v-for="tp in availableTypes" :key="tp" :value="tp">{{ t('detailTypes.' + tp) }}</option>
            </template>
          </select>
        </div>

        <template v-if="!isCountdown">
          <div class="form-row">
            <div class="form-group">
              <label class="form-label">{{ t('weddingDetails.fields.date') }}</label>
              <DateInput input-class="form-input" v-model="form.date" />
            </div>
            <div class="form-group">
              <label class="form-label">{{ t('weddingDetails.fields.time') }}</label>
              <input type="time" v-model="form.time" class="form-input" />
            </div>
          </div>

          <div class="form-group">
            <AuthLocationInput
              :label="t('weddingDetails.fields.location')"
              :placeholder="t('weddingDetails.fields.locationPh')"
              v-model="form.location"
              :pick-on-map-label="t('weddingDetails.fields.pickOnMap')"
              :cancel-label="t('common.cancel')"
              :use-this-location-label="t('weddingDetails.fields.useThisLocation')"
              :search-placeholder="t('weddingDetails.fields.searchPlaces')"
              :locating-label="t('weddingDetails.fields.locateMe')"
              :locating-label-loading="t('weddingDetails.fields.locating')"
            />
          </div>
        </template>

        <p v-if="formError" class="form-error">{{ formError }}</p>
      </div>

      <template #footer>
        <button class="btn-cancel" @click="closeModal">{{ t('common.cancel') }}</button>
        <button class="btn-save" :disabled="saving" @click="saveForm">
          {{ saving ? '...' : t('common.save') }}
        </button>
      </template>
    </BaseModal>
  </div>
</template>

<script setup>
import { confirmDialog } from "@/composables/useConfirm";
import { getErrorMessage } from "@/services/apiError";
import PageHeader from '@/components/ui/PageHeader.vue'
import { ref, computed, onMounted } from "vue";
import { useI18n } from "vue-i18n";
import BaseModal from "@/components/ui/BaseModal.vue";
import DateInput from "@/components/generic/DateInput.vue";
import AuthLocationInput from "@/components/auth/AuthLocationInput.vue";
import { EventDetailType, EventDetailTypeIcon, EventDetailTypeSortOrder } from "@/enums/EventDetailType.js";
import { eventDetailsService } from "@/services/eventDetails.service";
import { eventsService } from "@/services/events.service";
import { invitationImagesService } from "@/services/invitationImages.service.js";
import { onboardingStore } from "@/store/onboarding.store";

const { t } = useI18n();

const allTypes = Object.values(EventDetailType);
const usedTypes = computed(() => items.value.map(i => i.type));
const availableTypes = computed(() => allTypes.filter(t => !usedTypes.value.includes(t)));
const allTypesUsed = computed(() => availableTypes.value.length === 0);
const isCountdown = computed(() => form.value.type === EventDetailType.COUNTDOWN);

function getMapUrl(loc) {
  if (!loc) return '';
  if (loc.mapUrl) return loc.mapUrl;
  if (loc.latitude != null && loc.longitude != null) {
    return `https://www.google.com/maps/search/?api=1&query=${loc.latitude},${loc.longitude}`;
  }
  return '';
}

/* ---- data ---- */
const items = ref([]);
const loading = ref(true);

const sorted = computed(() =>
  [...items.value].sort((a, b) =>
    (EventDetailTypeSortOrder[a.type] || 99) - (EventDetailTypeSortOrder[b.type] || 99)
  )
);

async function fetchData() {
  const eventId = onboardingStore.eventId;
  if (!eventId) { loading.value = false; return; }
  loading.value = true;
  try {
    const data = await eventDetailsService.listByEvent(eventId);
    items.value = Array.isArray(data) ? data : [];
  } catch (e) {
    console.error("Failed to load event details:", e);
    items.value = [];
  } finally {
    loading.value = false;
  }
}

/* ---- hero image ---- */
const heroImageUrl = ref("");
const heroUploading = ref(false);
const heroFileInput = ref(null);

async function fetchHeroImage() {
  const eventId = onboardingStore.eventId;
  if (!eventId) return;
  try {
    const event = await eventsService.getById(eventId);
    heroImageUrl.value = event?.heroImageUrl || "";
  } catch (e) {
    console.error("Failed to load hero image:", e);
  }
}

async function onHeroFileChange(e) {
  const file = e.target.files?.[0];
  if (!file) return;
  heroUploading.value = true;
  try {
    const result = await invitationImagesService.uploadHeroImage(onboardingStore.eventId, file);
    heroImageUrl.value = result?.url || "";
  } catch (e) {
    console.error("Failed to upload hero image:", e);
  } finally {
    heroUploading.value = false;
    if (heroFileInput.value) heroFileInput.value.value = "";
  }
}

onMounted(() => {
  fetchData();
  fetchHeroImage();
});

/* ---- modal ---- */
const modalOpen = ref(false);
const isEditing = ref(false);
const editingId = ref(null);
const saving = ref(false);
const formError = ref("");

const form = ref({
  type: "", date: "", time: "",
  location: { name: "", address: "", lat: null, lng: null, placeId: null },
});

function openCreate() {
  isEditing.value = false;
  editingId.value = null;
  form.value = {
    type: "", date: "", time: "",
    location: { name: "", address: "", lat: null, lng: null, placeId: null },
  };
  formError.value = "";
  modalOpen.value = true;
}

function openEdit(item) {
  isEditing.value = true;
  editingId.value = item.id;
  const loc = item.location;
  form.value = {
    type: item.type || "",
    date: item.date || "",
    time: item.time || "",
    location: loc ? {
      name: loc.venueName || "",
      address: loc.address || "",
      lat: loc.latitude ?? null,
      lng: loc.longitude ?? null,
      placeId: null,
    } : { name: "", address: "", lat: null, lng: null, placeId: null },
  };
  formError.value = "";
  modalOpen.value = true;
}

function closeModal() {
  modalOpen.value = false;
  editingId.value = null;
  formError.value = "";
}

async function saveForm() {
  formError.value = "";
  if (!form.value.type) { formError.value = t('weddingDetails.errors.typeRequired'); return; }

  saving.value = true;
  const eventId = onboardingStore.eventId;

  const loc = form.value.location;
  const location = (loc?.lat != null && loc?.lng != null) ? {
    venueName: loc.name || "",
    address: loc.address || "",
    latitude: loc.lat,
    longitude: loc.lng,
    mapUrl: `https://www.google.com/maps/search/?api=1&query=${loc.lat},${loc.lng}`,
  } : null;

  const payload = {
    type: form.value.type,
    eventId,
    ...(form.value.type !== EventDetailType.COUNTDOWN ? {
      date: form.value.date || null,
      time: form.value.time || null,
      location,
    } : {}),
  };

  try {
    if (isEditing.value) {
      await eventDetailsService.update(editingId.value, payload);
    } else {
      await eventDetailsService.create(payload);
    }
    closeModal();
    await fetchData();
  } catch (e) {
    formError.value = getErrorMessage(e);
  } finally {
    saving.value = false;
  }
}

async function onDelete(item) {
  if (!(await confirmDialog(t('weddingDetails.confirmDelete', { name: t('detailTypes.' + item.type) }), { danger: true }))) return;
  try {
    await eventDetailsService.remove(item.id);
    await fetchData();
  } catch (e) {
    console.error("Failed to delete event detail:", e);
  }
}
</script>

<style scoped>
.toolbar {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: 20px;
}

.btn-add {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 9px 18px;
  border: none;
  border-radius: 9px;
  background: var(--dash-sage);
  color: #fff;
  font-family: var(--font-ui);
  font-size: 13px;
  font-weight: 500;
  cursor: pointer;
  transition: background 0.15s;
}
.btn-add:hover { background: var(--dash-sage-dark); }
.btn-add:disabled { opacity: 0.5; cursor: not-allowed; }

.loading-msg {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 60px 0;
  justify-content: center;
  color: var(--dash-muted);
  font-size: 13px;
}
.spinner {
  width: 20px; height: 20px;
  border: 2.5px solid var(--dash-cream-border);
  border-top-color: var(--dash-sage);
  border-radius: 50%;
  animation: spin 0.6s linear infinite;
}
@keyframes spin { to { transform: rotate(360deg); } }

.empty-card {
  background: var(--dash-cream-card);
  border-radius: var(--dash-radius);
  border: 1px solid var(--dash-cream-border);
  box-shadow: var(--dash-shadow-sm);
  padding: 48px 24px;
  text-align: center;
  display: grid;
  place-items: center;
  gap: 8px;
}
.empty-icon { color: var(--dash-light); margin-bottom: 8px; }
.empty-title { font-family: var(--font-display); font-weight: 400; font-size: 18px; color: var(--dash-charcoal); margin: 0; }
.empty-sub { font-size: 13px; color: var(--dash-muted); margin: 0 0 8px; }

/* ---- Hero Image ---- */
.hero-image-card {
  background: var(--dash-cream-card);
  border: 1px solid var(--dash-cream-border);
  border-radius: var(--dash-radius);
  padding: 20px;
  margin-bottom: 20px;
}

.hero-image-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 14px;
}

.hero-image-title {
  font-size: 11px;
  letter-spacing: 0.12em;
  text-transform: uppercase;
  font-weight: 600;
  color: var(--dash-muted);
  margin: 0;
}

.hero-image-desc {
  font-size: 12px;
  color: var(--dash-light);
  margin: 4px 0 0;
}

.hidden-file {
  display: none;
}

.hero-preview-wrap {
  position: relative;
  border-radius: 10px;
  overflow: hidden;
  max-height: 220px;
}

.hero-preview-img {
  width: 100%;
  max-height: 220px;
  object-fit: cover;
  display: block;
}

.hero-change-btn {
  position: absolute;
  bottom: 12px;
  right: 12px;
  padding: 7px 16px;
  border: none;
  border-radius: 9px;
  background: rgba(30, 36, 32, 0.65);
  color: #fff;
  font-size: 12px;
  font-weight: 500;
  font-family: var(--font-ui);
  cursor: pointer;
  transition: background 0.15s;
}

.hero-change-btn:hover {
  background: rgba(30, 36, 32, 0.85);
}

.hero-change-btn:disabled {
  opacity: 0.6;
  cursor: not-allowed;
}

.hero-upload-area {
  border: 2px dashed var(--dash-cream-border);
  border-radius: 10px;
  padding: 40px 20px;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 8px;
  cursor: pointer;
  color: var(--dash-light);
  transition: border-color 0.2s, color 0.2s;
}

.hero-upload-area:hover {
  border-color: var(--dash-gold);
  color: var(--dash-gold);
}

.hero-upload-text {
  font-size: 12px;
  font-weight: 600;
}

.hero-uploading {
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 12px;
}

/* ---- Cards Grid ---- */
.details-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(300px, 1fr));
  gap: 16px;
}

.detail-card {
  background: var(--dash-cream-card);
  border: 1px solid var(--dash-cream-border);
  border-radius: var(--dash-radius);
  padding: 20px;
  transition: all 0.22s;
}
.detail-card:hover {
  box-shadow: var(--dash-shadow-md);
  transform: translateY(-2px);
}

.detail-card-head {
  display: flex;
  align-items: center;
  gap: 10px;
  margin-bottom: 12px;
}

.detail-icon {
  width: 36px; height: 36px;
  border-radius: 10px;
  background: var(--dash-sage-ghost);
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 18px;
}

.detail-actions {
  margin-left: auto;
  display: flex;
  gap: 4px;
  opacity: 0;
  transition: opacity 0.15s;
}
.detail-card:hover .detail-actions { opacity: 1; }

.action-btn {
  width: 30px; height: 30px;
  border-radius: 8px;
  border: none;
  background: transparent;
  color: var(--dash-light);
  cursor: pointer;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  transition: all 0.15s;
}
.action-btn:hover { background: var(--dash-sage-ghost); color: var(--dash-sage); }
.action-btn--delete:hover { background: var(--dash-blush-pale); color: #9a5e56; }

.detail-title {
  font-family: var(--font-display);
  font-size: 18px;
  font-weight: 400;
  color: var(--dash-charcoal);
  margin: 0 0 4px;
}

.detail-meta {
  font-size: 12px;
  color: var(--dash-muted);
  margin: 0 0 4px;
}

.detail-location {
  margin-top: 8px;
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}
.detail-location-name {
  font-size: 12px;
  color: var(--dash-ink);
}
.detail-map-btn {
  font-size: 10px;
  font-weight: 600;
  letter-spacing: 0.04em;
  text-transform: uppercase;
  color: var(--dash-sage);
  text-decoration: none;
  padding: 2px 8px;
  border: 1px solid var(--dash-sage-light);
  border-radius: 6px;
  transition: all 0.15s;
}
.detail-map-btn:hover {
  background: var(--dash-sage);
  color: #fff;
  border-color: var(--dash-sage);
}

/* ---- Modal Form ---- */
.modal-form { display: flex; flex-direction: column; gap: 16px; }
.form-group { display: flex; flex-direction: column; gap: 4px; }
.form-label { font-size: 10.5px; font-weight: 600; color: var(--dash-muted); text-transform: uppercase; letter-spacing: 0.08em; }
.form-input {
  padding: 9px 14px;
  border: 1.5px solid var(--dash-cream-border);
  border-radius: 9px;
  font-size: 13px;
  font-family: var(--font-ui);
  background: var(--dash-cream);
  color: var(--dash-ink);
  outline: none;
  transition: border-color 0.2s, box-shadow 0.2s;
}
.form-input:focus { border-color: var(--dash-sage-light); box-shadow: 0 0 0 3px rgba(90, 122, 82, 0.1); background: var(--dash-cream-card); }
.form-textarea { resize: vertical; font-family: inherit; }

.form-row {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 12px;
}

.form-error {
  padding: 8px 12px;
  background: var(--dash-blush-pale);
  border: 1px solid var(--dash-blush);
  border-radius: 8px;
  color: #9a5e56;
  font-size: 12px;
  font-weight: 500;
}

.btn-cancel {
  padding: 9px 20px; border: 1.5px solid var(--dash-cream-border); border-radius: 9px;
  background: var(--dash-cream-card); color: var(--dash-ink); font-size: 13px; font-weight: 500;
  font-family: var(--font-ui);
  cursor: pointer; transition: all 0.15s;
}
.btn-cancel:hover { border-color: var(--dash-sage-light); }

.btn-save {
  padding: 9px 20px; border: none; border-radius: 9px;
  background: var(--dash-sage); color: #fff; font-size: 13px; font-weight: 500;
  font-family: var(--font-ui);
  cursor: pointer; transition: all 0.15s;
}
.btn-save:hover { background: var(--dash-sage-dark); }
.btn-save:disabled { opacity: 0.6; cursor: not-allowed; }

@media (max-width: 600px) {
  .form-row { grid-template-columns: 1fr; }
  .details-grid { grid-template-columns: 1fr; }
}
</style>
