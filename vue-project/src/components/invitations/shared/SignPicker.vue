<template>
  <div data-testid="sign-picker">
    <div class="signs" role="group" :aria-label="t('sign.title')">
      <button
        v-for="look in ['', ...SIGN_LOOKS]"
        :key="look"
        type="button"
        class="signs__pick"
        :class="{ 'signs__pick--active': look === current, 'signs__pick--none': !look }"
        :aria-pressed="look === current ? 'true' : 'false'"
        :data-sign="look || 'none'"
        @click="emit('select', look)"
      >
        <!-- Our own drawing; the letters are escaped where it is made. -->
        <!-- eslint-disable-next-line vue/no-v-html -->
        <span v-if="look && initials.length" class="signs__mark" v-html="drawings[look]"></span>
        <span class="signs__name"><span v-if="look === current" aria-hidden="true">✓ </span>{{ t(`sign.looks.${look || 'none'}`) }}</span>
      </button>
    </div>
    <p class="signs__hint">{{ t(initials.length ? 'sign.hint' : 'sign.needsNames') }}</p>
  </div>
</template>

<script setup>
/** The couple's sign, in "Appearance": every look with their own letters. */
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import '@/animated/runtime/znak.js';
import { SIGN_LOOKS } from '@/config/signLooks.js';

const props = defineProps({
  current: { type: String, default: '' },
  initials: { type: Array, default: () => [] },
});
const emit = defineEmits(['select']);
const { t } = useI18n();

const drawings = computed(() => Object.fromEntries(
  SIGN_LOOKS.map((look) => [look, globalThis.ZNAK.svg({ look, ini: props.initials, font: '500 $ Georgia,serif' })]),
));
</script>

<style scoped>
.signs { display: grid; grid-template-columns: repeat(auto-fill, minmax(96px, 1fr)); gap: 8px; }
.signs__pick {
  min-height: 48px;
  display: grid;
  justify-items: center;
  align-content: center;
  gap: 6px;
  padding: 10px 6px;
  border: 2px solid var(--line);
  border-radius: 10px;
  background: #fff;
  color: var(--ink-2);
  font: inherit;
  font-size: 13px;
  font-weight: 500;
  cursor: pointer;
}
.signs__pick:hover { border-color: var(--ink-4); }
.signs__pick--active { border-color: var(--brand-main, var(--ink-2)); background: var(--sunken); font-weight: 600; }
.signs__pick--none { grid-column: 1 / -1; }
.signs__pick:focus-visible { outline: 3px solid var(--moss, #5e7f58); outline-offset: 2px; }
.signs__mark { width: 72px; height: 72px; }
.signs__mark :deep(svg) { display: block; width: 100%; height: 100%; }
.signs__hint { margin: 8px 0 0; font-size: 13px; color: var(--ink-3); }
</style>
