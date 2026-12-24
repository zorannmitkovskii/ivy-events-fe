<template>
  <!-- What every opening drawn by this app shares (TD-07 §7.2): the whole of it
       is the button, "Skip" is there from the start, and it leaves by fading. -->
  <div class="entry-shell" :class="{ 'entry-shell--leaving': leaving }" :style="style" data-testid="entry-shell">
    <div v-if="isEditMode" class="entry-shell__edit"><slot name="edit-button" /></div>
    <button type="button" class="entry-shell__open" :aria-label="label" @click="emit('tap'); open()">
      <slot :playing="playing" />
    </button>
    <button v-if="!leaving" type="button" class="entry-shell__skip" data-testid="entry-skip" @click="emit('tap'); leave()">
      {{ t('invitation.skipIntro') }}
    </button>
  </div>
</template>

<script setup>
import { computed, onBeforeUnmount, ref } from 'vue';
import { useI18n } from 'vue-i18n';

const props = defineProps({
  colours: { type: Object, required: true },
  label: { type: String, default: '' },
  /** How long the opening plays after the tap, before it fades. */
  playMs: { type: Number, default: 1800 },
  isEditMode: { type: Boolean, default: false },
});
const emit = defineEmits(['tap', 'enter', 'fading']);
const { t } = useI18n();

const FADE_MS = 700;
const playing = ref(false);
const leaving = ref(false);
let timer = 0;

const style = computed(() => ({
  '--e-scene': props.colours.scene,
  '--e-paper': props.colours.paper,
  '--e-ink': props.colours.ink,
  '--e-accent': props.colours.accent,
  '--e-metal': props.colours.metal,
}));

function still() {
  return !!window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches;
}

function leave() {
  if (leaving.value) return;
  clearTimeout(timer);
  leaving.value = true;
  emit('fading');
  timer = setTimeout(() => emit('enter'), FADE_MS);
}

function open() {
  if (playing.value || leaving.value) return;
  if (still()) { leave(); return; }
  playing.value = true;
  timer = setTimeout(leave, props.playMs);
}

onBeforeUnmount(() => clearTimeout(timer));
defineExpose({ enterSite: open });
</script>

<style scoped>
.entry-shell {
  position: fixed;
  inset: 0;
  z-index: 100;
  background: var(--e-scene);
  color: var(--e-ink);
  transition: opacity 0.7s ease;
}
.entry-shell--leaving { opacity: 0; pointer-events: none; }
.entry-shell__open {
  position: absolute;
  inset: 0;
  width: 100%;
  padding: 0;
  border: 0;
  background: none;
  color: inherit;
  font: inherit;
  cursor: pointer;
}
.entry-shell__open:focus-visible { outline: 3px solid var(--e-ink); outline-offset: -8px; }
.entry-shell__skip {
  position: absolute;
  /* Under the language switch, as the animated intros' own. */
  top: max(56px, calc(env(safe-area-inset-top) + 48px));
  right: max(12px, env(safe-area-inset-right));
  min-height: 44px;
  padding: 0 16px;
  border: 1px solid currentColor;
  border-radius: 999px;
  background: var(--e-paper);
  color: var(--e-ink);
  font-family: var(--font-body, sans-serif);
  font-size: 13px;
  cursor: pointer;
}
.entry-shell__skip:focus-visible { outline: 3px solid var(--e-ink); outline-offset: 2px; }
.entry-shell__edit :deep(.section-edit-btn) { right: auto; left: 12px; }
</style>
