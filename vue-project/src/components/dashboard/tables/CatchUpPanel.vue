<template>
  <!--
    What is usually done earlier than this wedding was created. Kept apart from
    the list and never red: the couple may have done it before they came here,
    and only they can say so.
  -->
  <section v-if="tasks.length" class="catch-up" data-testid="catch-up">
    <header>
      <div>
        <h2>{{ t('tables.tasks.catchUp.title') }} <span class="count">{{ tasks.length }}</span></h2>
        <p>{{ t('tables.tasks.catchUp.hint') }}</p>
      </div>
      <label class="all">
        <input type="checkbox" :checked="allChosen" :indeterminate.prop="chosen.size > 0 && !allChosen" @change="toggleAll" />
        {{ t('tables.tasks.catchUp.selectAll') }}
      </label>
    </header>

    <ul>
      <li v-for="task in visible" :key="task.id">
        <label>
          <input type="checkbox" :checked="chosen.has(task.id)" @change="toggle(task.id)" />
          <span>{{ task.title }}</span>
        </label>
        <button type="button" class="link" @click="$emit('edit', task)">{{ t('tables.tasks.catchUp.newDate') }}</button>
      </li>
    </ul>
    <button v-if="tasks.length > FEW" type="button" class="link more" @click="expanded = !expanded">
      {{ expanded ? t('tables.tasks.catchUp.less') : t('tables.tasks.catchUp.more', { n: tasks.length }) }}
    </button>

    <footer v-if="chosen.size">
      <template v-if="!removing">
        <span class="chosen">{{ t('tables.tasks.catchUp.chosen', { n: chosen.size }) }}</span>
        <button type="button" class="btn btn-primary btn-sm" :disabled="busy" @click="clear(true)">{{ t('tables.tasks.catchUp.done') }}</button>
        <button type="button" class="btn btn-ghost btn-sm" :disabled="busy" @click="removing = true">{{ t('tables.tasks.catchUp.remove') }}</button>
      </template>
      <template v-else>
        <span class="chosen">{{ t('tables.tasks.catchUp.removeConfirm', { n: chosen.size }) }}</span>
        <button type="button" class="btn btn-ghost btn-sm" :disabled="busy" @click="removing = false">{{ t('common.cancel') }}</button>
        <button type="button" class="btn btn-primary btn-sm" :disabled="busy" @click="clear(false)">{{ t('tables.tasks.catchUp.removeAction') }}</button>
      </template>
    </footer>
    <p v-if="error" class="error" role="alert">{{ error }}</p>
  </section>
</template>

<script setup>
import { computed, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { getErrorMessage } from '@/services/apiError'

const FEW = 6

const props = defineProps({
  tasks: { type: Array, default: () => [] },
  /** `(taskIds, done) => Promise` — done marks them done, otherwise they are removed. */
  clearTasks: { type: Function, required: true },
})
defineEmits(['edit'])

const { t } = useI18n()
const chosen = ref(new Set())
const expanded = ref(false)
const removing = ref(false)
const busy = ref(false)
const error = ref('')

const visible = computed(() => (expanded.value ? props.tasks : props.tasks.slice(0, FEW)))
const allChosen = computed(() => props.tasks.length > 0 && chosen.value.size === props.tasks.length)

function choose(ids) {
  chosen.value = new Set(ids)
  removing.value = false
}

function toggle(id) {
  const next = new Set(chosen.value)
  if (!next.delete(id)) next.add(id)
  choose(next)
}

function toggleAll() {
  // Everything about to be acted on is on screen, not behind "show all".
  expanded.value = true
  choose(allChosen.value ? [] : props.tasks.map((task) => task.id))
}

async function clear(done) {
  busy.value = true
  error.value = ''
  try {
    await props.clearTasks([...chosen.value], done)
    choose([])
  } catch (e) {
    error.value = getErrorMessage(e)
  } finally {
    busy.value = false
  }
}

// A task that left the group cannot stay chosen.
watch(() => props.tasks, (tasks) => {
  const ids = new Set(tasks.map((task) => task.id))
  const still = [...chosen.value].filter((id) => ids.has(id))
  if (still.length !== chosen.value.size) choose(still)
})
</script>

<style scoped>
.catch-up {
  margin-bottom: 20px;
  padding: 20px 24px;
  border: 1px solid var(--dash-cream-border);
  border-left: 4px solid var(--dash-gold);
  border-radius: var(--dash-radius);
  background: var(--dash-cream-card);
}

header {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 16px;
  flex-wrap: wrap;
}

h2 {
  margin: 0;
  font-size: 18px;
}

.count {
  margin-left: 6px;
  padding: 2px 10px;
  border-radius: 999px;
  background: var(--dash-gold-pale);
  color: #8a6a30;
  font-family: var(--font-ui);
  font-size: 13px;
}

header p {
  max-width: 62ch;
  margin: 6px 0 0;
  color: var(--dash-muted);
  font-size: 13.5px;
}

.all,
li label {
  display: flex;
  align-items: center;
  gap: 10px;
  cursor: pointer;
  font-size: 14px;
}

input[type='checkbox'] {
  flex-shrink: 0;
  width: 18px;
  height: 18px;
  accent-color: var(--dash-sage);
}

ul {
  margin: 14px 0 0;
  padding: 0;
  list-style: none;
}

li {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  padding: 10px 0;
  border-top: 1px solid var(--dash-cream-border);
}

.link {
  flex-shrink: 0;
  padding: 4px 0;
  border: 0;
  background: none;
  color: inherit;
  font: inherit;
  font-size: 13px;
  text-decoration: underline;
  cursor: pointer;
}

.more {
  margin-top: 6px;
}

footer {
  display: flex;
  align-items: center;
  gap: 10px;
  flex-wrap: wrap;
  margin-top: 14px;
}

.chosen {
  margin-right: auto;
  font-size: 14px;
}

.error {
  margin: 10px 0 0;
  color: var(--rose-ink, #a3352a);
  font-size: 14px;
}
</style>
