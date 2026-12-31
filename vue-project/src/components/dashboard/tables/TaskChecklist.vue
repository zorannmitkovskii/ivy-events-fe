<template>
  <fieldset class="steps" data-testid="task-steps">
    <legend>
      {{ t('tables.tasks.steps.title') }}
      <span v-if="modelValue.length" class="steps-count">{{ t('tables.tasks.steps.progress', { done: doneCount, n: modelValue.length }) }}</span>
    </legend>

    <ul v-if="modelValue.length">
      <li v-for="(step, index) in modelValue" :key="index">
        <input
          type="checkbox"
          :checked="step.done"
          :aria-label="t('tables.tasks.steps.mark', { text: step.text })"
          @change="change(index, { done: $event.target.checked })"
        />
        <input
          class="step-text"
          type="text"
          maxlength="200"
          :class="{ done: step.done }"
          :value="step.text"
          :aria-label="t('tables.tasks.steps.text', { n: index + 1 })"
          @input="change(index, { text: $event.target.value })"
        />
        <button type="button" class="step-remove" :aria-label="t('tables.tasks.steps.remove', { text: step.text })" @click="remove(index)">×</button>
      </li>
    </ul>

    <div v-if="modelValue.length < MAX" class="step-add">
      <input
        ref="adder"
        v-model="next"
        class="step-text"
        type="text"
        maxlength="200"
        :placeholder="t('tables.tasks.steps.placeholder')"
        :aria-label="t('tables.tasks.steps.placeholder')"
        data-testid="step-new"
        @keydown.enter.prevent="add"
      />
      <button type="button" class="step-plus" :disabled="!next.trim()" data-testid="step-add" @click="add">{{ t('tables.tasks.steps.add') }}</button>
    </div>
  </fieldset>
</template>

<script setup>
/** The small steps inside a task (AG-62): ticked, reworded, added and removed; saved with the task. */
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'

const MAX = 50

const props = defineProps({ modelValue: { type: Array, default: () => [] } })
const emit = defineEmits(['update:modelValue'])

const { t } = useI18n()
const next = ref('')
const adder = ref(null)
const doneCount = computed(() => props.modelValue.filter((step) => step.done).length)

function change(index, part) {
  emit('update:modelValue', props.modelValue.map((step, i) => (i === index ? { ...step, ...part } : step)))
}

function remove(index) {
  emit('update:modelValue', props.modelValue.filter((_, i) => i !== index))
}

function add() {
  const text = next.value.trim()
  if (!text) return
  emit('update:modelValue', [...props.modelValue, { text, done: false }])
  next.value = ''
  adder.value?.focus()
}

/** What is typed but not yet added counts too: saving must not lose it. */
defineExpose({ pending: () => next.value.trim(), clear: () => { next.value = '' } })
</script>

<style scoped>
.steps { margin: 0; padding: 0; border: 0; min-width: 0; }
legend { padding: 0; margin-bottom: 6px; font-size: 13px; font-weight: 600; color: var(--brand-main); }
.steps-count { margin-left: 6px; font-weight: 500; color: var(--ink-3); }
ul { margin: 0 0 6px; padding: 0; list-style: none; display: grid; gap: 6px; }
li, .step-add { display: flex; align-items: center; gap: 8px; }
li input[type='checkbox'] { flex: none; width: 20px; height: 20px; accent-color: var(--ivy); }
.step-text {
  flex: 1;
  min-width: 0;
  min-height: 38px;
  padding: 6px 10px;
  border: 1px solid var(--line);
  border-radius: 8px;
  background: var(--card);
  color: var(--ink);
  font: inherit;
  font-size: 14px;
}
.step-text.done { color: var(--ink-3); text-decoration: line-through; }
.step-remove {
  flex: none;
  width: 36px;
  height: 36px;
  border: 0;
  border-radius: 8px;
  background: transparent;
  color: var(--ink-3);
  font-size: 18px;
}
.step-plus {
  flex: none;
  min-height: 38px;
  padding: 0 14px;
  border: 1px solid var(--line);
  border-radius: 8px;
  background: var(--mist);
  color: var(--ink);
  font: inherit;
  font-size: 13px;
  font-weight: 600;
}
.step-plus:disabled { opacity: 0.5; }
</style>
