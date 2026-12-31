<template>
  <BaseModal :open="Boolean(lead)" :title="t('clientMessage.title', { name: lead?.name })" @close="$emit('close')">
    <form class="message" novalidate @submit.prevent="send">
      <p v-if="lead && !lead.contactEmail" class="err" role="alert" data-testid="message-no-mail">{{ t('clientMessage.noMail') }}</p>
      <div class="picks">
        <label><span>{{ t('messageTemplates.which') }}</span>
          <select v-model="kind" :disabled="busy" data-testid="message-kind"><option v-for="one in KINDS" :key="one" :value="one">{{ t(`messageTemplates.kind.${one}`) }}</option></select></label>
        <label><span>{{ t('agencyScreens.settings.language') }}</span>
          <select v-model="lang" :disabled="busy" data-testid="message-lang"><option v-for="one in LANGUAGES" :key="one" :value="one">{{ t(`agencyScreens.settings.languages.${one}`) }}</option></select></label>
      </div>
      <template v-if="letter">
        <p v-if="letter.to" class="quiet">{{ t('clientMessage.to', { email: letter.to }) }}</p>
        <label><span>{{ t('messageTemplates.subject') }}</span><input v-model="form.subject" maxlength="200" :disabled="busy" data-testid="message-subject" /></label>
        <label><span>{{ t('messageTemplates.body') }}</span><textarea v-model="form.body" rows="10" maxlength="4000" :disabled="busy" data-testid="message-body"></textarea></label>
        <p v-if="missing.length" class="err" role="alert" data-testid="message-missing">{{ t('clientMessage.missing', { names: missing.map((name) => t(`messageTemplates.place.${name}`)).join(', ') }) }}</p>
      </template>
      <p v-if="error" class="err" role="alert">{{ error }}</p>
      <p v-if="sent" class="ok" role="status" data-testid="message-sent">{{ t('clientMessage.sent') }}</p>
      <button type="submit" class="dialog-btn" :disabled="busy || sent || !letter?.to || missing.length > 0 || !form.subject.trim() || !form.body.trim()" data-testid="message-send">{{ t('clientMessage.send') }}</button>
      <p class="quiet">{{ t('clientMessage.note') }}</p>
    </form>
  </BaseModal>
</template>

<script setup>
/** A message to one client, written from a template and read before it is sent (AG-116). */
import { computed, reactive, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import BaseModal from '@/components/ui/BaseModal.vue'
import { getErrorMessage } from '@/services/apiError'
import { crmService } from '@/services/crm.service'
import { placesIn } from '@/utils/messageText'

/** An approval mails its own. */
const KINDS = ['INQUIRY', 'OFFER', 'APPOINTMENT', 'DEADLINE']
const LANGUAGES = ['mk', 'sq', 'en']

const props = defineProps({
  /** The request it is about; null closes the dialog. */
  lead: { type: Object, default: null },
  /** The language the agency writes in. */
  language: { type: String, default: 'mk' },
})
const emit = defineEmits(['close', 'sent'])
const { t, te } = useI18n()

const kind = ref('INQUIRY')
const lang = ref('mk')
const letter = ref(null)
const form = reactive({ subject: '', body: '' })
const error = ref('')
const busy = ref(false)
const sent = ref(false)
const missing = computed(() => placesIn(`${form.subject}\n${form.body}`).filter((name) => te(`messageTemplates.place.${name}`)))

watch(() => props.lead?.id, (id) => {
  if (!id) return
  kind.value = props.lead.stage === 'PROPOSAL' ? 'OFFER' : 'INQUIRY'
  lang.value = LANGUAGES.includes(props.language) ? props.language : 'mk'
}, { immediate: true })

watch(() => [props.lead?.id, kind.value, lang.value], async ([id]) => {
  letter.value = null
  error.value = ''
  sent.value = false
  if (!id) return
  const asked = `${id} ${kind.value} ${lang.value}`
  const still = () => asked === `${props.lead?.id} ${kind.value} ${lang.value}`
  try {
    const answer = (await crmService.previewMessage(id, { kind: kind.value, lang: lang.value })).data
    if (!still()) return
    letter.value = answer
    Object.assign(form, { subject: answer.subject, body: answer.body })
  } catch (failure) {
    if (still()) error.value = getErrorMessage(failure)
  }
}, { immediate: true })

async function send() {
  if (busy.value || sent.value || missing.value.length) return
  busy.value = true
  error.value = ''
  try {
    await crmService.sendMessage(props.lead.id, { kind: kind.value, lang: letter.value.lang, ...form })
    sent.value = true
    emit('sent')
  } catch (failure) {
    error.value = getErrorMessage(failure)
  } finally {
    busy.value = false
  }
}
</script>

<style scoped>
.message { display: grid; grid-template-columns: minmax(0, 1fr); gap: 14px; color: var(--ink); }
.message p { margin: 0; overflow-wrap: anywhere; }
.picks { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 12px; }
label { display: grid; gap: 6px; }
label > span { font-size: 14px; font-weight: 600; }
input, select, textarea { width: 100%; min-width: 0; min-height: 44px; padding: 8px 12px; border: 1px solid var(--line); border-radius: 10px; background: var(--card); color: inherit; font: inherit; font-size: 16px; }
textarea { resize: vertical; }
.quiet { color: var(--ink-3); font-size: 13.5px; }
.err { color: var(--error); font-size: 14px; font-weight: 600; }
.ok { color: var(--moss); font-weight: 600; }
.dialog-btn { justify-self: start; min-height: 44px; padding: 0 20px; border: 1px solid var(--brand); border-radius: 999px; background: var(--brand); color: var(--on-ivy); font: inherit; font-weight: 600; cursor: pointer; }
.dialog-btn:disabled { opacity: 0.6; cursor: default; }
@media (max-width: 520px) { .picks { grid-template-columns: minmax(0, 1fr); } }
</style>
