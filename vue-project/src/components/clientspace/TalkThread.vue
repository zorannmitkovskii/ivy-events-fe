<template>
  <div class="thread" data-testid="talk-thread">
    <p v-if="error" class="err" role="alert">{{ error }}</p>
    <p v-if="!data && !error" role="status">{{ t('common.loading') }}</p>
    <template v-if="data">
      <ol>
        <li v-for="one in data.messages" :key="one.id" :class="{ mine: one.mine }" data-testid="talk-message">
          <small><b>{{ one.author || t(one.fromClient ? 'clientTalks.client' : 'clientTalks.agency') }}</b> · {{ momentText(one.at, locale) }}</small>
          <p>{{ one.body }}</p>
          <button v-if="one.fileName" type="button" class="act" :disabled="busy" @click="take(one)">{{ one.fileName }}</button>
        </li>
      </ol>
      <p v-if="!data.talk.people.length" class="quiet">{{ t('clientTalks.nobody') }}</p>
      <form v-else-if="mayWrite" novalidate @submit.prevent="say">
        <p class="quiet" data-testid="talk-readers">{{ t('clientTalks.willRead') }}: <b>{{ readers }}</b></p>
        <label>{{ t('clientTalks.message') }}<textarea v-model="body" rows="3" maxlength="4000" :disabled="busy" data-testid="talk-body"></textarea></label>
        <label class="file">{{ t('clientTalks.file') }}<input ref="picker" type="file" :accept="FILES" :disabled="busy" @change="file = $event.target.files[0] ?? null" /></label>
        <button type="submit" class="act act--main" :disabled="busy || !body.trim()" data-testid="talk-send">{{ t('clientTalks.send') }}</button>
      </form>
    </template>
  </div>
</template>

<script setup>
/** One conversation, the same for the agency and its client. Who will read is said above what is written (AG-78). */
import { computed, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { momentText } from '@/composables/useAdminNames'
import { saveBlob } from '@/composables/useGuestImport'
import { getErrorMessage } from '@/services/apiError'

const FILES = '.pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.odt,.ods,.csv,.txt,.jpg,.jpeg,.png,.webp,.heic'
const props = defineProps({
  talkId: { type: String, required: true },
  /** The side it is opened from (clientTalks.service). */
  side: { type: Object, required: true },
  mayWrite: { type: Boolean, default: true },
})
/** `seen` once it is read; `gone` when it no longer opens. */
const emit = defineEmits(['seen', 'gone'])
const { t, locale } = useI18n()

const data = ref(null)
const body = ref('')
const file = ref(null)
const picker = ref(null)
const busy = ref(false)
const error = ref('')
const readers = computed(() => [...data.value.talk.people.map((one) => one.name), ...data.value.talk.team].join(', '))

watch(() => props.talkId, () => {
  data.value = null
  body.value = ''
  run(() => props.side.open(props.talkId), show)
}, { immediate: true })

async function run(ask, done) {
  const talk = props.talkId
  busy.value = true
  error.value = ''
  try {
    const answer = await ask()
    if (talk === props.talkId) done(answer)
  } catch (failure) {
    if (talk !== props.talkId) return
    if ((failure?.status ?? failure?.response?.status) === 404) {
      data.value = null
      emit('gone')
    }
    error.value = getErrorMessage(failure)
  } finally {
    if (talk === props.talkId) busy.value = false
  }
}

/** Read is what is on the screen; that it could not be written down is no reason to hide the words. */
function show(answer) {
  data.value = answer.data
  const last = answer.data.messages.at(-1)
  if (last) props.side.seen(props.talkId, last.id).then(() => emit('seen', props.talkId)).catch(() => {})
}

const say = () => run(() => props.side.say(props.talkId, body.value.trim(), file.value), (answer) => {
  body.value = ''
  file.value = null
  if (picker.value) picker.value.value = ''
  show(answer)
})
const take = (one) => run(() => props.side.file(props.talkId, one.id), (blob) => saveBlob(blob, one.fileName))
</script>

<style scoped>
.thread, .thread form { display: grid; grid-template-columns: minmax(0, 1fr); gap: 12px; }
.thread p { margin: 0; overflow-wrap: anywhere; }
.thread ol { display: grid; gap: 10px; max-height: 420px; margin: 0; padding: 0; overflow-y: auto; list-style: none; }
.thread li { display: grid; gap: 4px; justify-items: start; justify-self: start; max-width: 88%; padding: 10px 14px; border: 1px solid var(--line, #ddd); border-radius: 14px; }
.thread li.mine { justify-self: end; border-color: var(--brand); }
.thread li p { white-space: pre-line; }
.quiet, small { color: var(--ink-3); font-size: 14px; }
.err { color: var(--error); font-weight: 600; }
.thread label { display: grid; gap: 6px; font-size: 14px; font-weight: 600; }
.thread textarea, .file input { width: 100%; min-width: 0; padding: 10px 12px; border: 1px solid var(--line, #ddd); border-radius: 10px; background: var(--card); color: inherit; font: inherit; font-size: 16px; font-weight: 400; }
.act { display: inline-flex; align-items: center; justify-self: start; min-height: 40px; max-width: 100%; padding: 4px 16px; border: 1px solid var(--line, #ddd); border-radius: 999px; background: transparent; color: inherit; font: inherit; font-size: 14px; font-weight: 600; overflow-wrap: anywhere; cursor: pointer; }
.act--main { border-color: var(--brand); background: var(--brand); color: var(--on-ivy); }
.act:disabled { opacity: 0.6; cursor: default; }
</style>
