<template>
  <BaseModal :open="Boolean(lead)" :title="t('leadTalks.title', { name: lead?.name })" @close="$emit('close')">
    <div class="talks">
      <p class="quiet">{{ t('leadTalks.internal') }}</p>
      <p v-if="lead?.nextAction" class="step" data-testid="talk-step">{{ t('leadTalks.agreed') }}: <b>{{ lead.nextAction }}</b><template v-if="lead.nextActionAt"> · {{ dayText(lead.nextActionAt, locale) }}</template></p>

      <form v-if="mayEdit" id="talk-form" class="form" novalidate @submit.prevent="save">
        <label><span>{{ t('leadTalks.kind') }}</span>
          <select v-model="form.kind" :disabled="busy"><option v-for="kind in KINDS" :key="kind" :value="kind">{{ t(`leadTalks.kinds.${kind}`) }}</option></select>
        </label>
        <label><span>{{ t('leadTalks.on') }}</span><input v-model="form.on" type="date" :max="today" :disabled="busy" /></label>
        <label class="wide"><span>{{ t('leadTalks.body') }}</span><textarea v-model="form.body" rows="3" maxlength="4000" :disabled="busy" data-testid="talk-body"></textarea></label>
        <template v-if="open">
          <label><span>{{ t('crm.nextAction') }}</span><input v-model="form.nextAction" type="text" maxlength="200" :disabled="busy" data-testid="talk-next" /></label>
          <label><span>{{ t('crm.nextActionAt') }}</span><input v-model="form.nextAt" type="date" :min="today" :disabled="busy" data-testid="talk-next-at" /></label>
          <label v-if="lead?.nextAction && !form.nextAction.trim()" class="wide tick"><input v-model="form.stepDone" type="checkbox" :disabled="busy" />{{ t('leadTalks.stepDone') }}</label>
        </template>
        <p v-if="error" class="err wide" role="alert">{{ error }}</p>
        <p class="wide"><button type="submit" class="dialog-btn dialog-btn--main" :disabled="busy || !form.body.trim()" data-testid="talk-save">{{ t('leadTalks.add') }}</button></p>
      </form>
      <p v-else-if="error" class="err" role="alert">{{ error }}</p>

      <p v-if="!talks" class="quiet" role="status">{{ error ? '' : t('common.loading') }}</p>
      <p v-else-if="!talks.length" class="quiet">{{ t('leadTalks.none') }}</p>
      <ol v-else>
        <li v-for="one in talks" :key="one.id" data-testid="talk">
          <p><b>{{ t(`leadTalks.kinds.${one.kind}`) }}</b> · {{ dayText(one.on, locale) }} · {{ one.author || t('taskNotes.former') }}</p>
          <p class="body">{{ one.body }}</p>
          <p v-if="one.nextAction" class="quiet">{{ t('leadTalks.then') }}: {{ one.nextAction }} · {{ dayText(one.nextAt, locale) }}</p>
        </li>
      </ol>
    </div>
  </BaseModal>
</template>

<script setup>
/** What was talked about with a client, and what comes next (AG-69). Only for the agency's own people. */
import { computed, reactive, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import BaseModal from '@/components/ui/BaseModal.vue'
import { dayText } from '@/composables/useAdminNames'
import { localToday } from '@/composables/useLeadPipeline'
import { getErrorMessage } from '@/services/apiError'
import { crmService } from '@/services/crm.service'

const KINDS = ['CALL', 'MEETING', 'MESSAGE', 'NOTE']

const props = defineProps({
  /** The request the talks are about; null closes the dialog. */
  lead: { type: Object, default: null },
  mayEdit: { type: Boolean, default: false },
})
const emit = defineEmits(['close', 'changed'])
const { t, locale } = useI18n()

const talks = ref(null)
const error = ref('')
const busy = ref(false)
const today = ref(localToday())
const form = reactive({ kind: 'CALL', on: '', body: '', nextAction: '', nextAt: '', stepDone: false })
const open = computed(() => props.lead?.stage !== 'WON' && props.lead?.stage !== 'LOST')

function clear() {
  today.value = localToday()
  Object.assign(form, { on: today.value, body: '', nextAction: '', nextAt: '', stepDone: false })
}

watch(() => props.lead?.id, async (id) => {
  talks.value = null
  error.value = ''
  if (!id) return
  form.kind = 'CALL'
  clear()
  try {
    const answer = await crmService.talks(id)
    if (id === props.lead?.id) talks.value = answer?.data ?? []
  } catch (failure) {
    if (id === props.lead?.id) error.value = getErrorMessage(failure)
  }
}, { immediate: true })

async function save() {
  const next = form.nextAction.trim()
  if (Boolean(next) !== Boolean(form.nextAt)) {
    error.value = t('leadTalks.needBoth')
    return
  }
  const id = props.lead.id
  busy.value = true
  error.value = ''
  try {
    const answer = await crmService.writeTalk(id, {
      kind: form.kind, on: form.on || null, body: form.body.trim(), nextAction: next || null, nextAt: form.nextAt || null,
      stepDone: !next && form.stepDone,
    })
    emit('changed')
    if (id !== props.lead?.id) return
    talks.value = answer?.data ?? []
    clear()
  } catch (failure) {
    if (id === props.lead?.id) error.value = getErrorMessage(failure)
  } finally {
    busy.value = false
  }
}
</script>

<style scoped>
.talks { display: grid; gap: 14px; color: var(--ink); }
.talks p { margin: 0; }
.quiet { color: var(--ink-3); font-size: 13.5px; }
.step { padding: 10px 12px; border: 1px solid var(--line); border-radius: 10px; overflow-wrap: anywhere; }
.form { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 12px; }
.form .wide { grid-column: 1 / -1; }
.form label { display: grid; align-content: start; }
.form label > span { margin-bottom: 6px; font-weight: 600; font-size: 14px; }
.form input, .form select, .form textarea { width: 100%; min-width: 0; min-height: 44px; padding: 0 12px; border: 1px solid var(--line); border-radius: 10px; background: var(--card); color: inherit; font: inherit; font-size: 16px; }
.form textarea { padding: 10px 12px; resize: vertical; }
.form .tick { display: flex; align-items: center; gap: 10px; min-height: 44px; }
.form .tick input { flex: none; width: 20px; min-height: 20px; height: 20px; }
.err { color: var(--error); font-size: 14px; font-weight: 600; }
ol { display: grid; gap: 10px; margin: 0; padding: 0; list-style: none; }
li { display: grid; gap: 4px; padding: 10px 12px; border: 1px solid var(--line); border-radius: 10px; font-size: 14px; }
.body { overflow-wrap: anywhere; white-space: pre-wrap; font-size: 15px; }
.dialog-btn { min-height: 44px; padding: 0 20px; border: 1px solid var(--line); border-radius: 999px; background: transparent; color: inherit; font: inherit; font-weight: 600; cursor: pointer; }
.dialog-btn--main { border-color: var(--brand); background: var(--brand); color: var(--on-ivy); }
.dialog-btn:disabled { opacity: 0.6; cursor: default; }
@media (max-width: 520px) { .form { grid-template-columns: minmax(0, 1fr); } }
</style>
