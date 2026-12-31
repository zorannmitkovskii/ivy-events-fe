<template>
  <BaseModal :open="open" :title="t('keepTemplate.title')" @close="emit('close')">
    <form id="keep-template" class="form" novalidate @submit.prevent="save">
      <p class="wide">{{ t('keepTemplate.never') }}</p>
      <p v-if="may?.leftOut" class="wide" data-testid="keep-left-out">{{ t('keepTemplate.leftOut', { n: may.leftOut }) }}</p>
      <label class="wide"><span>{{ t('keepTemplate.name') }}</span><input v-model.trim="name" class="input" type="text" maxlength="120" data-testid="keep-name" /><small>{{ t('keepTemplate.nameHint') }}</small></label>
      <p v-if="!may && !problem" class="wide" role="status">{{ t('common.loading') }}</p>
      <template v-for="group in groups" :key="group.key">
        <details v-if="group.lines.length" class="wide group" :data-testid="`keep-${group.key}`">
          <summary>{{ t(`keepTemplate.${group.key}`, { n: chosen[group.key].length, all: group.lines.length }) }}</summary>
          <label class="line"><input type="checkbox" :checked="chosen[group.key].length === group.lines.length" @change="chosen[group.key] = $event.target.checked ? group.lines.map((line) => line.id) : []" /><b>{{ t('keepTemplate.all') }}</b></label>
          <label v-for="line in group.lines" :key="line.id" class="line"><input v-model="chosen[group.key]" type="checkbox" :value="line.id" /><span>{{ line.text }}<small v-if="line.note">{{ line.note }}</small></span></label>
        </details>
      </template>
      <p v-if="problem" class="err wide" role="alert">{{ problem }}</p>
    </form>
    <template #footer>
      <ButtonMain variant="outline" type="button" @click="emit('close')">{{ t('common.cancel') }}</ButtonMain>
      <ButtonMain variant="main" type="submit" form="keep-template" :loading="busy" :disabled="!may" data-testid="keep-save">{{ t('common.save') }}</ButtonMain>
    </template>
  </BaseModal>
</template>

<script setup>
/** Keeps the tasks, programme and budget categories of an event as the agency's own template (AG-64). */
import { computed, reactive, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import BaseModal from '@/components/ui/BaseModal.vue'
import ButtonMain from '@/components/generic/ButtonMain.vue'
import { useToast } from '@/composables/useToast'
import { eventTemplatesService } from '@/services/eventTemplates.service'
import { getErrorMessage } from '@/services/apiError'

const props = defineProps({ open: { type: Boolean, default: false }, eventId: { type: String, required: true } })
const emit = defineEmits(['close'])
const { t } = useI18n()
const toast = useToast()

const may = ref(null)
const name = ref('')
const problem = ref('')
const busy = ref(false)
const chosen = reactive({ tasks: [], program: [], categories: [] })

const groups = computed(() => [
  { key: 'tasks', lines: (may.value?.tasks ?? []).map((task) => ({ id: task.id, text: task.title, note: when(task.days) })) },
  { key: 'program', lines: (may.value?.program ?? []).map((row) => ({ id: row.id, text: [row.time, row.text].filter(Boolean).join(' ') })) },
  { key: 'categories', lines: (may.value?.categories ?? []).map((one) => ({ id: one, text: t(`budget.categoryNames.${one}`) })) },
])

function when(days) {
  if (days === null || days === undefined) return t('agencyTasks.noDate')
  if (!days) return t('keepTemplate.sameDay')
  return t(days < 0 ? 'keepTemplate.before' : 'keepTemplate.after', { n: Math.abs(days) })
}

watch(() => props.open, async (open) => {
  if (!open) return
  may.value = null
  name.value = ''
  problem.value = ''
  try {
    may.value = await eventTemplatesService.keepable(props.eventId)
    for (const group of groups.value) chosen[group.key] = group.lines.map((line) => line.id)
  } catch (failure) {
    problem.value = getErrorMessage(failure)
  }
}, { immediate: true })

async function save() {
  problem.value = ''
  if (!name.value) problem.value = t('keepTemplate.nameNeeded')
  else if (!chosen.tasks.length && !chosen.program.length && !chosen.categories.length) problem.value = t('keepTemplate.nothing')
  if (problem.value) return
  busy.value = true
  try {
    const kept = await eventTemplatesService.keep(props.eventId, { name: name.value, ...chosen })
    toast.success(t('keepTemplate.saved', { name: kept.name, version: kept.version }))
    emit('close')
  } catch (failure) {
    problem.value = getErrorMessage(failure)
  } finally {
    busy.value = false
  }
}
</script>

<style scoped src="../dashboard/budget/budget-form.css"></style>
<style scoped>
.group summary { display: flex; align-items: center; min-height: 44px; font-weight: 600; cursor: pointer; }
.form .line { display: flex; flex-direction: row; align-items: flex-start; gap: 10px; padding: 8px 0; font-weight: 400; overflow-wrap: anywhere; }
.line input { flex: none; width: 20px; height: 20px; margin: 0; }
.line small { display: block; opacity: 0.75; }
</style>
