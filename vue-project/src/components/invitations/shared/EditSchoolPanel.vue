<template>
  <div class="school-panel" data-testid="school-panel">
    <div v-for="f in SCHOOL_FIELDS" :key="f" class="field">
      <label :for="`${uid}-${f}`">{{ t(`editSection.school.${f}`) }}</label>
      <input
        :id="`${uid}-${f}`"
        class="input"
        type="text"
        :maxlength="SCHOOL_LIMITS[f]"
        :placeholder="t(`editSection.school.${f}Example`)"
        :value="info[f]"
        :data-school-field="f"
        @input="emit('change', { ...info, [f]: $event.target.value })"
      >
    </div>
    <p class="school-panel__hint">{{ t('editSection.school.hint') }}</p>
  </div>
</template>

<script setup>
/*
 * A prom invitation's school, class and generation. Everything is optional:
 * the invitation leaves out what is empty.
 */
import { computed, useId } from 'vue';
import { useI18n } from 'vue-i18n';
import { SCHOOL_FIELDS, SCHOOL_LIMITS, schoolInfoOf } from '@/utils/schoolInfo';

const props = defineProps({ modelValue: { type: Object, default: null } });
const emit = defineEmits(['change']);

const { t } = useI18n();
const uid = useId();
const info = computed(() => schoolInfoOf(props.modelValue));
</script>

<style scoped>
.school-panel { padding: 20px; display: grid; gap: 14px; }
.field label { display: block; margin-bottom: 6px; font-size: 12px; font-weight: 700; letter-spacing: 0.03em; text-transform: uppercase; color: var(--neutral-500, var(--ink-3)); }
.input { width: 100%; padding: 10px 12px; border: 2px solid var(--neutral-300, var(--line-2)); border-radius: 10px; background: var(--bg-main, #fff); font: inherit; font-size: 14px; color: var(--brand-main, var(--ink)); }
.input:focus-visible { outline: 3px solid var(--moss, #5e7f58); outline-offset: 2px; }
.school-panel__hint { margin: 0; font-size: 12px; line-height: 1.45; color: var(--ink-3); }
</style>
