<template>
  <InvitationSectionPreview
    :title="t('weddingDetails.title')"
    section="details"
    :loading="loading"
    :empty="details.length === 0 && !heroImageUrl"
    :empty-title="t('weddingDetails.emptyTitle')"
  >
    <!-- The cover photo of the invitation, as guests see it -->
    <div v-if="heroImageUrl" class="hero-card" data-testid="details-hero">
      <h2 class="hero-card__title">{{ t('weddingDetails.heroImage') }}</h2>
      <img :src="heroImageUrl" alt="" class="hero-card__img" />
    </div>

    <div v-if="details.length" class="details-grid" data-testid="details-list">
      <div v-for="item in details" :key="item.id" class="detail-card" data-testid="details-row">
        <div v-if="item.type" class="detail-icon" aria-hidden="true">{{ EventDetailTypeIcon[item.type] }}</div>
        <h3 class="detail-title">{{ typeLabel(item) }}</h3>
        <p v-if="item.date || item.time" class="detail-meta">
          {{ item.date }}{{ item.date && item.time ? ' • ' : '' }}{{ item.time ? String(item.time).slice(0, 5) : '' }}
        </p>
        <div v-if="item.location?.venueName || item.location?.address" class="detail-location">
          <span class="detail-location-name">{{ item.location.venueName || item.location.address }}</span>
          <a v-if="mapUrl(item.location)" :href="mapUrl(item.location)" target="_blank" rel="noopener" class="detail-map-btn">
            {{ t('weddingDetails.showOnMap') }}
          </a>
        </div>
      </div>
    </div>
  </InvitationSectionPreview>
</template>

<script setup>
import { ref, computed, onMounted } from "vue";
import { useI18n } from "vue-i18n";
import { EventDetailTypeIcon, EventDetailTypeSortOrder } from "@/enums/EventDetailType.js";
import { eventDetailsService } from "@/services/eventDetails.service";
import { eventsService } from "@/services/events.service";
import { onboardingStore } from "@/store/onboarding.store";
import { withoutUnsavedExamples } from "@/utils/creationSteps";
import InvitationSectionPreview from "@/components/dashboard/InvitationSectionPreview.vue";

/**
 * "Детали за настанот" in the menu (TD-06 §6): the invitation's event
 * details and its cover photo, read only. They are changed in the
 * invitation's editor ("Edit in the invitation", section=details).
 */
const { t, te } = useI18n();

const items = ref([]);
const loading = ref(true);
const heroImageUrl = ref("");

// In the invitation's order; the editor's examples never.
const details = computed(() =>
  withoutUnsavedExamples(items.value, "eventDetails")
    .filter((i) => !i._example)
    .slice()
    .sort((a, b) => (EventDetailTypeSortOrder[a.type] || 99) - (EventDetailTypeSortOrder[b.type] || 99))
);

const typeLabel = (item) => (item.type && te(`detailTypes.${item.type}`) ? t(`detailTypes.${item.type}`) : item.type || "");

function mapUrl(loc) {
  if (!loc) return "";
  if (loc.mapUrl) return loc.mapUrl;
  if (loc.latitude != null && loc.longitude != null) {
    return `https://www.google.com/maps/search/?api=1&query=${loc.latitude},${loc.longitude}`;
  }
  return "";
}

async function fetchDetails(eventId) {
  try {
    const data = await eventDetailsService.listByEvent(eventId);
    items.value = Array.isArray(data) ? data : [];
  } catch (e) {
    console.error("Failed to load event details:", e);
    items.value = [];
  }
}

async function fetchHeroImage(eventId) {
  try {
    const event = await eventsService.getById(eventId);
    heroImageUrl.value = event?.heroImageUrl || "";
  } catch (e) {
    console.error("Failed to load hero image:", e);
  }
}

onMounted(async () => {
  const eventId = onboardingStore.eventId;
  if (!eventId) { loading.value = false; return; }
  await Promise.all([fetchDetails(eventId), fetchHeroImage(eventId)]);
  loading.value = false;
});
</script>

<style scoped>
.hero-card {
  margin-bottom: 16px;
  padding: 16px 20px;
  background: var(--dash-cream-card);
  border-radius: var(--dash-radius);
  border: 1px solid var(--dash-cream-border);
  box-shadow: var(--dash-shadow-sm);
}
.hero-card__title { margin: 0 0 12px; font-size: 15px; font-weight: 700; }
.hero-card__img { display: block; width: 100%; max-height: 320px; object-fit: cover; border-radius: 10px; }

.details-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(220px, 1fr));
  gap: 14px;
}
.detail-card {
  padding: 18px;
  background: var(--dash-cream-card);
  border-radius: var(--dash-radius);
  border: 1px solid var(--dash-cream-border);
  box-shadow: var(--dash-shadow-sm);
}
.detail-icon { font-size: 22px; margin-bottom: 6px; }
.detail-title { margin: 0; font-size: 15px; font-weight: 700; color: var(--neutral-900); }
.detail-meta { margin: 4px 0 0; font-size: 13px; color: var(--dash-muted); }
.detail-location { margin-top: 8px; display: grid; gap: 4px; font-size: 13px; }
.detail-location-name { color: var(--dash-ink, #1f2a24); overflow-wrap: anywhere; }
.detail-map-btn { color: var(--dash-sage-dark, #3b5a45); font-weight: 600; text-decoration: underline; }
</style>
