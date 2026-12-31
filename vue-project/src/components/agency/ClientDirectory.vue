<template>
  <section class="card">
    <div class="tools">
      <label class="find">
        <span class="sr-only">{{ t('clientCard.search') }}</span>
        <input v-model.trim="query" type="search" :placeholder="t('clientCard.search')" data-testid="clients-search" />
      </label>
      <label v-if="doubles" class="check"><input v-model="onlyDoubles" type="checkbox" /> {{ t('clientCard.onlyDoubles', { n: doubles }) }}</label>
    </div>
    <div class="files">
      <button v-if="mayEdit" type="button" class="btn btn-ghost btn-sm" data-testid="clients-import" @click="importing = true">{{ t('clientFiles.import') }}</button>
      <template v-if="shown.length">
        <button type="button" class="btn btn-ghost btn-sm" :disabled="exporting" data-testid="clients-export" @click="download">{{ t('clientFiles.export', { n: shown.length }) }}</button>
        <label v-if="isOwner" class="check"><input v-model="withNotes" type="checkbox" data-testid="export-notes" /> {{ t('clientFiles.withNotes') }}</label>
      </template>
    </div>
    <ClientImportDialog :open="importing" @close="importing = false" @imported="load" />
    <p v-if="error" class="error" role="alert">{{ error }}</p>
    <ul v-if="shown.length" class="lines">
      <li v-for="client in shown" :key="client.id" class="line">
        <button type="button" class="open" :data-client="client.id" @click="$emit('open', client.id)">
          <b>{{ client.name }}</b>
          <small>{{ peopleOf(client) }}</small>
          <small>{{ countsOf(client) }}</small>
        </button>
        <span class="pills">
          <span v-if="client.kind === 'COMPANY'" class="pill slate">{{ t('clientCard.kinds.COMPANY') }}</span>
          <span v-if="client.mayBeTwo" class="pill amber">{{ t('clientCard.maybeDouble') }}</span>
        </span>
      </li>
    </ul>
    <p v-else-if="loaded" class="empty-note">{{ t(clients.length ? 'clientCard.noneFound' : 'clientCard.none') }}</p>
  </section>
</template>

<script setup>
/** Everybody the agency works or worked for, who asked last first (AG-68). */
import { computed, onMounted, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import ClientImportDialog from '@/components/agency/ClientImportDialog.vue'
import { saveBlob } from '@/composables/useGuestImport'
import { clientFilesService } from '@/services/clientFiles.service'
import { crmService } from '@/services/crm.service'
import { getErrorMessage } from '@/services/apiError'
import { dayText } from '@/composables/useAdminNames'

defineProps({
  mayEdit: { type: Boolean, default: false },
  /** The internal notes leave the program only with the owner. */
  isOwner: { type: Boolean, default: false },
})
defineEmits(['open'])
const { t, locale } = useI18n()

const clients = ref([])
const loaded = ref(false)
const error = ref('')
const query = ref('')
const onlyDoubles = ref(false)
const importing = ref(false)
const exporting = ref(false)
const withNotes = ref(false)

async function load() {
  try {
    const response = await crmService.clients()
    clients.value = response?.data ?? []
    loaded.value = true
    error.value = ''
  } catch (failure) {
    error.value = getErrorMessage(failure)
  }
}
onMounted(load)
defineExpose({ load })

const doubles = computed(() => clients.value.filter((client) => client.mayBeTwo).length)
const digits = (text) => (text || '').replace(/\D/g, '')
const shown = computed(() => {
  const words = query.value.toLowerCase()
  const number = digits(words)
  return clients.value.filter((client) => {
    if (onlyDoubles.value && doubles.value && !client.mayBeTwo) return false
    const said = [client.name, ...client.contacts.flatMap((person) => [person.name, person.role, person.email])].filter(Boolean)
    return !words || said.some((one) => one.toLowerCase().includes(words))
      || (number.length > 2 && client.contacts.some((person) => digits(person.phone).includes(number)))
  })
})

/** Who is on the screen, in this order. */
async function download() {
  exporting.value = true
  error.value = ''
  try {
    const ids = shown.value.map((client) => client.id)
    saveBlob(await clientFilesService.export(ids, withNotes.value, locale.value), `${t('clientFiles.file')}.xlsx`)
  } catch (failure) {
    error.value = getErrorMessage(failure)
  } finally {
    exporting.value = false
  }
}
const peopleOf = (client) => client.contacts
  .map((person) => [person.name !== client.name && person.name, person.phone || person.email].filter(Boolean).join(' '))
  .filter(Boolean).slice(0, 3).join(' · ')
const countsOf = (client) => [
  t('clientCard.requestsCount', { n: client.requests }, client.requests),
  t('clientCard.eventsCount', { n: client.events }, client.events),
  dayText(client.lastAt, locale.value),
].join(' · ')
</script>

<style scoped src="./agency-panels.css"></style>
<style scoped>
.tools { display: flex; flex-wrap: wrap; align-items: center; gap: 10px 18px; margin-bottom: 8px; }
.find { flex: 1 1 240px; }
.find input { width: 100%; min-height: 44px; padding: 0 12px; border: 1px solid var(--line); border-radius: 10px; background: var(--card); color: inherit; font: inherit; font-size: 16px; }
.check { display: flex; align-items: center; gap: 8px; min-height: 44px; font-size: 14px; }
.check input { width: 18px; height: 18px; }
.files { display: flex; flex-wrap: wrap; align-items: center; gap: 8px 14px; margin-bottom: 8px; }
.open { flex: 1; min-width: 0; min-height: 44px; padding: 0; border: 0; background: none; color: inherit; font: inherit; text-align: left; overflow-wrap: anywhere; }
.open:hover b { text-decoration: underline; }
.pills { display: flex; flex-wrap: wrap; justify-content: flex-end; gap: 6px; }
.empty-note { margin: 10px 0 0; color: var(--ink-3); }
.error { color: var(--rose-ink); }
.sr-only { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); }
</style>
