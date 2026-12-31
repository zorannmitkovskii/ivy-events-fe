<template>
  <section class="contracts" data-testid="client-contracts">
    <h4>{{ t('contracts.title') }}</h4>
    <p v-if="error" class="err" role="alert">{{ error }}</p>
    <p v-if="papers && !papers.contracts.length" class="quiet">{{ t('contracts.none') }}</p>

    <ul v-if="rows.length">
      <li v-for="paper in rows" :key="paper.id" :class="{ annex: paper.parentId }" data-testid="contract">
        <p class="row"><b>{{ paper.title }}</b><span :class="['state', paper.status]">{{ t(`contracts.status.${paper.status}`) }}</span></p>
        <p class="quiet">{{ facts(paper) }}</p>
        <p v-if="paper.parties" class="parties">{{ paper.parties }}</p>
        <p class="acts">
          <template v-if="paper.mayDownload">
            <button v-if="paper.fileName" type="button" class="act" :disabled="busy" @click="download(paper, false)">{{ paper.fileName }}</button>
            <button v-if="paper.signedName" type="button" class="act" :disabled="busy" data-testid="contract-signed-copy" @click="download(paper, true)">{{ t('contracts.signedCopy') }}: {{ paper.signedName }}</button>
          </template>
          <span v-else-if="paper.fileName || paper.signedName" class="quiet">{{ t(paper.ownerOnly ? 'contracts.ownerOnlyNote' : 'contracts.noRight') }}</span>
        </p>
        <p v-if="mayWrite" class="acts">
          <template v-if="paper.status === 'DRAFT' || paper.status === 'SENT'">
            <label class="act file" :class="{ off: busy }">{{ t(paper.fileName ? 'contracts.replace' : 'contracts.attach') }}<input type="file" :accept="ACCEPT" :disabled="busy" data-testid="contract-file" @change="attach(paper, $event)" /></label>
            <button v-if="paper.status === 'DRAFT' && paper.fileName" type="button" class="act" :disabled="busy" data-testid="contract-sent" @click="run(() => contractsService.sent(paper.id))">{{ t('contracts.markSent') }}</button>
            <button type="button" class="act" :disabled="busy" data-testid="contract-sign" @click="startSigning(paper)">{{ t('contracts.markSigned') }}</button>
          </template>
          <template v-else-if="paper.status === 'SIGNED'">
            <button v-if="!paper.parentId" type="button" class="act" :disabled="busy" data-testid="contract-annex" @click="edit(null, paper.id)">+ {{ t('contracts.addAnnex') }}</button>
            <button type="button" class="act" :disabled="busy" @click="end(paper)">{{ t('contracts.markEnded') }}</button>
          </template>
          <button type="button" class="act" :disabled="busy" @click="edit(paper)">{{ t('common.edit') }}</button>
          <button v-if="paper.status === 'DRAFT' || paper.status === 'SENT'" type="button" class="act" :disabled="busy" @click="remove(paper)">{{ t('common.delete') }}</button>
        </p>
        <form v-if="signing?.id === paper.id" class="form" novalidate @submit.prevent="sign">
          <label><span>{{ t('contracts.signedCopy') }}</span><input type="file" :accept="ACCEPT" :disabled="busy" data-testid="signed-file" @change="signing.file = $event.target.files[0]" /></label>
          <label><span>{{ t('contracts.signedOn') }}</span><input v-model="signing.on" type="date" :max="localToday()" :disabled="busy" /></label>
          <p class="acts"><button type="submit" class="act act--main" :disabled="busy || !signing.file || !signing.on" data-testid="signed-save">{{ t('contracts.markSigned') }}</button>
            <button type="button" class="act" :disabled="busy" @click="signing = null">{{ t('common.cancel') }}</button></p>
        </form>
        <details v-if="paper.history.length"><summary>{{ t('contracts.history') }}</summary>
          <ol><li v-for="(entry, index) in paper.history" :key="index">{{ momentText(entry.at, locale) }} · {{ t(`contracts.did.${entry.what}`) }} · {{ entry.by || t('contracts.former') }}</li></ol>
        </details>
      </li>
    </ul>

    <form v-if="form" class="form boxed" novalidate @submit.prevent="save">
      <label class="wide"><span>{{ t(form.parentId ? 'contracts.annexName' : 'contracts.name') }}</span><input v-model="form.title" type="text" maxlength="200" :disabled="busy || form.locked" data-testid="contract-title" /></label>
      <label v-if="!form.id && !form.parentId && papers.offers.length" class="wide"><span>{{ t('contracts.fromOffer') }}</span>
        <select v-model="form.proposalId" :disabled="busy" data-testid="contract-offer"><option value="">{{ t('contracts.withoutOffer') }}</option>
          <option v-for="offer in papers.offers" :key="offer.id" :value="offer.id">{{ [offer.title, t('offers.version', { n: offer.version }), formatMoney(offer.total, offer.currency, locale)].filter(Boolean).join(' · ') }}</option></select>
        <small>{{ t('contracts.fromOfferHint') }}</small></label>
      <label class="wide"><span>{{ t('contracts.parties') }}</span><textarea v-model="form.parties" rows="3" maxlength="4000" :disabled="busy || form.locked"></textarea></label>
      <label><span>{{ t('contracts.endsOn') }}</span><input v-model="form.endsOn" type="date" :disabled="busy || form.locked" data-testid="contract-ends" /></label>
      <label><span>{{ t('contracts.responsible') }}</span>
        <select v-model="form.responsibleId" :disabled="busy"><option value="">{{ t('contracts.agency') }}</option><option v-for="person in people" :key="person.id" :value="person.id">{{ person.name }}</option></select></label>
      <label class="wide tick"><input v-model="form.ownerOnly" type="checkbox" :disabled="busy" />{{ t('contracts.ownerOnly') }}</label>
      <p class="acts wide"><button type="submit" class="act act--main" :disabled="busy || !form.title.trim()" data-testid="contract-save">{{ t('common.save') }}</button>
        <button type="button" class="act" :disabled="busy" @click="form = null">{{ t('common.cancel') }}</button></p>
    </form>
    <button v-else-if="mayWrite && papers" type="button" class="act" data-testid="contract-new" @click="edit(null)">+ {{ t('contracts.add') }}</button>
  </section>
</template>

<script setup>
/** Contracts and annexes on a client's card (AG-72). Only a signed copy with its day makes one signed. */
import { computed, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { dayText, momentText } from '@/composables/useAdminNames'
import { confirmDialog } from '@/composables/useConfirm'
import { saveBlob } from '@/composables/useGuestImport'
import { localToday } from '@/composables/useLeadPipeline'
import { getErrorMessage } from '@/services/apiError'
import { contractsService } from '@/services/contracts.service'
import { formatMoney } from '@/utils/agencyFormat.js'

const ACCEPT = '.pdf,.doc,.docx,.odt,.jpg,.jpeg,.png'

const props = defineProps({
  clientId: { type: String, required: true },
  /** May change clients and sees the amounts. */
  mayWrite: { type: Boolean, default: false },
  people: { type: Array, default: () => [] },
})
const { t, locale } = useI18n()

const papers = ref(null)
const error = ref('')
const busy = ref(false)
const form = ref(null)
const signing = ref(null)

/** Each contract with its annexes under it. */
const rows = computed(() => (papers.value?.contracts ?? []).filter((one) => !one.parentId)
  .flatMap((one) => [one, ...papers.value.contracts.filter((annex) => annex.parentId === one.id)]))

const facts = (paper) => [
  paper.parentId && t('contracts.annex'),
  paper.signedOn && `${t('contracts.signedOn')}: ${dayText(paper.signedOn, locale.value)}`,
  paper.endsOn && `${t('contracts.endsOn')}: ${dayText(paper.endsOn, locale.value)}`,
  `${t('contracts.responsible')}: ${paper.responsible || t('contracts.agency')}`,
].filter(Boolean).join(' · ')

watch(() => props.clientId, () => {
  papers.value = null
  form.value = null
  signing.value = null
  run(() => contractsService.of(props.clientId))
}, { immediate: true })

/** Stays open with what was typed when it is refused. */
async function run(action) {
  const client = props.clientId
  busy.value = true
  error.value = ''
  try {
    const answer = await action()
    if (client === props.clientId) papers.value = answer?.data ?? null
    return true
  } catch (failure) {
    if (client === props.clientId) error.value = getErrorMessage(failure)
    return false
  } finally {
    busy.value = false
  }
}

function edit(paper, parentId = '') {
  signing.value = null
  form.value = {
    id: paper?.id ?? '', parentId: paper?.parentId ?? parentId, proposalId: '', title: paper?.title ?? '', parties: paper?.parties ?? '',
    endsOn: paper?.endsOn ?? '', responsibleId: paper?.responsibleId ?? '', ownerOnly: paper?.ownerOnly ?? false,
    locked: paper?.status === 'SIGNED' || paper?.status === 'ENDED',
  }
}

async function save() {
  const { id, title, parties, endsOn, responsibleId, ownerOnly, parentId, proposalId } = form.value
  const details = { title: title.trim(), parties: parties.trim() || null, endsOn: endsOn || null, responsibleId: responsibleId || null, ownerOnly }
  const saved = await run(() => (id
    ? contractsService.change(id, details)
    : contractsService.create(props.clientId, { ...details, parentId: parentId || null, proposalId: proposalId || null })))
  if (saved) form.value = null
}

function attach(paper, event) {
  const file = event.target.files[0]
  event.target.value = ''
  if (file) run(() => contractsService.attach(paper.id, file))
}

function startSigning(paper) {
  form.value = null
  signing.value = { id: paper.id, file: null, on: localToday() }
}

async function sign() {
  const { id, file, on } = signing.value
  if (await run(() => contractsService.signed(id, file, on))) signing.value = null
}

async function end(paper) {
  if (await confirmDialog(t('contracts.confirmEnd', { name: paper.title }), { confirmLabel: t('contracts.markEnded') })) await run(() => contractsService.ended(paper.id))
}

async function remove(paper) {
  if (await confirmDialog(t('contracts.confirmRemove', { name: paper.title }), { danger: true })) await run(() => contractsService.remove(paper.id))
}

async function download(paper, signed) {
  await run(async () => {
    saveBlob(await contractsService.download(paper.id, signed), signed ? paper.signedName : paper.fileName)
    // The history now has one more line.
    return contractsService.of(props.clientId)
  })
}
</script>

<style scoped>
.contracts { display: grid; gap: 10px; justify-items: start; }
.contracts > * { min-width: 0; max-width: 100%; }
.contracts h4 { margin: 0; font-size: 16px; }
.contracts p { margin: 0; overflow-wrap: anywhere; }
.contracts ul, .contracts ol { width: 100%; margin: 0; padding: 0; list-style: none; }
.contracts ul { display: grid; gap: 10px; }
.contracts ul > li { display: grid; gap: 6px; padding: 12px; border: 1px solid var(--line, #ddd); border-radius: 12px; }
.contracts ul > li.annex { margin-left: 16px; }
.contracts ol { margin-top: 6px; font-size: 13.5px; }
.contracts ol li { padding: 3px 0; }
.contracts summary { display: inline-flex; align-items: center; min-height: 32px; cursor: pointer; font-size: 14px; text-decoration: underline; }
.quiet, small { color: var(--ink-3); font-size: 13.5px; }
.parties { white-space: pre-line; font-size: 14px; }
.err { color: var(--error); font-size: 14px; font-weight: 600; }
.row { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 8px; }
.state { padding: 2px 10px; border: 1px solid var(--line, #ddd); border-radius: 999px; font-size: 13px; font-weight: 600; }
.state.SIGNED { border-color: var(--ivy); color: var(--ivy); }
.acts { display: flex; flex-wrap: wrap; gap: 8px; }
.act { display: inline-flex; align-items: center; max-width: 100%; min-height: 40px; padding: 4px 16px; border: 1px solid var(--line, #ddd); border-radius: 999px; background: transparent; color: inherit; font: inherit; font-size: 14px; font-weight: 600; text-align: left; overflow-wrap: anywhere; cursor: pointer; }
.act--main { border-color: var(--brand); background: var(--brand); color: var(--on-ivy); }
.act:disabled, .file.off { opacity: 0.6; cursor: default; }
.file { position: relative; }
.file input { position: absolute; inset: 0; width: 100%; opacity: 0; cursor: pointer; }
.file:focus-within { outline: 2px solid var(--brand); outline-offset: 2px; }
.form { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 10px; width: 100%; }
.boxed { padding: 12px; border: 1px solid var(--line, #ddd); border-radius: 12px; }
.wide { grid-column: 1 / -1; }
.form label { display: grid; align-content: start; gap: 4px; font-size: 14px; }
.form label input, .form select, .form textarea { width: 100%; min-width: 0; min-height: 44px; padding: 0 12px; border: 1px solid var(--line, #ddd); border-radius: 10px; background: var(--card); color: inherit; font: inherit; font-size: 16px; }
.form textarea, .form input[type='file'] { padding: 10px 12px; }
.form .tick { display: flex; align-items: center; gap: 10px; min-height: 44px; }
.form .tick input { flex: none; width: 20px; min-height: 20px; height: 20px; }
@media (max-width: 520px) { .form { grid-template-columns: minmax(0, 1fr); } }
</style>
