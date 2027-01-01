<template>
  <section class="job-card" aria-labelledby="job-tasks" data-testid="job-tasks">
    <div class="head">
      <h2 id="job-tasks">{{ t('jobTasks.title') }}<template v-if="tasks.length"> ({{ tasks.filter((one) => one.doneAt).length }}/{{ tasks.length }})</template></h2>
      <button v-if="manages && open" type="button" class="btn btn-ghost btn-sm" data-testid="task-new" @click="edit(null)">+ {{ t('jobTasks.add') }}</button>
    </div>
    <p v-if="!tasks.length" class="muted">{{ t('jobTasks.none') }}</p>
    <ul class="tasks">
      <li v-for="task in tasks" :key="task.id" :class="{ done: task.doneAt }" data-testid="job-task">
        <div>
          <b>{{ task.title }}</b>
          <small :class="{ late: isLate(task) }">{{ t(isLate(task) ? 'jobTasks.late' : 'jobTasks.due', { when: momentText(task.dueAt, locale) }) }}{{ task.who ? ` · ${task.who}` : '' }}</small>
          <small v-if="task.doneAt">{{ t('jobTasks.doneBy', { name: task.doneBy || '', when: momentText(task.doneAt, locale) }) }}</small>
          <small v-else-if="task.proof !== 'NONE'">{{ t(`jobTasks.needs.${task.proof}`) }}</small>
          <p v-if="task.proofNote" class="words">{{ task.proofNote }}</p>
          <button v-if="task.proofName" type="button" class="btn btn-ghost btn-sm" @click="download(task)">{{ task.proofName }}</button>
        </div>
        <div v-if="open" class="tools">
          <button v-if="task.mine && !task.doneAt" type="button" class="btn btn-primary btn-sm" :disabled="busy" data-testid="task-finish" @click="finish(task)">{{ t('jobTasks.finish') }}</button>
          <button v-if="task.mine && task.doneAt" type="button" class="btn btn-ghost btn-sm" :disabled="busy" @click="run(() => vendorJobsService.reopenTask(bookingId, task.id))">{{ t('jobTasks.reopen') }}</button>
          <template v-if="manages && !task.doneAt">
            <button type="button" class="btn btn-ghost btn-sm" :aria-label="`${t('common.edit')}: ${task.title}`" @click="edit(task)">{{ t('common.edit') }}</button>
            <button type="button" class="btn btn-ghost btn-sm" :disabled="busy" :aria-label="`${t('common.delete')}: ${task.title}`" @click="remove(task)">{{ t('common.delete') }}</button>
          </template>
        </div>
      </li>
    </ul>

    <div v-if="manages && open" class="from">
      <label>{{ t('jobTasks.list') }}
        <select v-model="source" data-testid="task-list">
          <option v-for="list in READY_LISTS" :key="list" :value="list">{{ t(`jobTasks.ready.${list}.name`) }}</option>
          <option v-for="one in templates" :key="one.id" :value="one.id">{{ one.name }}</option>
        </select>
      </label>
      <button type="button" class="btn btn-ghost btn-sm" :disabled="busy" data-testid="task-apply" @click="apply">{{ t('jobTasks.apply') }}</button>
      <button v-if="own" type="button" class="btn btn-ghost btn-sm" :disabled="busy" @click="removeTemplate">{{ t('jobTasks.removeList') }}</button>
      <form v-if="tasks.some((one) => one.anchor)" class="save" @submit.prevent="saveTemplate">
        <label>{{ t('jobTasks.saveAs') }}<input v-model.trim="templateName" maxlength="120" required data-testid="template-name" /></label>
        <button type="submit" class="btn btn-ghost btn-sm" :disabled="busy">{{ t('jobTasks.saveList') }}</button>
      </form>
    </div>
    <p v-if="error && !form && !finishing" class="error" role="alert">{{ error }}</p>

    <BaseModal :open="!!form" :title="t(form?.id ? 'common.edit' : 'jobTasks.add')" @close="form = null">
      <form v-if="form" id="task-form" class="fields" @submit.prevent="save">
        <label>{{ t('jobTasks.what') }}<input v-model.trim="form.title" maxlength="200" required data-testid="task-title" /></label>
        <label>{{ t('jobTasks.when') }}
          <select v-model="form.anchor"><option value="START">{{ t('jobTasks.anchor.START') }}</option><option value="END">{{ t('jobTasks.anchor.END') }}</option><option value="DATE">{{ t('jobTasks.anchor.DATE') }}</option></select>
        </label>
        <label v-if="form.anchor === 'DATE'">{{ t('jobTasks.date') }}<input v-model="form.dueAt" type="datetime-local" required data-testid="task-due" /></label>
        <div v-else class="pair">
          <label>{{ t('jobTasks.howMuch') }}<input v-model.number="form.count" type="number" min="0" max="365" required data-testid="task-count" /></label>
          <label>{{ t('jobTasks.unit') }}<select v-model.number="form.unit"><option :value="60">{{ t('jobTasks.hours') }}</option><option :value="1440">{{ t('jobTasks.days') }}</option><option :value="1">{{ t('jobTasks.minutes') }}</option></select></label>
          <label>{{ t('jobTasks.side') }}<select v-model.number="form.sign"><option :value="-1">{{ t('jobTasks.before') }}</option><option :value="1">{{ t('jobTasks.after') }}</option></select></label>
        </div>
        <label>{{ t('jobTasks.who') }}<select v-model="form.resourceId"><option :value="null">{{ t('jobTasks.anybody') }}</option><option v-for="one in people" :key="one.id" :value="one.id">{{ one.name }}</option></select></label>
        <label>{{ t('jobTasks.proof') }}<select v-model="form.proof"><option v-for="one in ['NONE', 'NOTE', 'FILE']" :key="one" :value="one">{{ t(`jobTasks.proofs.${one}`) }}</option></select></label>
        <p v-if="error" class="error" role="alert">{{ error }}</p>
      </form>
      <template #footer>
        <button type="button" class="dialog-btn" @click="form = null">{{ t('common.cancel') }}</button>
        <button type="submit" form="task-form" class="dialog-btn dialog-btn--main" :disabled="busy" data-testid="task-save">{{ t('common.save') }}</button>
      </template>
    </BaseModal>

    <BaseModal :open="!!finishing" :title="finishing?.title || ''" @close="finishing = null">
      <form v-if="finishing" id="task-done" class="fields" @submit.prevent="sendProof">
        <label>{{ t('jobTasks.proofNote') }}<textarea v-model.trim="note" rows="3" maxlength="1000" :required="finishing.proof === 'NOTE'" data-testid="task-note"></textarea></label>
        <label v-if="finishing.proof === 'FILE'">{{ t('jobTasks.proofs.FILE') }}<input type="file" required data-testid="task-file" @change="file = $event.target.files?.[0] ?? null" /></label>
        <p v-if="error" class="error" role="alert">{{ error }}</p>
      </form>
      <template #footer>
        <button type="button" class="dialog-btn" @click="finishing = null">{{ t('common.cancel') }}</button>
        <button type="submit" form="task-done" class="dialog-btn dialog-btn--main" :disabled="busy" data-testid="task-done">{{ t('jobTasks.finish') }}</button>
      </template>
    </BaseModal>
  </section>
</template>

<script setup>
/** The work of one job, each piece with its day and its person (VD-53). */
import { computed, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import BaseModal from '@/components/ui/BaseModal.vue'
import { momentText } from '@/composables/useAdminNames'
import { confirmDialog } from '@/composables/useConfirm'
import { saveBlob } from '@/composables/useGuestImport'
import { READY_LISTS, readyFor, readyLines } from '@/config/jobTemplates.js'
import { getErrorMessage } from '@/services/apiError'
import { vendorJobsService } from '@/services/vendorJobs.service'
import { vendorResourcesService } from '@/services/vendorResources.service'
import { unwrap } from '@/services/vendorWorkspace.service'
import { fromLocalInput, toLocalInput } from '@/utils/localMoment'

const props = defineProps({
  bookingId: { type: String, required: true },
  manages: { type: Boolean, default: false },
  /** false once the job is cancelled: what was done stays to be read */
  open: { type: Boolean, default: true },
  vendorType: { type: String, default: '' },
})

const { t, locale } = useI18n()
const tasks = ref([])
const templates = ref([])
const people = ref([])
const source = ref('GENERAL')
const templateName = ref('')
const form = ref(null)
const finishing = ref(null)
const note = ref('')
const file = ref(null)
const busy = ref(false)
const error = ref('')
const own = computed(() => templates.value.find((one) => one.id === source.value))
const isLate = (task) => !task.doneAt && new Date(task.dueAt) < new Date()

watch(() => props.vendorType, (type) => { source.value = readyFor(type) }, { immediate: true })
watch(() => props.bookingId, load, { immediate: true })

async function load() {
  error.value = ''
  try {
    const id = props.bookingId
    const now = await vendorJobsService.tasks(id)
    if (id !== props.bookingId) return
    tasks.value = now
    if (!props.manages) return
    const [saved, all] = await Promise.all([vendorJobsService.templates().catch(() => []), vendorResourcesService.list().catch(() => null)])
    templates.value = saved
    people.value = (unwrap(all) ?? []).filter((one) => one.kind === 'PERSON' && !one.archived)
  } catch (failure) {
    error.value = getErrorMessage(failure)
  }
}

async function run(action, into = tasks) {
  if (busy.value) return false
  busy.value = true
  error.value = ''
  try {
    into.value = await action()
    return true
  } catch (failure) {
    error.value = getErrorMessage(failure)
    return false
  } finally {
    busy.value = false
  }
}

function edit(task) {
  error.value = ''
  const minutes = Math.abs(task?.minutes ?? 0)
  const unit = minutes && minutes % 1440 === 0 ? 1440 : minutes % 60 === 0 ? 60 : 1
  form.value = {
    id: task?.id, title: task?.title ?? '', anchor: task ? task.anchor ?? 'DATE' : 'START', count: minutes / unit, unit, sign: (task?.minutes ?? -1) > 0 ? 1 : -1,
    dueAt: toLocalInput(task?.dueAt), resourceId: task?.resourceId ?? null, proof: task?.proof ?? 'NONE',
  }
}

async function save() {
  const { id, title, anchor, count, unit, sign, dueAt, resourceId, proof } = form.value
  const dated = anchor === 'DATE'
  const task = { title, anchor: dated ? null : anchor, minutes: dated ? null : (count * unit * sign) || 0, dueAt: dated ? fromLocalInput(dueAt) : null, resourceId, proof }
  if (await run(() => (id ? vendorJobsService.changeTask(props.bookingId, id, task) : vendorJobsService.addTask(props.bookingId, task)))) form.value = null
}

async function remove(task) {
  if (await confirmDialog(t('jobTasks.removeSure', { title: task.title }), { danger: true })) await run(() => vendorJobsService.removeTask(props.bookingId, task.id))
}

const apply = () => run(() => vendorJobsService.applyTasks(props.bookingId, source.value, own.value ? own.value.lines : readyLines(source.value, t)))

/** Only work tied to the term repeats on another job; a fixed date would not. */
async function saveTemplate() {
  const lines = tasks.value.filter((one) => one.anchor).slice(0, 40).map((one) => ({ line: one.id, title: one.title, anchor: one.anchor, minutes: one.minutes, proof: one.proof, resourceId: one.resourceId }))
  if (await run(() => vendorJobsService.saveTemplate(templateName.value, lines), templates)) templateName.value = ''
}

async function removeTemplate() {
  const { id, name } = own.value
  if (!await confirmDialog(t('jobTasks.removeListSure', { name }), { danger: true })) return
  if (await run(() => vendorJobsService.removeTemplate(id), templates)) source.value = readyFor(props.vendorType)
}

function finish(task) {
  if (task.proof === 'NONE') return run(() => vendorJobsService.finishTask(props.bookingId, task.id, null, null))
  note.value = ''
  file.value = null
  error.value = ''
  finishing.value = task
}

async function sendProof() {
  if (await run(() => vendorJobsService.finishTask(props.bookingId, finishing.value.id, note.value, file.value))) finishing.value = null
}

async function download(task) {
  try {
    saveBlob(await vendorJobsService.proof(props.bookingId, task.id), task.proofName)
  } catch (failure) {
    error.value = getErrorMessage(failure)
  }
}
</script>

<style scoped src="./job.css"></style>
<style scoped>
.tasks { display: grid; gap: 0; margin: 0; padding: 0; list-style: none; }
.tasks li { display: flex; flex-wrap: wrap; justify-content: space-between; gap: 8px; padding: 10px 0; border-top: 1px solid var(--line); }
.tasks li > div:first-child { flex: 1 1 220px; min-width: 0; overflow-wrap: anywhere; }
.tasks .done b { text-decoration: line-through; color: var(--ink-3); }
small { display: block; color: var(--ink-3); }
small.late { color: var(--rose-ink); font-weight: 600; }
.from, .save { display: flex; flex-wrap: wrap; align-items: end; gap: 8px; }
.from { padding-top: 10px; border-top: 1px solid var(--line); }
.from label { display: grid; gap: 4px; font-size: 14px; }
.from select, .from input { min-height: 44px; padding: 8px 10px; border: 1px solid var(--line); border-radius: 8px; background: var(--card); color: inherit; font: inherit; max-width: 100%; }
</style>
