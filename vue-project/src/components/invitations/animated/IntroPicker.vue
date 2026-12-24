<template>
  <div class="intros" role="group" :aria-label="t('editSection.controls.entry')" data-testid="intro-picker">
    <button
      v-for="o in options"
      :key="o.id || 'none'"
      type="button"
      class="intro"
      :class="{ 'intro--active': o.id === current }"
      :aria-pressed="o.id === current ? 'true' : 'false'"
      :data-intro="o.id || 'none'"
      @click="emit('select', o.id)"
    >
      <span v-if="o.id === current" aria-hidden="true">✓ </span>{{ o.name }}
    </button>
    <p class="intros__hint">{{ t('animated.introHint') }}</p>
  </div>
</template>

<script setup>
/** The openings offered with an animated design, and "no animation" (id ''). */
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';

const props = defineProps({
  intros: { type: Array, required: true },
  current: { type: String, default: '' },
});
// Picking the chosen one again plays it again.
const emit = defineEmits(['select']);
const { t } = useI18n();
const options = computed(() => [...props.intros, { id: '', name: t('animated.noIntro') }]);
</script>

<style scoped>
.intros {
  display: grid;
  gap: 10px;
}
.intro {
  min-height: 48px;
  padding: 12px;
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
.intro:hover { border-color: var(--ink-4); }
.intro--active {
  border-color: var(--brand-main, var(--ink-2));
  background: var(--sunken);
  font-weight: 600;
}
.intros__hint {
  margin: 0;
  font-size: 13px;
  color: var(--ink-3);
}
</style>
