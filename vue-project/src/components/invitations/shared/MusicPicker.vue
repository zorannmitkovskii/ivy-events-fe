<template>
  <div class="music" role="group" :aria-label="t('music.title')" data-testid="music-picker">
    <div class="music__row">
      <button type="button" class="music__pick" :class="{ 'music__pick--active': !current }" :aria-pressed="current ? 'false' : 'true'" data-track="none" @click="emit('select', '')">
        <span class="music__name"><span v-if="!current" aria-hidden="true">✓ </span>{{ t('music.none') }}</span>
      </button>
    </div>
    <div v-for="track in MUSIC_TRACKS" :key="track.id" class="music__row">
      <button type="button" class="music__pick" :class="{ 'music__pick--active': track.id === current }" :aria-pressed="track.id === current ? 'true' : 'false'" :data-track="track.id" @click="emit('select', track.id)">
        <span class="music__name"><span v-if="track.id === current" aria-hidden="true">✓ </span>{{ track.name }}</span>
        <span class="music__kind">{{ t(`music.kinds.${track.kind}`) }}</span>
      </button>
      <button
        type="button"
        class="music__listen"
        :aria-label="t(listening === track.id ? 'music.stopNamed' : 'music.listenNamed', { name: track.name })"
        :data-listen="track.id"
        @click="listen(track.id)"
      >{{ t(listening === track.id ? 'music.stop' : 'music.listen') }}</button>
    </div>
    <p v-if="failed" class="music__hint" role="alert">{{ t('music.failed') }}</p>
    <p class="music__hint">{{ t('music.hint') }}</p>
  </div>
</template>

<script setup>
/** The invitation's song, in "Appearance". Plays only on "Listen" (TD-07 §8). */
import { onBeforeUnmount, ref } from 'vue';
import { useI18n } from 'vue-i18n';
import { MUSIC_TRACKS, trackUrl } from '@/config/musicTracks.js';

defineProps({ current: { type: String, default: '' } });
const emit = defineEmits(['select']);
const { t } = useI18n();

const listening = ref('');
const failed = ref(false);
let audio = null;

function stop() {
  audio?.pause();
  audio = null;
  listening.value = '';
}

function listen(id) {
  const again = listening.value === id;
  stop();
  failed.value = false;
  if (again) return;
  const mine = new Audio(trackUrl(id));
  audio = mine;
  listening.value = id;
  mine.onended = () => { if (audio === mine) stop(); };
  Promise.resolve(mine.play()).catch(() => {
    if (audio !== mine) return;
    stop();
    failed.value = true;
  });
}

onBeforeUnmount(stop);
</script>

<style scoped>
.music { display: grid; gap: 8px; }
.music__row { display: flex; gap: 8px; }
.music__pick {
  flex: 1;
  min-width: 0;
  min-height: 48px;
  display: grid;
  align-content: center;
  gap: 2px;
  padding: 8px 12px;
  border: 2px solid var(--line);
  border-radius: 10px;
  background: #fff;
  color: var(--ink-2);
  font: inherit;
  font-size: 14px;
  font-weight: 500;
  text-align: left;
  cursor: pointer;
}
.music__pick:hover { border-color: var(--ink-4); }
.music__pick--active { border-color: var(--brand-main, var(--ink-2)); background: var(--sunken); font-weight: 600; }
.music__kind { font-size: 13px; font-weight: 400; color: var(--ink-3); }
.music__listen {
  min-width: 84px;
  min-height: 48px;
  padding: 0 10px;
  border: 1px solid var(--line);
  border-radius: 10px;
  background: #fff;
  color: var(--ink-2);
  font: inherit;
  font-size: 13px;
  cursor: pointer;
}
.music__hint { margin: 0; font-size: 13px; color: var(--ink-3); }
</style>
