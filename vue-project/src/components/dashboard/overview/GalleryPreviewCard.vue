<template>
  <div class="card" data-testid="gallery-preview">
    <div class="card-header">
      <div class="card-title">{{ t("overview.galleryPreview") }}</div>
      <router-link v-if="!locked" :to="`/${lang}/dashboard/events/gallery`" class="card-action">
        {{ t("common.viewAll") }} &rarr;
      </router-link>
    </div>

    <!-- The same words as the gallery itself, so the two never disagree (US-04). -->
    <div v-if="locked" class="empty">
      {{ t("gallery.lockedBody") }}
      <router-link v-if="buysPackages" class="card-action" :to="{ name: 'dashboard.packages', params: { lang } }">{{ t("gallery.lockedAction") }}</router-link>
    </div>

    <div v-else-if="state === 'loading'" class="empty">{{ t("gallery.loading") }}</div>

    <div v-else-if="state === 'failed'" class="empty" role="alert">
      {{ t("gallery.errorTitle") }}
      <button type="button" class="card-action retry" @click="$emit('retry')">{{ t("settings.retry") }}</button>
    </div>

    <div v-else-if="images.length === 0" class="empty">{{ t("overview.noPhotosYet") }}</div>

    <template v-else>
      <p class="count" data-testid="gallery-count">{{ t("gallery.count", { count: total }) }}</p>
      <div class="preview-grid">
        <div v-for="img in images" :key="img.id" class="preview-item">
          <video v-if="isVideo(img) && img.thumb === img.url" :src="img.url" muted playsinline preload="metadata" />
          <img v-else :src="img.thumb" :alt="img.name || ''" loading="lazy" />
        </div>
      </div>
    </template>
  </div>
</template>

<script setup>
import { computed } from "vue";
import { useRoute } from "vue-router";
import { useI18n } from "vue-i18n";
import { hasRole } from "@/services/auth.service";
import { galleryLocked } from "@/store/eventPackages.store";
import { isVideo } from "@/utils/galleryItems";

const { t } = useI18n();
const route = useRoute();
const lang = computed(() => route.params.lang || "mk");
const locked = computed(galleryLocked);
// The package is not an agency staff member's to buy, as in the sidebar.
const buysPackages = !hasRole("AGENCY") && !hasRole("AGENCY_MEMBER");

defineProps({
  images: { type: Array, default: () => [] },
  total: { type: Number, default: 0 },
  /** loading | ready | failed */
  state: { type: String, default: "ready" }
});
defineEmits(["retry"]);
</script>

<style scoped>
.preview-grid {
  display: grid;
  grid-template-columns: repeat(6, 1fr);
  gap: 10px;
  margin-top: 14px;
}

.preview-item {
  border-radius: 10px;
  overflow: hidden;
  aspect-ratio: 1;
  background: var(--dash-sage-ghost);
}

.preview-item img,
.preview-item video {
  width: 100%;
  height: 100%;
  object-fit: cover;
  transition: transform 0.3s;
}

.preview-item:hover img {
  transform: scale(1.05);
}

.count {
  margin: 8px 0 0;
  color: var(--dash-muted);
  font-size: 13px;
}

.retry {
  border: 0;
  background: none;
  cursor: pointer;
}

.empty {
  margin-top: 14px;
  color: var(--dash-muted);
  font-size: 13px;
  text-align: center;
  padding: 24px 0;
}

@media (max-width: 768px) {
  .preview-grid { grid-template-columns: repeat(3, 1fr); }
}
</style>
