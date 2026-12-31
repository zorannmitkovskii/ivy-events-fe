<template>
  <BaseModal :open="open" :title="t('guestLink.remind.title')" @close="emit('close')">
    <div class="remind" data-testid="remind">
      <p v-if="!unanswered.length">{{ t('guestLink.remind.everybodyAnswered') }}</p>

      <template v-else>
        <section v-if="withEmail.length" class="block">
          <p>{{ t('guestLink.remind.byEmail', { n: withEmail.length }) }}</p>
          <MailPreview v-if="preview?.open && preview.samples.length" :preview="preview" />
          <p v-if="preview && !preview.open" role="status">{{ t('guestMail.closed') }}</p>
          <button v-if="preview?.open && preview.failed" type="button" class="again" :disabled="sending" data-testid="remind-again" @click="again">{{ t('guestMail.retry', { n: preview.failed }) }}</button>
          <ButtonMain variant="main" :disabled="sending || preview?.open === false" data-testid="remind-email" @click="sendEmails">
            {{ sending ? t('overview.sending') : t('guestLink.remind.sendEmails') }}
          </ButtonMain>
          <p v-if="result" role="status" data-testid="remind-result">{{ result }}</p>
          <p v-if="error" class="err" role="alert">{{ error }}</p>
        </section>

        <section v-if="withoutEmail.length" class="block">
          <p>{{ t('guestLink.remind.byHand', { n: withoutEmail.length }) }}</p>
          <ul>
            <li v-for="guest in withoutEmail" :key="guest.id">
              <span>{{ guest.name }}</span>
              <button type="button" data-testid="remind-one" @click="emit('send', guest)">
                {{ t('guestLink.send') }}
              </button>
            </li>
          </ul>
        </section>
      </template>
    </div>
  </BaseModal>
</template>

<script setup>
import { computed, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import BaseModal from '@/components/ui/BaseModal.vue'
import ButtonMain from '@/components/generic/ButtonMain.vue'
import MailPreview from '@/components/dashboard/guests/MailPreview.vue'
import { getErrorMessage } from '@/services/apiError'
import { guestLinksService } from '@/services/guestLinks.service'
import { awaitingReply } from '@/utils/guestReplies'

/** Everyone who has not answered: emailed at once, or written to one by one. */
const props = defineProps({
  open: { type: Boolean, default: false },
  eventId: { type: String, required: true },
  guests: { type: Array, default: () => [] },
})
const emit = defineEmits(['close', 'send', 'sent'])

const { t } = useI18n()

const sending = ref(false)
const result = ref('')
const error = ref('')

const unanswered = computed(() => awaitingReply(props.guests))
const withEmail = computed(() => unanswered.value.filter((g) => g.email))
const withoutEmail = computed(() => unanswered.value.filter((g) => !g.email))

/** What is sent and to whom, as the server sees it now. The form works without it. */
const preview = ref(null)

watch(() => props.open, (open) => {
  result.value = ''
  error.value = ''
  preview.value = null
  if (open) look()
}, { immediate: true })

async function look() {
  try {
    preview.value = await guestLinksService.remindPreview(props.eventId)
  } catch {
    preview.value = null
  }
}

async function again() {
  sending.value = true
  error.value = ''
  try {
    result.value = t('guestLink.remind.sent', { n: await guestLinksService.remindAgain(props.eventId) })
    await look()
  } catch (e) {
    error.value = getErrorMessage(e)
  } finally {
    sending.value = false
  }
}

async function sendEmails() {
  sending.value = true
  result.value = ''
  error.value = ''
  try {
    const { sent, recentlyReminded } = await guestLinksService.remindByEmail(props.eventId)
    result.value = t('guestLink.remind.sent', { n: sent })
      + (recentlyReminded ? ` ${t('guestLink.remind.recently', { n: recentlyReminded })}` : '')
    emit('sent')
    await look()
  } catch (e) {
    error.value = getErrorMessage(e)
  } finally {
    sending.value = false
  }
}
</script>

<style scoped>
.remind { display: grid; gap: 22px; }
.block { display: grid; gap: 12px; justify-items: start; }
.block p { margin: 0; }
.err { color: var(--danger, #b3261e); }
ul { width: 100%; margin: 0; padding: 0; list-style: none; }
li {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 6px 0;
  border-bottom: 1px solid var(--dash-cream-border);
}
li button, .again {
  min-height: 44px;
  padding: 8px 14px;
  border: 1px solid var(--dash-cream-border);
  border-radius: 10px;
  background: var(--card);
  font: inherit;
  cursor: pointer;
}
</style>
