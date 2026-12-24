<template>
  <div class="variants" role="group" :aria-label="t('animated.colours')" data-testid="variant-picker">
    <button
      v-for="v in variants"
      :key="v.number"
      type="button"
      class="variant"
      :class="{ 'variant--active': v.number === current }"
      :aria-pressed="v.number === current ? 'true' : 'false'"
      :data-variant="v.number"
      @click="v.number === current || emit('select', v.number)"
    >
      <span class="variant__swatches" aria-hidden="true">
        <span v-for="c in v.swatches" :key="c" :style="{ background: c }" />
      </span>
      <span class="variant__name"><span v-if="v.number === current" aria-hidden="true">✓ </span>{{ v.name }}</span>
    </button>
  </div>
</template>

<script setup>
/** The four colourings of an animated design. */
import { useI18n } from 'vue-i18n';

defineProps({
  variants: { type: Array, required: true },
  current: { type: Number, default: 1 },
});
const emit = defineEmits(['select']);
const { t } = useI18n();
</script>

<style scoped>
.variants {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 10px;
}
.variant {
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding: 10px;
  border: 2px solid var(--line);
  border-radius: 10px;
  background: #fff;
  color: var(--ink-2);
  font: inherit;
  font-size: 14px;
  text-align: left;
  cursor: pointer;
}
.variant:hover { border-color: var(--ink-4); }
.variant--active {
  border-color: var(--brand-main, var(--ink-2));
  background: var(--sunken);
  font-weight: 600;
}
.variant__swatches {
  display: flex;
  height: 40px;
  border-radius: 6px;
  overflow: hidden;
  box-shadow: inset 0 0 0 1px rgb(0 0 0 / 0.1);
}
.variant__swatches span { flex: 1; }
</style>
