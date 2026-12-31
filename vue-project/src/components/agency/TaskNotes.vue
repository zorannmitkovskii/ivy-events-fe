<template>
  <section class="notes" data-testid="task-notes" :aria-label="t('taskNotes.title')">
    <h3>{{ t('taskNotes.title') }}</h3>
    <p class="hint">{{ t('taskNotes.internal') }}</p>
    <p v-if="error" class="error" role="alert">{{ error }}</p>
    <p v-if="!notes" class="hint" role="status">{{ error ? '' : t('common.loading') }}</p>

    <template v-else>
      <ul v-if="notes.comments.length" class="comments">
        <li v-for="one in notes.comments" :key="one.id" data-testid="task-comment">
          <p class="who">
            <b>{{ one.author || t('taskNotes.former') }}</b> · {{ momentText(one.at, locale) }}
            <template v-if="one.editedAt"> · {{ t('taskNotes.edited') }}</template>
          </p>
          <p class="body">{{ one.body }}</p>
          <p v-if="one.mentions.length" class="named">{{ t('taskNotes.mentioned', { names: one.mentions.map((person) => person.name || t('taskNotes.former')).join(', ') }) }}</p>
          <p v-if="one.mine || one.mayDelete" class="acts">
            <button v-if="one.mine" type="button" data-testid="comment-edit" @click="edit(one)">{{ t('common.edit') }}</button>
            <button v-if="one.mayDelete" type="button" data-testid="comment-delete" @click="removeComment(one)">{{ t('common.delete') }}</button>
          </p>
        </li>
      </ul>
      <p v-else class="hint">{{ t('taskNotes.none') }}</p>

      <label class="write" :for="bodyId">{{ t(editing ? 'taskNotes.change' : 'taskNotes.write') }}</label>
      <textarea :id="bodyId" ref="writer" v-model="body" rows="3" maxlength="4000" data-testid="comment-body" />
      <fieldset v-if="people.length" class="people">
        <legend>{{ t('taskNotes.mention') }}</legend>
        <label v-for="person in people" :key="person.id"><input v-model="named" type="checkbox" :value="person.id" />{{ person.name || '—' }}</label>
      </fieldset>
      <p class="acts">
        <button type="button" class="strong" :disabled="busy || !body.trim()" data-testid="comment-save" @click="save">{{ t(editing ? 'common.save' : 'taskNotes.add') }}</button>
        <button v-if="editing" type="button" @click="clear">{{ t('common.cancel') }}</button>
      </p>

      <h4>{{ t('taskNotes.files') }}</h4>
      <ul v-if="notes.files.length" class="files">
        <li v-for="file in notes.files" :key="file.id">
          <button type="button" class="open" data-testid="file-open" @click="open(file)">{{ file.name }}</button>
          <span class="hint">{{ sizeOf(file.size) }} · {{ file.addedBy || t('taskNotes.former') }}</span>
          <button v-if="file.mayDelete" type="button" :aria-label="t('taskNotes.removeFile', { name: file.name })" data-testid="file-delete" @click="removeFile(file)">{{ t('common.delete') }}</button>
        </li>
      </ul>
      <label class="attach" :class="{ off: busy }">
        {{ t('taskNotes.attach') }}
        <input type="file" :accept="ACCEPT" :disabled="busy" data-testid="file-add" @change="attach" />
      </label>
      <p class="hint">{{ t('taskNotes.attachHint') }}</p>
    </template>
  </section>
</template>

<script setup>
/** What the agency's team writes and keeps on a task (AG-66); a client or a vendor never gets this part. */
import { computed, nextTick, ref, useId, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { momentText } from '@/composables/useAdminNames'
import { confirmDialog } from '@/composables/useConfirm'
import { saveBlob } from '@/composables/useGuestImport'
import { getErrorMessage } from '@/services/apiError'
import { taskNotesService } from '@/services/taskNotes.service'

const ACCEPT = '.pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.odt,.ods,.csv,.txt,.jpg,.jpeg,.png,.webp,.heic'
const MAX_BYTES = 15 * 1024 * 1024

const props = defineProps({
  eventId: { type: String, required: true },
  taskId: { type: String, required: true },
})

const { t, locale } = useI18n()
const notes = ref(null)
const error = ref('')
const busy = ref(false)
const body = ref('')
const named = ref([])
const editing = ref(null)
const writer = ref(null)
const bodyId = useId()

/** Whoever is named in the comment being changed stays in the list, even without access by now. */
const people = computed(() => {
  const team = notes.value?.team ?? []
  const before = (editing.value?.mentions ?? []).filter((one) => !team.some((person) => person.id === one.id))
  return [...team, ...before]
})

/** An answer for a task that is no longer the open one is dropped. */
async function run(call) {
  const asked = props.taskId
  busy.value = true
  error.value = ''
  try {
    const answer = (await call())?.data
    if (asked === props.taskId && answer) notes.value = answer
    return true
  } catch (failure) {
    if (asked === props.taskId) error.value = getErrorMessage(failure)
    return false
  } finally {
    if (asked === props.taskId) busy.value = false
  }
}

function clear() {
  editing.value = null
  body.value = ''
  named.value = []
}

watch(() => [props.eventId, props.taskId], () => {
  notes.value = null
  clear()
  run(() => taskNotesService.of(props.eventId, props.taskId))
}, { immediate: true })

async function save() {
  const payload = { body: body.value.trim(), mentions: [...named.value] }
  const id = editing.value?.id
  const done = await run(() => id
    ? taskNotesService.change(props.eventId, props.taskId, id, payload)
    : taskNotesService.write(props.eventId, props.taskId, payload))
  if (done) clear()
}

async function edit(comment) {
  editing.value = comment
  body.value = comment.body
  named.value = comment.mentions.map((person) => person.id)
  await nextTick()
  writer.value?.focus()
}

async function removeComment(comment) {
  if (!(await confirmDialog(t('taskNotes.confirmComment'), { danger: true }))) return
  if (await run(() => taskNotesService.remove(props.eventId, props.taskId, comment.id)) && editing.value?.id === comment.id) clear()
}

async function attach(event) {
  const file = event.target.files?.[0]
  event.target.value = ''
  if (!file) return
  if (file.size > MAX_BYTES) {
    error.value = t('taskNotes.tooLarge')
    return
  }
  await run(() => taskNotesService.attach(props.eventId, props.taskId, file))
}

async function removeFile(file) {
  if (!(await confirmDialog(t('taskNotes.confirmFile', { name: file.name }), { danger: true }))) return
  await run(() => taskNotesService.detach(props.eventId, props.taskId, file.id))
}

const open = (file) => run(async () => {
  saveBlob(await taskNotesService.download(props.eventId, props.taskId, file.id), file.name)
})

const sizeOf = (bytes) => (bytes < 1024 * 1024 ? `${Math.max(1, Math.round(bytes / 1024))} KB` : `${(bytes / 1024 / 1024).toFixed(1)} MB`)
</script>

<style scoped>
.notes { display: grid; gap: 10px; margin-top: 20px; padding-top: 16px; border-top: 1px solid var(--line); color: var(--ink); }
h3 { margin: 0; font-size: 18px; }
h4 { margin: 8px 0 0; font-size: 14px; }
p { margin: 0; }
ul { display: grid; gap: 10px; margin: 0; padding: 0; list-style: none; }
.hint, .who, .named { color: var(--neutral-500); font-size: 13px; }
.error { color: var(--error); font-size: 13px; font-weight: 600; }
.comments li { padding: 10px 12px; border: 1px solid var(--line); border-radius: 10px; }
.body { margin: 4px 0; overflow-wrap: anywhere; white-space: pre-wrap; }
.write { font-size: 13px; font-weight: 600; }
textarea { width: 100%; padding: 10px 12px; border: 1px solid var(--line); border-radius: 10px; background: var(--card); color: var(--ink); font: inherit; resize: vertical; }
.people { display: flex; flex-wrap: wrap; gap: 4px 16px; margin: 0; padding: 0; border: 0; }
.people legend { padding: 0; font-size: 13px; font-weight: 600; }
.people label { display: flex; align-items: center; gap: 8px; min-height: 40px; }
.people input { width: 20px; height: 20px; margin: 0; }
.acts { display: flex; flex-wrap: wrap; gap: 8px; }
button, .attach { min-height: 40px; padding: 0 14px; border: 1px solid var(--line); border-radius: 8px; background: var(--card); color: var(--ink); font: inherit; font-weight: 600; cursor: pointer; }
button:disabled, .attach.off { opacity: 0.6; cursor: not-allowed; }
.strong { border-color: var(--ivy); background: var(--ivy); color: var(--on-ivy); }
.files li { display: flex; flex-wrap: wrap; align-items: center; gap: 4px 10px; }
.files .open { max-width: 100%; padding: 0; border: 0; background: none; text-align: left; text-decoration: underline; overflow-wrap: anywhere; }
.attach { display: inline-flex; align-items: center; justify-self: start; }
.attach input { position: absolute; width: 1px; height: 1px; opacity: 0; }
.attach:focus-within { outline: 2px solid var(--gold); outline-offset: 2px; }
</style>
