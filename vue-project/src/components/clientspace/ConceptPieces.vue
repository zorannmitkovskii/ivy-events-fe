<template>
  <div class="concept">
    <p v-if="description" class="long">{{ description }}</p>
    <ul>
      <li v-for="(piece, index) in pieces" :key="index">
        <img v-if="piece.imageUrl" :src="piece.imageUrl" :alt="piece.note || ''" loading="lazy" />
        <i v-else-if="piece.colour" :style="{ background: piece.colour }"></i>
        <span v-if="piece.note">{{ piece.note }}</span>
        <small v-if="piece.colour">{{ piece.colour }}</small>
        <a v-if="hostOf(piece.link)" :href="piece.link" target="_blank" rel="noopener noreferrer">{{ t('collections.source') }}: {{ hostOf(piece.link) }} ↗</a>
      </li>
    </ul>
  </div>
</template>

<script setup>
/** One idea: its words, pictures, colours and where they come from (AG-81). */
import { useI18n } from 'vue-i18n'

defineProps({ description: { type: String, default: null }, pieces: { type: Array, required: true } })
const { t } = useI18n()
/** The host of a web address; null for anything else, so nothing but a page is ever a link. */
function hostOf(link) {
  try {
    const url = new URL(link)
    return /^https?:$/.test(url.protocol) ? url.hostname : null
  } catch {
    return null
  }
}
</script>

<style scoped>
.concept { display: grid; gap: 12px; }
.long { margin: 0; white-space: pre-line; overflow-wrap: anywhere; }
.concept ul { display: grid; grid-template-columns: repeat(auto-fill, minmax(140px, 1fr)); gap: 12px; margin: 0; padding: 0; list-style: none; }
.concept li { display: grid; align-content: start; justify-content: stretch; gap: 6px; padding: 0; border: 0; overflow-wrap: anywhere; font-size: 14px; }
.concept img, .concept i { display: block; width: 100%; height: 140px; border-radius: 12px; object-fit: cover; }
.concept small { color: var(--ink-3); }
.concept a { display: inline-flex; align-items: center; min-height: 40px; color: var(--ivy); }
</style>
