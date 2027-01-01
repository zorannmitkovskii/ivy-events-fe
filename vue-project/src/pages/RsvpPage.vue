<template>
  <main class="sheet">
    <p v-if="state === 'loading'" role="status">{{ t('common.loading') }}</p>
    <section v-else-if="state !== 'ready'" class="paper" role="alert">
      <h1>{{ t(state === 'unknown' ? 'rsvpPage.unknown' : 'workOrder.failed') }}</h1>
      <button v-if="state === 'failed'" type="button" class="main" @click="load">{{ t('directory.retry') }}</button>
    </section>
    <article v-else class="paper">
      <h1>{{ page.eventI18n?.[locale] || page.event }}</h1>
      <p v-if="page.date">{{ dayText(page.date, locale) }}</p>
      <p v-if="page.closesAt && !page.closed">{{ t('rsvpPage.until', { day: dayText(page.closesAt.slice(0, 10), locale) }) }}</p>
      <p v-if="page.seatsLeft != null && !page.closed" data-testid="rsvp-seats">{{ t('rsvpPage.left', { count: page.seatsLeft }) }}</p>
      <RsvpForm
        title=""
        :name-label="t('invitation.fullName')"
        :name-placeholder="t('invitation.namePlaceholder')"
        :add-guest-label="t('invitation.addGuest')"
        :child-label="t('invitation.child')"
        :attendance-label="t('invitation.willYouAttend')"
        :accept-label="t('invitation.joyfullyAccept')"
        :decline-label="t('invitation.regretfullyDecline')"
        :message-label="t('invitation.yourMessage')"
        :message-placeholder="t('invitation.messagePlaceholder')"
        :submit-label="t('invitation.sendRsvp')"
        :submitting-label="t('invitation.sending')"
        accent-color="#245c3f" accept-color="#dcebe1" decline-color="#f3e3dc" button-bg="#245c3f" button-text="#ffffff"
        :max-guests="10"
        :asks-meals="page.asksMeals"
        :event-inactive="page.closed"
        :notice="page.closed ? t('rsvpPage.closed') : ''"
        :send="send"
      />
    </article>
  </main>
</template>

<script setup>
/** Where a guest answers without an invitation from Ivy (AG-30). The answer goes on the event's one guest list. */
import { onMounted, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRoute } from 'vue-router'
import RsvpForm from '@/components/invitations/shared/RsvpForm.vue'
import { dayText } from '@/composables/useAdminNames'
import { rsvpPageService } from '@/services/rsvpPage.service'

const { t, locale } = useI18n()
const eventId = String(useRoute().params.eventId)
const state = ref('loading')
const page = ref(null)

async function load() {
  try {
    page.value = await rsvpPageService.read(eventId)
    state.value = 'ready'
  } catch (failure) {
    const status = failure?.status ?? failure?.response?.status
    state.value = status === 404 || status === 400 ? 'unknown' : 'failed'
  }
}

/** The form says what went wrong in the server's own words, so a full event is said as such. */
async function send(form) {
  page.value = await rsvpPageService.answer(eventId, form)
}

onMounted(load)
</script>

<style scoped>
.sheet { min-height: 100vh; padding: 24px 16px 48px; background: #f6f3ec; color: #22302a; font-size: 16px; line-height: 1.5; }
.paper { max-width: 560px; margin: 0 auto; padding: 28px 24px; border-radius: 16px; background: #fff; overflow-wrap: anywhere; }
h1 { margin: 0 0 4px; font-size: 26px; line-height: 1.25; }
p { margin: 0 0 8px; }
.main { width: 100%; min-height: 48px; margin-top: 12px; border: 0; border-radius: 999px; background: #245c3f; color: #fff; font: inherit; font-weight: 700; cursor: pointer; }
</style>
