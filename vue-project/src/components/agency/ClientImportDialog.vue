<template>
  <BaseModal :open="open" :title="t('clientFiles.title')" @close="close">
    <div class="import" data-testid="client-import">
      <template v-if="result">
        <p role="status" data-testid="clients-imported"><b>{{ t('clientFiles.done', { created: result.created, people: result.people }) }}</b></p>
        <p v-if="result.skipped || result.rejected" class="quiet">{{ t('clientFiles.left', { skipped: result.skipped, rejected: result.rejected }) }}</p>
      </template>

      <template v-else-if="!preview">
        <p class="quiet">{{ t('clientFiles.intro') }}</p>
        <label class="pick" :class="{ off: busy }">{{ t(busy === 'reading' ? 'guestImport.reading' : 'clientFiles.choose') }}
          <input type="file" accept=".xlsx,.csv" :disabled="!!busy" data-testid="clients-file" @change="onPick" /></label>
        <p class="quiet">{{ t('guestImport.hint') }}</p>
        <button type="button" class="link" :disabled="!!busy" @click="template">{{ t('clientFiles.template') }}</button>
      </template>

      <template v-else>
        <p class="file-name">{{ file.name }}</p>
        <GuestImportColumns :columns="preview.columns" :chosen="columns" :has-name="preview.hasName" :disabled="!!busy" :fields="FIELDS" texts="clientFiles.columns" @choose="nameColumn" />
        <template v-if="preview.hasName">
          <p data-testid="clients-summary"><b>{{ t('clientFiles.summary', { fresh: count('NEW'), known: known.length, wrong: count('ERROR') }) }}</b></p>
          <div v-if="known.length" class="all">
            <span class="quiet">{{ t('clientFiles.knownHint') }}</span>
            <button v-if="known.some((row) => row.missing)" type="button" class="link" :disabled="!!busy" data-testid="link-all" @click="linkAll">{{ t('clientFiles.linkAll') }}</button>
          </div>
          <ul>
            <li v-for="row in shown" :key="row.row" data-testid="client-row">
              <p class="head"><b>{{ row.name || t('clientFiles.row', { n: row.row }) }}</b><span :class="['state', row.status]">{{ t(`clientFiles.status.${row.status}`) }}</span></p>
              <p class="quiet">{{ t(`clientCard.kinds.${row.kind}`) }}</p>
              <p v-for="(person, index) in row.contacts" :key="index" class="person">{{ [person.name !== row.name && person.name, person.role, person.phone, person.email].filter(Boolean).join(' · ') }}</p>
              <p v-for="issue in row.issues" :key="`${issue.row}-${issue.code}`" class="err">{{ t('clientFiles.row', { n: issue.row }) }}: {{ t(`clientFiles.issues.${issue.code}`) }}</p>
              <template v-if="row.status === 'EXISTS'">
                <p>{{ t('clientFiles.sameAs', { name: row.knownName, by: row.by.map((one) => t(`clientFiles.by.${one}`)).join(', ') }) }}</p>
                <select :value="decisions[row.row] ?? 'SKIP'" :disabled="!!busy" :aria-label="t('clientFiles.whatToDo', { name: row.name })" :data-testid="`client-choice-${row.row}`" @change="decisions[row.row] = $event.target.value">
                  <option value="SKIP">{{ t(row.missing ? 'clientFiles.choice.SKIP' : 'clientFiles.choice.NOTHING') }}</option>
                  <option v-if="row.missing" value="LINK">{{ t('clientFiles.choice.LINK', { n: row.missing }, row.missing) }}</option>
                  <option value="ADD">{{ t('clientFiles.choice.ADD') }}</option>
                </select>
              </template>
            </li>
          </ul>
          <button v-if="ordered.length > shown.length" type="button" class="link" @click="limit += PAGE">{{ t('clientFiles.more', { n: ordered.length - shown.length }) }}</button>
        </template>
      </template>
      <p v-if="error" class="err" role="alert">{{ error }}</p>
    </div>
    <template #footer>
      <ButtonMain v-if="result" variant="main" @click="close">{{ t('common.close') }}</ButtonMain>
      <template v-else>
        <ButtonMain variant="outline" :disabled="busy === 'saving'" @click="preview ? reset() : close()">{{ t(preview ? 'guestImport.otherFile' : 'common.cancel') }}</ButtonMain>
        <ButtonMain v-if="preview?.hasName" variant="main" :disabled="!toWrite || !!busy" :loading="busy === 'saving'" data-testid="clients-confirm" @click="confirm">{{ t('clientFiles.confirm', { n: toWrite }, toWrite) }}</ButtonMain>
      </template>
    </template>
  </BaseModal>
</template>

<script setup>
/** Clients from a file (AG-73): what it would do is shown first, and who may be there already is asked about. */
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import GuestImportColumns from '@/components/dashboard/guests/GuestImportColumns.vue'
import ButtonMain from '@/components/generic/ButtonMain.vue'
import BaseModal from '@/components/ui/BaseModal.vue'
import { IMPORT_MAX_BYTES, saveBlob } from '@/composables/useGuestImport'
import { getErrorMessage } from '@/services/apiError'
import { clientFilesService } from '@/services/clientFiles.service'
import { holdPreview, importOwner } from '@/services/importGuard'

const FIELDS = ['CLIENT', 'KIND', 'CONTACT', 'ROLE', 'EMAIL', 'PHONE', 'NOTES']
const PAGE = 50
/** What needs a look comes first. */
const ORDER = { ERROR: 0, EXISTS: 1, NEW: 2 }

const props = defineProps({ open: { type: Boolean, default: false } })
const emit = defineEmits(['close', 'imported'])
const { t, te, locale } = useI18n()

const file = ref(null)
const preview = ref(null)
const columns = ref({})
const decisions = ref({})
const result = ref(null)
/** "" | "reading" | "saving" */
const busy = ref('')
const error = ref('')
const limit = ref(PAGE)
/** Who read the preview: another account or agency must not confirm it (AST-01). */
let reader = ''

const rows = computed(() => preview.value?.rows ?? [])
const ordered = computed(() => [...rows.value].sort((a, b) => ORDER[a.status] - ORDER[b.status] || a.row - b.row))
const shown = computed(() => ordered.value.slice(0, limit.value))
const known = computed(() => rows.value.filter((row) => row.status === 'EXISTS'))
const count = (status) => rows.value.filter((row) => row.status === status).length
const toWrite = computed(() => count('NEW') + known.value.filter((row) => (decisions.value[row.row] ?? 'SKIP') !== 'SKIP').length)

watch(() => props.open, (open) => { if (open) reset() })

function reset() {
  file.value = preview.value = result.value = null
  columns.value = {}
  decisions.value = {}
  busy.value = error.value = ''
  limit.value = PAGE
  holdPreview(null)
}
onBeforeUnmount(() => holdPreview(null))

/** Nothing of the old preview stays on the screen of the new account. */
function otherAgency() {
  reset()
  error.value = t('clientFiles.errors.CONTEXT_CHANGED')
}

function close() {
  // The server finishes what it started; closing now would hide the outcome.
  if (busy.value !== 'saving') emit('close')
}

function why(failure) {
  const text = `clientFiles.errors.${failure?.validationErrors?.file}`
  return te(text) ? t(text) : getErrorMessage(failure)
}

function onPick(event) {
  const [picked] = event.target.files
  event.target.value = ''
  if (!picked) return
  if (!/\.(xlsx|csv)$/i.test(picked.name)) error.value = t('clientFiles.errors.TYPE_UNSUPPORTED')
  else if (picked.size > IMPORT_MAX_BYTES) error.value = t('clientFiles.errors.TOO_LARGE')
  else read(picked, {})
}

async function read(picked, named) {
  busy.value = 'reading'
  error.value = ''
  try {
    const response = await clientFilesService.preview(picked, locale.value, named)
    file.value = picked
    columns.value = named
    decisions.value = {}
    preview.value = response?.data ?? null
    reader = importOwner()
    holdPreview(reader)
  } catch (failure) {
    error.value = why(failure)
  } finally {
    busy.value = ''
  }
}

/** "" leaves the column out. */
function nameColumn(index, field) {
  const { [index]: before, ...others } = columns.value
  if (before !== field) read(file.value, field ? { ...others, [index]: field } : others)
}

function linkAll() {
  known.value.filter((row) => row.missing).forEach((row) => { decisions.value[row.row] = 'LINK' })
}

async function confirm() {
  if (importOwner() !== reader) return otherAgency()
  busy.value = 'saving'
  error.value = ''
  try {
    const response = await clientFilesService.confirm(file.value, locale.value, columns.value, decisions.value, preview.value.context)
    result.value = response?.data ?? null
    holdPreview(null)
    emit('imported')
  } catch (failure) {
    if (failure?.errorCode === 'CONFLICT_IMPORT_CHANGED') return otherAgency()
    error.value = why(failure)
  } finally {
    busy.value = ''
  }
}

async function template() {
  error.value = ''
  try {
    saveBlob(await clientFilesService.template(locale.value), `${t('clientFiles.templateFile')}.xlsx`)
  } catch (failure) {
    error.value = getErrorMessage(failure)
  }
}
</script>

<style scoped>
.import { display: grid; grid-template-columns: minmax(0, 1fr); gap: 12px; }
.import p { margin: 0; overflow-wrap: anywhere; }
.import ul { display: grid; gap: 10px; margin: 0; padding: 0; list-style: none; }
.import li { display: grid; gap: 4px; padding: 12px; border: 1px solid var(--line); border-radius: 12px; }
.head { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 8px; }
.state { padding: 2px 10px; border: 1px solid var(--line); border-radius: 999px; font-size: 13px; font-weight: 600; }
.state.ERROR { border-color: var(--error); color: var(--error); }
.quiet { color: var(--ink-3); font-size: 14px; }
.person { font-size: 14px; }
.file-name { font-weight: 600; }
.all { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 4px 14px; }
.err { color: var(--error); font-size: 14px; font-weight: 600; }
.pick { position: relative; display: grid; place-items: center; min-height: 96px; padding: 16px; border: 2px dashed var(--line); border-radius: 14px; font-weight: 700; text-align: center; }
.pick input { position: absolute; inset: 0; width: 100%; height: 100%; opacity: 0; cursor: pointer; }
.pick:focus-within { outline: 3px solid var(--brand-strong); outline-offset: 2px; }
.pick.off { opacity: 0.6; }
.link { justify-self: start; min-height: 40px; padding: 0; border: 0; background: none; color: var(--brand-strong); font: inherit; font-weight: 600; text-align: left; text-decoration: underline; cursor: pointer; }
.import select { width: 100%; min-height: 44px; padding: 0 10px; border: 1px solid var(--line); border-radius: 10px; background: var(--card); color: inherit; font: inherit; font-size: 16px; }
</style>
