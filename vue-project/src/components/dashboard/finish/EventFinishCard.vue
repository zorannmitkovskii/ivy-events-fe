<template>
  <section v-if="state" class="s-card s-card-pad finish" data-testid="event-finish">
    <h2>{{ t(state.finishedAt ? 'eventFinish.doneTitle' : 'eventFinish.title') }}</h2>
    <p v-if="state.finishedAt" role="status">{{ t('eventFinish.doneOn', { date: momentText(state.finishedAt, locale) }) }}</p>
    <OpenWork v-if="state.tasks.length || state.services.length" :state="state" />
    <ul v-if="links.length" class="links">
      <li v-for="one in links" :key="one.name"><router-link :to="{ name: one.name, params: { lang: locale } }">{{ one.text }}</router-link></li>
    </ul>
    <p v-if="nothing">{{ t('eventFinish.nothing') }}</p>
    <p v-if="state.gallery">{{ state.gallery.accessUntil ? t('eventFinish.galleryUntil', { date: dayText(state.gallery.accessUntil, locale) }) : t('eventFinish.galleryOpen') }}</p>
    <p v-if="!state.over" class="quiet">{{ t('eventFinish.notOver') }}</p>
    <p v-else class="quiet">{{ t('eventFinish.keeps') }}</p>
    <p v-if="error" class="error" role="alert">{{ error }}</p>
    <button v-if="state.mayFinish && state.finishedAt" type="button" class="btn btn-ghost" :disabled="busy" data-testid="finish-undo" @click="run(() => eventFinishService.reopen(eventId))">{{ t('eventFinish.undo') }}</button>
    <button v-else-if="state.mayFinish && state.over" type="button" class="btn btn-primary" :disabled="busy" data-testid="finish" @click="finish">{{ t('eventFinish.finish') }}</button>
  </section>
</template>

<script setup>
/** What is still open after the event, and that the work on it is done (AG-108). */
import { computed, onMounted, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import OpenWork from '@/components/dashboard/finish/OpenWork.vue'
import { dayText, momentText } from '@/composables/useAdminNames'
import { confirmDialog } from '@/composables/useConfirm'
import { getErrorMessage } from '@/services/apiError'
import { eventFinishService } from '@/services/eventFinish.service'

const props = defineProps({ eventId: { type: String, required: true } })
const { t, locale } = useI18n()
const state = ref(null)
const busy = ref(false)
const error = ref('')

const links = computed(() => [
  state.value.tasks.length && { name: 'dashboard.tasks', text: t('eventFinish.toTasks') },
  (state.value.services.length || state.value.unrated) && { name: 'dashboard.quotes', text: state.value.unrated ? t('eventFinish.unrated', { n: state.value.unrated }) : t('eventFinish.toVendors') },
  state.value.contributions && { name: 'dashboard.contributions', text: t('eventFinish.contributions', { n: state.value.contributions }) },
  state.value.gallery && { name: 'dashboard.gallery', text: t('eventFinish.toGallery') },
].filter(Boolean))
const nothing = computed(() => !state.value.tasks.length && !state.value.services.length && !state.value.contributions && !state.value.unrated)

// Beside the mails to the guests: without it the page still works.
onMounted(async () => { state.value = await eventFinishService.state(props.eventId).catch(() => null) })

async function run(ask) {
  busy.value = true
  error.value = ''
  try {
    state.value = await ask()
  } catch (failure) {
    error.value = getErrorMessage(failure)
  } finally {
    busy.value = false
  }
}

async function finish() {
  const question = nothing.value ? t('eventFinish.confirm') : t('eventFinish.confirmOpen')
  if (await confirmDialog(question, { confirmLabel: t('eventFinish.finish') })) await run(() => eventFinishService.finish(props.eventId))
}
</script>

<style scoped>
.finish { display: grid; gap: 12px; justify-items: start; }
h2 { margin: 0; font-size: 18px; }
p { margin: 0; }
.quiet { font-size: 14px; opacity: 0.85; }
.links { display: flex; flex-wrap: wrap; gap: 0 20px; margin: 0; padding: 0; list-style: none; }
.links a { display: inline-flex; align-items: center; min-height: 44px; text-decoration: underline; }
.error { color: var(--rose-ink, #a4312a); font-weight: 600; }
</style>
