<template>
  <EntryShell ref="shell" :colours="colours" :label="tapLabel" :is-edit-mode="isEditMode" :play-ms="1900" @tap="emit('tap')" @enter="emit('enter')" @fading="emit('fading')">
    <template #edit-button><slot name="edit-button" /></template>
    <template #default="{ playing }">
      <span class="type" :class="{ 'type--playing': playing }">
        <span class="type__dear">{{ dear }}</span>
        <span class="type__names">
          <span class="type__line"><span class="type__word">{{ content.bride }}</span></span>
          <template v-if="content.groom">
            <span class="type__line type__line--amp"><span class="type__word">&amp;</span></span>
            <span class="type__line"><span class="type__word">{{ content.groom }}</span></span>
          </template>
        </span>
        <span class="type__rule" />
        <span class="type__date">{{ content.dateText }}</span>
        <span class="type__tap">{{ tapLabel }}</span>
      </span>
    </template>
  </EntryShell>
</template>

<script setup>
/** The names themselves are the opening: on the tap the lines part and leave. */
import { ref } from 'vue';
import EntryShell from './EntryShell.vue';

defineProps({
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
.type {
  position: absolute;
  inset: 0;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  padding: 110px 20px 40px;
  text-align: center;
}
.type__dear { font-family: var(--font-body); font-size: 17px; font-style: italic; margin-bottom: 24px; overflow-wrap: anywhere; }
.type__names { display: block; max-width: 100%; font-family: var(--font-heading); font-size: clamp(42px, 13cqi, 132px); line-height: 1.1; }
.type__line { display: block; overflow: hidden; overflow-wrap: anywhere; padding: 0 0.06em 0.08em; }
.type__line--amp { font-size: 0.6em; opacity: 0.75; }
.type__word { display: inline-block; max-width: 100%; animation: type-in 0.9s cubic-bezier(0.2, 0.7, 0.2, 1) both; transition: transform 1.2s cubic-bezier(0.7, 0, 0.3, 1), opacity 1s ease; }
.type__line:nth-child(2) .type__word { animation-delay: 0.15s; }
.type__line:nth-child(3) .type__word { animation-delay: 0.3s; }
.type__rule { width: 72px; height: 2px; margin: 24px 0; background: var(--e-metal); transition: transform 1.4s cubic-bezier(0.7, 0, 0.3, 1); }
.type__date { font-family: var(--font-body); font-size: 16px; }
.type__tap { margin-top: 40px; font-family: var(--font-body); font-size: 15px; }
.type__dear, .type__date, .type__tap { transition: opacity 0.5s ease; }
.type--playing .type__word { animation: none; opacity: 0; }
.type--playing .type__line:first-child .type__word { transform: translateY(-110%); }
.type--playing .type__line:last-child:not(:first-child) .type__word { transform: translateY(110%); }
.type--playing .type__rule { transform: scaleX(24); }
.type--playing .type__dear, .type--playing .type__date, .type--playing .type__tap { opacity: 0; }
@keyframes type-in { from { transform: translateY(105%); } to { transform: none; } }
@media (prefers-reduced-motion: reduce) { .type__word { animation: none; } }
</style>
