<template>
  <section class="feed-file" data-testid="calendar-file">
    <h2>{{ t('vendorPortal.file.title') }}</h2>
    <p class="muted">{{ t('vendorPortal.file.description') }}</p>
    <form @submit.prevent="download">
      <label>{{ t('vendorPortal.file.from') }}<input v-model="from" type="date" required /></label>
      <label>{{ t('vendorPortal.file.to') }}<input v-model="to" type="date" :min="from" required /></label>
      <fieldset v-if="resources.length">
        <legend>{{ t('vendorPortal.file.whose') }}</legend>
        <label v-for="one in resources" :key="one.id" class="pick"><input v-model="chosen" type="checkbox" :value="one.id" /> {{ one.name }}</label>
      </fieldset>
      <button type="submit" class="btn btn-ghost btn-sm" :disabled="busy">{{ t('vendorPortal.file.get') }}</button>
    </form>
    <p class="muted">{{ t('vendorPortal.file.inside') }}</p>
    <p v-if="error" class="error" role="alert">{{ error }}</p>
  </section>
</template>

<script setup>
/** One period as a file, once; the link above keeps itself fresh (VD-72). */
import { onMounted, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { saveBlob } from '@/composables/useGuestImport'
import { vendorAvailabilityService } from '@/services/vendorPortal.service'
import { vendorResourcesService } from '@/services/vendorResources.service'
import { getErrorMessage } from '@/services/apiError'

const { t } = useI18n()
const dayKey = (date) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
const today = new Date()
const from = ref(dayKey(today))
const to = ref(dayKey(new Date(today.getFullYear(), today.getMonth() + 3, today.getDate())))
const resources = ref([])
const chosen = ref([])
const busy = ref(false)
const error = ref('')

/** Without the list the whole calendar can still be taken. */
onMounted(async () => {
  const answer = await vendorResourcesService.list().catch(() => null)
  const list = answer?.data ?? answer
  resources.value = Array.isArray(list) ? list.filter((one) => !one.archived && !one.archivedAt) : []
})

async function download() {
  if (busy.value) return
  busy.value = true
  error.value = ''
  try {
    saveBlob(await vendorAvailabilityService.file(from.value, to.value, chosen.value), `ivy-${from.value}_${to.value}.ics`)
  } catch (failure) {
    error.value = getErrorMessage(failure)
  } finally {
    busy.value = false
  }
}
</script>

<style scoped>
.feed-file { border: 1px solid var(--border, rgba(0, 0, 0, 0.1)); border-radius: 12px; margin-top: 1rem; padding: 1rem 1.25rem; }
h2 { font-size: 1rem; margin: 0 0 0.25rem; }
.muted { font-size: 0.9rem; margin: 0 0 0.75rem; opacity: 0.8; }
form { align-items: end; display: flex; flex-wrap: wrap; gap: 10px 14px; margin-bottom: 0.75rem; }
form > label { display: grid; font-size: 0.85rem; gap: 4px; }
input[type='date'] { background: var(--card, #fff); border: 1px solid var(--line, #d9d4c7); border-radius: 8px; color: inherit; font: inherit; padding: 8px 10px; }
fieldset { border: 0; display: flex; flex: 1 1 100%; flex-wrap: wrap; gap: 4px 14px; margin: 0; padding: 0; }
legend { font-size: 0.85rem; padding: 0; }
.pick { align-items: center; display: inline-flex; gap: 6px; min-height: 32px; }
.error { color: var(--danger, #b42318); }
</style>
