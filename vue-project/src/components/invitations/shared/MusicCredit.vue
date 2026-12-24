<template>
  <p v-if="credit" class="music-credit" data-testid="music-credit">
    {{ t('music.creditLabel') }}: „{{ track.name }}“,
    <a :href="credit.siteUrl" target="_blank" rel="noopener">{{ credit.author }} ({{ credit.site }})</a>,
    <a :href="credit.licenseUrl" target="_blank" rel="noopener license">{{ credit.license }}</a>, {{ t('music.adapted') }}
  </p>
</template>

<script setup>
/** Names the author of the song at the bottom of the invitation, as CC BY asks. */
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import { trackById } from '@/config/musicTracks.js';

const props = defineProps({ trackId: { type: String, default: '' } });
const { t } = useI18n();
const track = computed(() => trackById(props.trackId));
const credit = computed(() => track.value?.credit || null);
</script>

<style scoped>
.music-credit {
  margin: 0;
  /* Clear of the sound button at the left and the mark in the middle. */
  padding: 12px 24px 72px;
  font-size: 12px;
  line-height: 1.5;
  text-align: center;
  color: inherit;
}
.music-credit a { color: inherit; }
</style>
