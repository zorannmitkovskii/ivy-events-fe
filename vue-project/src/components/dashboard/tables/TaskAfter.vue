<template>
  <fieldset class="after" data-testid="task-after">
    <legend>{{ t('tables.tasks.after.title') }}</legend>
    <ul v-if="chosen.length">
      <li v-for="task in chosen" :key="task.id">
        <span>{{ task.title }} · <b :class="{ open: !isClosed(task) }">{{ t(isClosed(task) ? 'tables.tasks.after.done' : 'tables.tasks.after.waiting') }}</b></span>
        <button type="button" :aria-label="t('tables.tasks.after.remove', { title: task.title })" @click="emit('update:modelValue', modelValue.filter((id) => id !== task.id))">×</button>
      </li>
    </ul>
    <select v-if="free.length && modelValue.length < MAX" class="select" value="" :aria-label="t('tables.tasks.after.add')" data-testid="after-add" @change="add">
      <option value="">{{ t('tables.tasks.after.add') }}</option>
      <option v-for="task in free" :key="task.id" :value="task.id">{{ task.title }}</option>
    </select>
  </fieldset>
</template>

<script setup>
/** Which tasks of the event have to be finished before this one (AG-63); saved with the task. */
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { isClosed } from '@/utils/taskState'

const MAX = 30
const props = defineProps({
  modelValue: { type: Array, default: () => [] },
  /** The other tasks of the event: `{ id, title, status }`. */
  tasks: { type: Array, default: () => [] },
})
const emit = defineEmits(['update:modelValue'])
const { t } = useI18n()

const chosen = computed(() => props.tasks.filter((task) => props.modelValue.includes(task.id)))
const free = computed(() => props.tasks.filter((task) => !isClosed(task) && !props.modelValue.includes(task.id)))

function add(event) {
  if (event.target.value) emit('update:modelValue', [...props.modelValue, event.target.value])
  event.target.value = ''
}
</script>

<style scoped>
.after { min-width: 0; margin: 0; padding: 0; border: 0; }
.after legend { margin-bottom: 6px; padding: 0; color: var(--brand-main); font-size: 13px; font-weight: 600; }
.after ul { display: grid; gap: 6px; margin: 0 0 8px; padding: 0; list-style: none; font-size: 14px; }
.after li { display: flex; align-items: center; justify-content: space-between; gap: 8px; padding-left: 10px; border-radius: 8px; background: var(--mist-2); color: var(--ink); }
.after li span { min-width: 0; overflow-wrap: anywhere; }
.after .open { color: var(--gold-deep); }
.after button { flex: none; width: 44px; height: 44px; border: 0; background: none; color: inherit; font-size: 20px; cursor: pointer; }
.select { width: 100%; padding: 10px 12px; border: 2px solid var(--neutral-300); border-radius: 10px; background: var(--bg-main); color: var(--brand-main); font-size: 14px; }
</style>
