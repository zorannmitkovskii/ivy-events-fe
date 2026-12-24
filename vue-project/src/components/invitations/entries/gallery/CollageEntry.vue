<template>
  <EntryShell ref="shell" :colours="colours" :label="tapLabel" :is-edit-mode="isEditMode" :play-ms="900" @tap="emit('tap')" @enter="emit('enter')" @fading="emit('fading')">
    <template #edit-button><slot name="edit-button" /></template>
    <template #default="{ playing }">
      <span v-if="photos.length" class="collage" :class="{ 'collage--playing': playing }" data-testid="entry-collage">
        <span v-for="(photo, i) in photos" :key="i" class="collage__item">
          <img :src="photo.thumbUrl || photo.url" :alt="photo.alt || ''" loading="eager" />
        </span>
      </span>
      <span class="card" :class="{ 'card--playing': playing }">
        <span v-if="dear" class="card__dear">{{ dear }}</span>
        <span class="card__names">{{ content.bride }}<template v-if="content.groom">{{ ' ' }}<span class="card__tail">&amp; {{ content.groom }}</span></template></span>
        <span v-if="content.dateText" class="card__date">{{ content.dateText }}</span>
        <span class="card__tap">{{ tapLabel }}</span>
      </span>
    </template>
  </EntryShell>
</template>

<script setup>
/** The couple's collage photos; the only place that draws them (TD-06 §3). */
import { ref } from 'vue';
import EntryShell from '../EntryShell.vue';

defineProps({
  photos: { type: Array, default: () => [] },
  content: { type: Object, required: true },
  dear: { type: String, default: '' },
  colours: { type: Object, required: true },
  tapLabel: { type: String, default: '' },
  isEditMode: { type: Boolean, default: false },
});
const emit = defineEmits(['tap', 'enter', 'fading']);
const shell = ref(null);
defineExpose({ enterSite: () => shell.value?.enterSite() });
</script>

<style scoped>
.collage {
  position: absolute;
  inset: 0;
  display: grid;
  grid-template-columns: repeat(2, 1fr);
  grid-auto-rows: 1fr;
  gap: 4px;
  padding: 4px;
  overflow: hidden;
  transition: transform 1s ease-in-out;
}
.collage--playing { transform: scale(1.35); }
.collage__item { position: relative; overflow: hidden; border-radius: 4px; min-height: 0; }
/* An odd number of photos leaves no hole in the grid. */
.collage__item:last-child:nth-child(odd) { grid-column: 1 / -1; }
.collage__item img { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover; display: block; }
.card {
  position: absolute;
  left: 50%;
  top: 50%;
  transform: translate(-50%, -50%);
  display: flex;
  flex-direction: column;
  gap: 12px;
  width: max-content;
  max-width: min(420px, calc(100% - 32px));
  padding: 28px 24px;
  border-radius: 12px;
  background: var(--e-paper);
  color: var(--e-ink);
  text-align: center;
  overflow-wrap: anywhere;
  transition: opacity 0.4s ease;
}
.card--playing { opacity: 0; }
.card__dear { font-family: var(--font-body); font-size: 16px; font-style: italic; }
.card__names { font-family: var(--font-heading); font-size: 34px; line-height: 1.15; }
.card__tail { display: inline-block; }
.card__date { font-family: var(--font-body); font-size: 16px; }
.card__tap { margin-top: 8px; font-family: var(--font-body); font-size: 15px; }
@container (min-width: 768px) {
  .collage { grid-template-columns: repeat(3, 1fr); gap: 8px; padding: 8px; }
  .collage__item:last-child:nth-child(odd) { grid-column: auto; }
  .collage__item:last-child:nth-child(3n + 1) { grid-column: 1 / -1; }
  .collage__item:last-child:nth-child(3n + 2) { grid-column: span 2; }
  .card__names { font-size: 46px; }
}
</style>
