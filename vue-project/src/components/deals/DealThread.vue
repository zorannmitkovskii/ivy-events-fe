<template>
  <details class="talk" @toggle="opened = $event.target.open || opened">
    <summary :data-testid="`talk-${inquiryId}`">{{ t('deals.talk.title') }}</summary>
    <p v-if="error" class="talk__error" role="alert">{{ error }}</p>
    <template v-if="messages">
      <InquiryThread :inquiry-id="inquiryId" :messages="messages" mine-role="ORGANIZER" />
      <p v-if="!messages.length" class="talk__none">{{ t('deals.talk.none') }}</p>
      <form @submit.prevent="send">
        <label :for="`talk-text-${inquiryId}`">{{ t('deals.talk.write', { vendor: vendorName }) }}</label>
        <textarea :id="`talk-text-${inquiryId}`" v-model.trim="body" rows="3" maxlength="4000"></textarea>
        <button type="submit" class="deal-btn deal-btn--main" :disabled="!body || sending">{{ t('inbox.send') }}</button>
      </form>
    </template>
  </details>
</template>

<script setup>
/** The client's side of the conversation with one vendor (VD-16); read only once it is opened. */
import { ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import InquiryThread from '@/components/deals/InquiryThread.vue'
import { getErrorMessage } from '@/services/apiError'
import { unwrap, vendorWorkspaceService } from '@/services/vendorWorkspace.service'

const props = defineProps({ inquiryId: { type: String, required: true }, vendorName: { type: String, default: '' } })

const { t } = useI18n()
const opened = ref(false)
const messages = ref(null)
const body = ref('')
const sending = ref(false)
const error = ref('')

async function load() {
  error.value = ''
  try {
    messages.value = unwrap(await vendorWorkspaceService.thread(props.inquiryId)) ?? []
  } catch (failure) {
    error.value = getErrorMessage(failure)
  }
}

async function send() {
  if (!body.value || sending.value) return
  sending.value = true
  error.value = ''
  try {
    await vendorWorkspaceService.reply(props.inquiryId, body.value)
    body.value = ''
    await load()
  } catch (failure) {
    error.value = getErrorMessage(failure)
  } finally {
    sending.value = false
  }
}

watch(opened, load)
</script>

<style scoped src="./deals.css"></style>
<style scoped>
.talk summary { display: flex; align-items: center; min-height: 44px; cursor: pointer; font-weight: 600; }
.talk form { display: grid; gap: 8px; margin-top: 12px; }
.talk textarea { padding: 10px; border: 1px solid var(--line, #d9d5ca); border-radius: 10px; background: var(--card, #fff); color: inherit; font: inherit; }
.talk .deal-btn { justify-self: end; }
.talk__none { margin: 0; color: var(--ink-2, #4b5a52); font-size: 14px; }
.talk__error { color: #a4312a; font-size: 14px; }
</style>
