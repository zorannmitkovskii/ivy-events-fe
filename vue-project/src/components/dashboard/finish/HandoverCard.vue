<template>
  <section v-if="desk" class="s-card s-card-pad handover" data-testid="handover">
    <h2>{{ t('handover.title') }}</h2>
    <p v-if="!desk.people.length">{{ t('handover.nobody') }} <router-link :to="{ name: 'agency.pipeline', params: { lang: locale } }">{{ t('handover.toClients') }}</router-link></p>
    <p v-else-if="!desk.papers.length && !desk.gallery">{{ t('handover.empty') }} <router-link :to="{ name: 'dashboard.documents', params: { lang: locale } }">{{ t('sidebar.documents') }}</router-link></p>
    <form v-else @submit.prevent="give">
      <p class="quiet">{{ t('handover.hint') }}</p>
      <fieldset :disabled="busy || !desk.mayGive">
        <legend>{{ t('handover.what') }}</legend>
        <label v-for="one in desk.papers" :key="one.versionId" class="tick"><input v-model="versions" type="checkbox" :value="one.versionId" />
          <span>{{ one.title }} <small>{{ [t('offers.version', { n: one.version }), one.given.length && t('eventPapers.seenBy', { names: names(one.given) })].filter(Boolean).join(' · ') }}</small></span></label>
        <label v-if="desk.gallery" class="tick"><input v-model="gallery" type="checkbox" data-testid="handover-gallery" />
          <span>{{ t('handover.gallery') }} <small v-if="desk.galleryGiven.length">{{ t('eventPapers.seenBy', { names: names(desk.galleryGiven) }) }}</small></span></label>
      </fieldset>
      <fieldset :disabled="busy || !desk.mayGive">
        <legend>{{ t('handover.whom') }}</legend>
        <label v-for="one in desk.people" :key="one.spaceId" class="tick"><input v-model="people" type="checkbox" :value="one.spaceId" />
          <span>{{ one.name }}{{ one.waiting ? ` (${t('approvals.notInside')})` : '' }}</span></label>
      </fieldset>
      <p v-if="!desk.mayGive" class="quiet">{{ t('handover.noRight') }}</p>
      <button v-else type="submit" class="btn btn-primary" :disabled="busy || !people.length || (!versions.length && !gallery)" data-testid="handover-give">{{ t('handover.give') }}</button>
    </form>
    <p v-if="given" role="status">{{ t('handover.given') }}</p>
    <p v-if="error" class="error" role="alert">{{ error }}</p>
  </section>
</template>

<script setup>
/** The client is given only what is ticked here, after one more yes (AG-108). */
import { onMounted, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { confirmDialog } from '@/composables/useConfirm'
import { getErrorMessage } from '@/services/apiError'
import { eventFinishService } from '@/services/eventFinish.service'

const props = defineProps({ eventId: { type: String, required: true } })
const { t, locale } = useI18n()
const desk = ref(null)
const people = ref([])
const versions = ref([])
const gallery = ref(false)
const busy = ref(false)
const given = ref(false)
const error = ref('')
const names = (spaces) => desk.value.people.filter((one) => spaces.includes(one.spaceId)).map((one) => one.name).join(', ')

onMounted(async () => {
  try {
    desk.value = await eventFinishService.handover(props.eventId)
  } catch {
    desk.value = null
  }
})

async function give() {
  const what = [...desk.value.papers.filter((one) => versions.value.includes(one.versionId)).map((one) => one.title), gallery.value && t('handover.gallery')].filter(Boolean).join(', ')
  if (!(await confirmDialog(t('handover.confirm', { what, names: names(people.value) }), { confirmLabel: t('handover.give') }))) return
  busy.value = true
  given.value = false
  error.value = ''
  try {
    desk.value = await eventFinishService.give(props.eventId, { people: people.value, versions: versions.value, gallery: gallery.value })
    people.value = []
    versions.value = []
    gallery.value = false
    given.value = true
  } catch (failure) {
    error.value = getErrorMessage(failure)
  } finally {
    busy.value = false
  }
}
</script>

<style scoped>
.handover, form { display: grid; gap: 12px; justify-items: start; }
h2 { margin: 0; font-size: 18px; }
p { margin: 0; }
a { text-decoration: underline; }
fieldset { min-width: 0; margin: 0; padding: 0; border: 0; }
legend { padding: 0; font-weight: 600; }
.tick { display: flex; align-items: center; gap: 10px; min-height: 44px; overflow-wrap: anywhere; }
.tick input { flex: none; width: 20px; height: 20px; }
small { display: block; opacity: 0.85; }
.quiet { font-size: 14px; opacity: 0.85; }
.error { color: var(--rose-ink, #a4312a); font-weight: 600; }
</style>
