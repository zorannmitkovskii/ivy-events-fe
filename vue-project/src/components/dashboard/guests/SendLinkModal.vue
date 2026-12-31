<template>
  <BaseModal :open="open" :title="guest ? t(`guestLink.title.${kind}`, { name: guest.name }) : ''" @close="emit('close')">
    <div class="send-link" data-testid="send-link">
      <p v-if="loading" role="status">{{ t('common.loading') }}</p>
      <p v-else-if="error" class="err" role="alert" data-testid="send-link-error">{{ error }}</p>

      <template v-else-if="url">
        <p class="hint">{{ t('guestLink.how') }}</p>

        <label class="field">
          <span>{{ t('guestLink.message') }}</span>
          <textarea v-model="message" rows="3" data-testid="send-link-message"></textarea>
        </label>
        <p class="url" data-testid="send-link-url">{{ url }}</p>

        <div class="ways">
          <a class="way viber" :href="viberHref(message, url)" data-testid="send-viber" @click="sent('VIBER')">Viber</a>
          <a
            class="way whatsapp"
            :href="whatsappHref(message, url, link.phone)"
            target="_blank"
            rel="noopener"
            data-testid="send-whatsapp"
            @click="sent('WHATSAPP')"
          >WhatsApp</a>
          <a
            v-if="guest.email"
            class="way"
            :href="mailHref(guest.email, eventName, message, url)"
            data-testid="send-email"
            @click="sent('EMAIL')"
          >{{ t('guestLink.email') }}</a>
          <button v-if="canShare" type="button" class="way" data-testid="send-share" @click="share">
            {{ t('guestLink.otherApp') }}
          </button>
          <button type="button" class="way" data-testid="send-copy" @click="copy">{{ t('guestLink.copy') }}</button>
        </div>

        <p class="status" role="status" data-testid="send-link-status">{{ status }}</p>
      </template>
    </div>
  </BaseModal>
</template>

<script setup>
import { computed, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import BaseModal from '@/components/ui/BaseModal.vue'
import { getErrorMessage } from '@/services/apiError'
import { guestLinksService } from '@/services/guestLinks.service'
import { copyText } from '@/utils/copyText'
import {
  entryPassUrl, mailHref, messageWithLink, personalInvitationUrl, viberHref, whatsappHref,
} from '@/utils/guestMessage'

/** Sends one guest their own link, through whichever app the couple uses. */
const props = defineProps({
  open: { type: Boolean, default: false },
  eventId: { type: String, required: true },
  guest: { type: Object, default: null },
  /** INVITE, REMINDER or ENTRY. */
  kind: { type: String, default: 'INVITE' },
  invitationUrl: { type: String, default: '' },
  eventName: { type: String, default: '' },
})
const emit = defineEmits(['close', 'sent'])

const { t } = useI18n()

const loading = ref(false)
const error = ref('')
const link = ref(null)
const message = ref('')
const status = ref('')

const url = computed(() => {
  if (!link.value) return ''
  return props.kind === 'ENTRY'
    ? entryPassUrl(link.value.code, link.value.language)
    : personalInvitationUrl(props.invitationUrl, link.value.code, link.value.language)
})

const canShare = typeof navigator !== 'undefined' && typeof navigator.share === 'function'

watch(() => props.open, (open) => { if (open) load() }, { immediate: true })

async function load() {
  loading.value = true
  error.value = ''
  status.value = ''
  link.value = null
  try {
    const loaded = await guestLinksService.link(props.eventId, props.guest.id, props.kind)
    // The message is for the guest, so it is in their language, not the page's.
    message.value = t(`guestLink.text.${props.kind}`,
      { name: loaded.name, event: props.eventName }, { locale: loaded.language })
    link.value = loaded
    if (!url.value) error.value = t('guestLink.noInvitation')
  } catch (e) {
    error.value = getErrorMessage(e)
  } finally {
    loading.value = false
  }
}

async function sent(via) {
  try {
    await guestLinksService.markSent(props.eventId, props.guest.id, props.kind, via)
    emit('sent')
  } catch {
    // The message itself is in the couple's own app; only our note of it is missing.
  }
}

async function copy() {
  const ok = await copyText(messageWithLink(message.value, url.value))
  status.value = t(ok ? 'guestLink.copied' : 'guestLink.copyFailed')
  if (ok) await sent('COPY')
}

async function share() {
  try {
    await navigator.share({ text: messageWithLink(message.value, url.value) })
    await sent('SHARE')
  } catch (e) {
    // Closing the share sheet is not an error, and nothing was sent.
    if (e?.name !== 'AbortError') status.value = t('guestLink.copyFailed')
  }
}
</script>

<style scoped>
.send-link { display: grid; gap: 14px; }
.hint, .status { margin: 0; font-size: 14px; color: var(--ink-2); }
.status { min-height: 20px; }
.err { margin: 0; color: var(--danger, #b3261e); }
.field { display: grid; gap: 6px; font-size: 14px; }
.field textarea {
  width: 100%;
  padding: 10px 12px;
  border: 1px solid var(--dash-cream-border);
  border-radius: 10px;
  font: inherit;
}
.url { margin: 0; font-size: 13px; color: var(--ink-2); overflow-wrap: anywhere; }
.ways { display: flex; flex-wrap: wrap; gap: 8px; }
.way {
  min-height: 44px;
  padding: 10px 18px;
  border: 1px solid var(--dash-cream-border);
  border-radius: 10px;
  background: var(--card);
  color: inherit;
  font: inherit;
  text-decoration: none;
  cursor: pointer;
}
.viber { background: #665cac; border-color: #665cac; color: #fff; }
.whatsapp { background: #127a3e; border-color: #127a3e; color: #fff; }
</style>
