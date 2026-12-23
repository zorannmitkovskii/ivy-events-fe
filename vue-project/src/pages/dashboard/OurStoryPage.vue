<script setup>
import { computed, onMounted } from "vue";
import { useI18n } from "vue-i18n";

import { useOurStory } from "@/composables/useOurStory.js";
import { withoutUnsavedExamples } from "@/utils/creationSteps";
import InvitationSectionPreview from "@/components/dashboard/InvitationSectionPreview.vue";

/**
 * "Нашата приказна" in the menu (TD-06 §6): the invitation's story and its
 * photos, read only. They are changed in the invitation's editor ("Edit in
 * the invitation", section=story).
 */
const { t, te } = useI18n();

const { loading, error, items, images, loadStories } = useOurStory();

// The story in the invitation's order; the editor's examples never.
const stories = computed(() =>
  withoutUnsavedExamples(items.value, "ourStory")
    .filter((i) => !i._example)
    .slice()
    .sort((a, b) => (a.displayOrder ?? a.sortOrder ?? 0) - (b.displayOrder ?? b.sortOrder ?? 0))
);

const photos = computed(() => (images.value || []).filter((url) => typeof url === "string" && url));

const typeLabel = (item) => (item.type && te(`storyTypes.${item.type}`) ? t(`storyTypes.${item.type}`) : "");

onMounted(loadStories);
</script>

<template>
  <InvitationSectionPreview
    :title="t('ourStory.title')"
    section="story"
    :loading="loading"
    :error="error || ''"
    :empty="stories.length === 0 && photos.length === 0"
    :empty-title="t('ourStory.emptyTitle')"
  >
    <ol v-if="stories.length" class="story" data-testid="story-list">
      <li v-for="item in stories" :key="item.id" class="story__item" data-testid="story-row">
        <img v-if="item.imageUrl" :src="item.imageUrl" alt="" class="story__img" loading="lazy" />
        <div class="story__body">
          <div v-if="typeLabel(item)" class="story__type">{{ typeLabel(item) }}</div>
          <div v-if="item.title" class="story__title">{{ item.title }}</div>
          <p v-if="item.description" class="story__text">{{ item.description }}</p>
        </div>
      </li>
    </ol>

    <section v-if="photos.length" class="story-photos" data-testid="story-photos">
      <h2 class="story-photos__title">{{ t('editSection.controls.ourStoryImages') }}</h2>
      <div class="story-photos__grid">
        <img v-for="url in photos" :key="url" :src="url" alt="" class="story-photos__img" loading="lazy" />
      </div>
    </section>
  </InvitationSectionPreview>
</template>

<style scoped>
.story, .story-photos {
  margin: 0 0 16px;
  padding: 0;
  list-style: none;
  background: var(--dash-cream-card);
  border-radius: var(--dash-radius);
  border: 1px solid var(--dash-cream-border);
  box-shadow: var(--dash-shadow-sm);
}
.story__item { display: flex; gap: 16px; padding: 16px 20px; border-top: 1px solid var(--dash-cream-border); }
.story__item:first-child { border-top: none; }
.story__img { flex: none; width: 96px; height: 96px; object-fit: cover; border-radius: 10px; }
.story__body { flex: 1; min-width: 0; }
.story__type { font-size: 12px; font-weight: 700; letter-spacing: 0.03em; text-transform: uppercase; color: var(--dash-muted); }
.story__title { font-weight: 600; font-size: 15px; color: var(--neutral-900); overflow-wrap: anywhere; }
.story__text { margin: 4px 0 0; font-size: 14px; line-height: 1.5; color: var(--dash-ink, #1f2a24); white-space: pre-line; overflow-wrap: anywhere; }
.story-photos { padding: 16px 20px; }
.story-photos__title { margin: 0 0 12px; font-size: 15px; font-weight: 700; }
.story-photos__grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(110px, 1fr)); gap: 10px; }
.story-photos__img { width: 100%; aspect-ratio: 1; object-fit: cover; border-radius: 10px; }
@media (max-width: 480px) {
  .story__item { flex-direction: column; padding: 14px; }
  .story__img { width: 100%; height: auto; aspect-ratio: 4 / 3; }
}
</style>
