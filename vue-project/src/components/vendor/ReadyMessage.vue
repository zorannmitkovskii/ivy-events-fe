<template>
  <details class="ready" data-testid="ready-message" @toggle="open = $event.target.open">
    <summary>{{ t('readyMessage.title') }}</summary>
    <div class="ready__pick">
      <label>{{ t('readyMessage.about') }}<select v-model="kind" data-testid="ready-kind"><option v-for="one in kinds" :key="one" :value="one">{{ t(`readyMessage.kind.${one}`) }}</option></select></label>
      <label>{{ t('readyMessage.language') }}<select v-model="lang" data-testid="ready-lang"><option v-for="one in ['mk', 'sq', 'en']" :key="one" :value="one">{{ t(`readyMessage.lang.${one}`) }}</option></select></label>
      <button v-if="can('vendor:settings')" type="button" class="btn btn-ghost btn-xs" @click="editing = true">{{ t('readyMessage.edit') }}</button>
    </div>
    <p v-if="draft && draft.body == null" class="muted" data-testid="ready-none">{{ t(`readyMessage.nothing.${kind}`) }}</p>
    <form v-else-if="draft" @submit.prevent="send">
      <label>{{ t('readyMessage.text') }}<textarea v-model="body" rows="7" maxlength="4000" required data-testid="ready-body"></textarea></label>
      <p v-if="holes.length" class="warn" role="status">{{ t('readyMessage.missing', { names: holes.map((one) => t(`readyMessage.place.${one}`)).join(', ') }) }}</p>
      <fieldset>
        <legend>{{ t('readyMessage.when') }}</legend>
        <label class="choice"><input v-model="later" type="radio" name="ready-when" :value="false" /> {{ t('readyMessage.now') }}</label>
        <label class="choice"><input v-model="later" type="radio" name="ready-when" :value="true" data-testid="ready-later" /> {{ t('readyMessage.later') }}</label>
        <input v-if="later" v-model="moment" type="datetime-local" required :aria-label="t('readyMessage.moment')" data-testid="ready-moment" />
      </fieldset>
      <p v-if="later" class="muted">{{ t('readyMessage.laterNote') }}</p>
      <button type="submit" class="btn btn-primary btn-xs" :disabled="busy || !body.trim() || holes.length > 0" data-testid="ready-send">{{ t(later ? 'readyMessage.schedule' : 'vendorWork.inbox.send') }}</button>
    </form>
    <p v-if="error" class="error" role="alert">{{ error }}</p>
    <ul v-if="waiting.length" class="ready__list" data-testid="ready-list">
      <li v-for="one in waiting" :key="one.id">
        <b>{{ t(`readyMessage.kind.${one.kind}`) }}</b>
        <small :class="{ warn: one.stopped || one.state === 'FAILED' || one.because === 'CHANGED' }">{{ stateText(one) }}</small>
        <p>{{ one.body }}</p>
        <button v-if="one.state === 'SCHEDULED'" type="button" class="btn btn-ghost btn-xs" :disabled="busy" @click="callOff(one)">{{ t('readyMessage.callOff') }}</button>
      </li>
    </ul>
    <ReadyMessageWords v-if="editing" :start="kind" :lang="lang" @close="editing = false" @changed="fill" />
  </details>
</template>

<script setup>
/** A message from a ready wording: seen whole before it leaves, now or at a chosen moment (VD-62). */
import { computed, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import ReadyMessageWords from '@/components/vendor/ReadyMessageWords.vue'
import { momentText } from '@/composables/useAdminNames'
import { usePrivileges } from '@/composables/usePrivileges'
import { READY_KINDS, placesIn } from '@/config/readyMessages.js'
import { getErrorMessage } from '@/services/apiError'
import { vendorMessagesService } from '@/services/vendorMessages.service'
import { fromLocalInput } from '@/utils/localMoment.js'

const props = defineProps({ inquiryId: { type: String, required: true } })
const emit = defineEmits(['sent'])

const { t, locale } = useI18n()
const { can } = usePrivileges()
const open = ref(false)
const editing = ref(false)
const kind = ref('ANSWER')
const lang = ref(['mk', 'sq', 'en'].includes(locale.value) ? locale.value : 'mk')
const draft = ref(null)
const body = ref('')
const later = ref(false)
const moment = ref('')
const waiting = ref([])
const busy = ref(false)
const error = ref('')

const kinds = computed(() => Object.keys(READY_KINDS).filter((one) => can(READY_KINDS[one].right)))
const holes = computed(() => placesIn(body.value).filter((one) => READY_KINDS[kind.value].places.includes(one)))

function stateText(one) {
  const when = momentText(one.sentAt || one.sendAt, locale.value)
  if (one.stopped) return t('readyMessage.state.STOPPED')
  return t(`readyMessage.state.${one.because ? `CANCELLED_${one.because}` : one.state}`, { when })
}

async function fill() {
  const asked = [props.inquiryId, kind.value, lang.value]
  draft.value = null
  error.value = ''
  try {
    const found = await vendorMessagesService.prepare(...asked)
    if (asked.join() !== [props.inquiryId, kind.value, lang.value].join()) return
    draft.value = found
    body.value = found?.body ?? ''
  } catch (failure) {
    error.value = getErrorMessage(failure)
  }
}

async function readWaiting() {
  const id = props.inquiryId
  waiting.value = []
  try {
    const found = await vendorMessagesService.of(id)
    if (id === props.inquiryId) waiting.value = found
  } catch (failure) {
    error.value = getErrorMessage(failure)
  }
}

async function run(what) {
  busy.value = true
  error.value = ''
  try {
    waiting.value = await what()
    return true
  } catch (failure) {
    error.value = getErrorMessage(failure)
    return false
  } finally {
    busy.value = false
  }
}

async function send() {
  const at = later.value ? fromLocalInput(moment.value) : null
  if (!(await run(() => vendorMessagesService.send(props.inquiryId, kind.value, body.value, at)))) return
  later.value = false
  moment.value = ''
  if (!at) emit('sent')
}
const callOff = (one) => run(() => vendorMessagesService.callOff(props.inquiryId, one.id))

watch(() => [open.value, props.inquiryId, kind.value, lang.value], ([shown, id], before) => {
  if (!shown) return
  fill()
  if (!before?.[0] || id !== before[1]) readWaiting()
})
</script>

<style scoped>
.ready { margin-top: 14px; padding-top: 12px; border-top: 1px solid var(--line); font-size: 14px; }
.ready summary { display: flex; align-items: center; min-height: 44px; cursor: pointer; font-weight: 600; }
.ready label { display: grid; gap: 4px; color: var(--ink-2); font-size: 13px; }
.ready select, .ready textarea, .ready input[type='datetime-local'] { min-height: 44px; max-width: 100%; padding: 8px 10px; border: 1px solid var(--line); border-radius: 8px; background: var(--card); color: var(--ink); font: inherit; font-size: 14px; }
.ready textarea { width: 100%; resize: vertical; }
.ready__pick { display: flex; flex-wrap: wrap; align-items: end; gap: 10px; margin-bottom: 10px; }
.ready form { display: grid; justify-items: start; gap: 10px; }
.ready form > label { width: 100%; }
.ready fieldset { display: flex; flex-wrap: wrap; align-items: center; gap: 6px 16px; margin: 0; padding: 0; border: 0; }
.ready legend { padding: 0; color: var(--ink-2); font-size: 13px; }
.ready .choice { display: inline-flex; align-items: center; gap: 6px; min-height: 44px; font-size: 14px; }
.ready__list { display: grid; gap: 12px; margin: 16px 0 0; padding: 0; list-style: none; }
.ready__list li { display: grid; justify-items: start; gap: 2px; padding-top: 10px; border-top: 1px solid var(--line); }
.ready__list p { margin: 2px 0 6px; white-space: pre-line; overflow-wrap: anywhere; }
.ready small, .muted { color: var(--ink-3); }
.ready .warn, .ready .error { color: var(--rose-ink); }
</style>
