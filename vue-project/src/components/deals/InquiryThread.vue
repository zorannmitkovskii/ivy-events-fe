<template>
  <div>
    <ol class="thread" data-testid="inquiry-thread">
      <li v-for="message in messages" :key="message.id" :class="['message', { mine: message.authorRole === mineRole }]">
        <small>{{ message.authorName || t('inbox.someone') }} · {{ momentText(message.createdAt, locale) }}</small>
        <p v-if="message.body">{{ message.body }}</p>
        <p v-if="message.proposedDate" class="proposed" data-testid="proposed-date">{{ t('vendorWork.inbox.proposes', { when: momentText(message.proposedDate, locale) }) }}</p>
        <button v-if="message.attachmentName" type="button" class="file" @click="download(message)">{{ message.attachmentName }}</button>
        <slot name="after" :message="message" />
      </li>
      <li v-if="!messages.length && opening" class="message"><p>{{ opening }}</p></li>
    </ol>
    <p v-if="failed" class="failed" role="alert">{{ t('vendorWork.inbox.fileFailed') }}</p>
  </div>
</template>

<script setup>
/** What was written about one inquiry, for whichever side reads it (VD-16). */
import { ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { momentText } from '@/composables/useAdminNames'
import { saveBlob } from '@/composables/useGuestImport'
import { vendorWorkspaceService } from '@/services/vendorWorkspace.service'

const props = defineProps({
  inquiryId: { type: String, required: true },
  messages: { type: Array, required: true },
  mineRole: { type: String, required: true, validator: (role) => ['VENDOR', 'ORGANIZER'].includes(role) },
  /** What the client first asked, while nobody has written yet. */
  opening: { type: String, default: '' },
})

const { t, locale } = useI18n()
const failed = ref(false)

async function download(message) {
  failed.value = false
  try {
    saveBlob(await vendorWorkspaceService.attachment(props.inquiryId, message.id), message.attachmentName)
  } catch {
    failed.value = true
  }
}
</script>

<style scoped>
.thread { display: grid; gap: 10px; margin: 0 0 14px; padding: 0; list-style: none; }
.message { justify-self: start; max-width: 85%; padding: 10px 14px; border-radius: 12px; background: var(--mist-2, #f3f1ea); overflow-wrap: anywhere; }
.message.mine { justify-self: end; background: var(--mist, #e6f0e9); }
.message p { margin: 4px 0 0; white-space: pre-line; }
.message small { color: var(--ink-3, #5d6a63); font-size: 12.5px; }
.proposed { font-weight: 600; }
.file { min-height: 44px; padding: 0; border: 0; background: none; color: inherit; font: inherit; text-decoration: underline; cursor: pointer; }
.failed { color: #a4312a; font-size: 14px; }
</style>
