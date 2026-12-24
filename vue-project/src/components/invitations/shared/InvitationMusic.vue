<template>
  <!-- In <body>: over the opening and the invitation, wherever that scrolls. -->
  <Teleport to="body">
    <button
      v-if="track && (started || !covered)"
      type="button"
      class="sound"
      :aria-pressed="playing ? 'true' : 'false'"
      :aria-label="t('music.sound')"
      data-testid="sound-toggle"
      @click="toggle"
    >
      <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
        <path d="M4 9.5v5h3.5L12 18.5v-13L7.5 9.5z" />
        <path v-if="playing" d="M15.5 9a4.2 4.2 0 0 1 0 6M18 6.5a7.8 7.8 0 0 1 0 11" />
        <path v-else d="m16 9.5 5 5m0-5-5 5" />
      </svg>
      <span v-if="!playing && !heard">{{ t('music.play') }}</span>
    </button>
  </Teleport>
</template>

<script setup>
/**
 * The invitation's song (TD-07 §8). Nothing is loaded or played before a tap:
 * the page calls start() inside the tap that opens the invitation, as browsers
 * allow sound only there. Turned off, it stays off for this visit.
 */
import { onBeforeUnmount, onMounted, ref, watch } from 'vue';
import { useI18n } from 'vue-i18n';
import { trackUrl } from '@/config/musicTracks.js';

const props = defineProps({
  /** config/musicTracks.js id; '' = none */
  track: { type: String, default: '' },
  /** The closed opening is over the invitation: nothing to turn on yet. */
  covered: { type: Boolean, default: false },
});
const { t } = useI18n();

const OFF_KEY = 'ivy_music_off';
const VOLUME = 0.6;
const FADE_MS = 1000;

const playing = ref(false);
const heard = ref(false);
// Once there, the button stays: turned off while the opening still plays, too.
const started = ref(false);
let audio = null;
let fadeTimer = 0;
let pausedByPage = false;

function turnedOff() {
  try { return sessionStorage.getItem(OFF_KEY) === '1'; } catch { return false; }
}
function rememberOff(off) {
  try { off ? sessionStorage.setItem(OFF_KEY, '1') : sessionStorage.removeItem(OFF_KEY); } catch { /* only for this visit */ }
}

function fadeIn() {
  clearInterval(fadeTimer);
  const began = Date.now();
  audio.volume = 0;
  fadeTimer = setInterval(() => {
    const part = Math.min(1, (Date.now() - began) / FADE_MS);
    if (audio) audio.volume = VOLUME * part;
    if (part === 1) clearInterval(fadeTimer);
  }, 50);
}

function play() {
  if (!audio) {
    audio = new Audio(trackUrl(props.track));
    audio.loop = true;
  }
  const mine = audio;
  playing.value = true;
  started.value = true;
  fadeIn();
  // Refused by the browser, or the file did not load: the button offers it again.
  Promise.resolve(mine.play()).then(() => { heard.value = true; }).catch(() => {
    if (audio === mine) playing.value = false;
  });
}

function pause() {
  clearInterval(fadeTimer);
  audio?.pause();
  playing.value = false;
}

/** The tap that opens the invitation. */
function start() {
  if (!props.track || playing.value || turnedOff()) return;
  play();
}

function toggle() {
  rememberOff(playing.value);
  if (playing.value) pause();
  else play();
}

function drop() {
  pause();
  audio = null;
  started.value = false;
  pausedByPage = false;
}

// A phone locked, or another app opened: the song does not go on by itself.
function onVisibility() {
  if (document.hidden) {
    pausedByPage = playing.value;
    if (pausedByPage) pause();
  } else if (pausedByPage) {
    pausedByPage = false;
    play();
  }
}

watch(() => props.track, drop);
onMounted(() => document.addEventListener('visibilitychange', onVisibility));
onBeforeUnmount(() => {
  document.removeEventListener('visibilitychange', onVisibility);
  drop();
});
defineExpose({ start });
</script>

<style scoped>
.sound {
  position: fixed;
  left: calc(12px + env(safe-area-inset-left));
  bottom: calc(12px + env(safe-area-inset-bottom));
  z-index: 110;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  min-width: 44px;
  min-height: 44px;
  padding: 0 12px;
  border: 1px solid rgba(31, 35, 40, 0.18);
  border-radius: 999px;
  background: rgba(255, 255, 255, 0.94);
  color: #1f2328;
  font: 500 14px/1 system-ui, sans-serif;
  box-shadow: 0 2px 10px rgba(0, 0, 0, 0.16);
  cursor: pointer;
}
.sound:focus-visible { outline: 3px solid #1f2328; outline-offset: 2px; }
@media print { .sound { display: none; } }
</style>
