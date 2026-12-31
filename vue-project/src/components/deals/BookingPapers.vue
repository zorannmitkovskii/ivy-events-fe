<template>
  <section v-if="side === 'vendor' || papers.length" class="papers" data-testid="booking-papers">
    <h4>{{ t('contracts.title') }}</h4>
    <p v-if="error" class="papers__error" role="alert">{{ error }}</p>
    <ul v-if="rows.length">
      <li v-for="paper in rows" :key="paper.id" :class="{ annex: paper.parentId }" data-testid="booking-paper">
        <p class="papers__head"><b>{{ paper.title }}</b><span class="papers__state" :class="paper.status">{{ t(`contracts.status.${paper.status}`) }}</span></p>
        <p class="papers__quiet">{{ facts(paper) }}</p>
        <p v-if="paper.endedNote" class="papers__quiet">{{ paper.endedNote }}</p>
        <div v-if="paper.mayDownload" class="papers__acts">
          <button v-if="paper.fileName" type="button" class="deal-btn" :disabled="busy" data-testid="paper-file" @click="download(paper, false)">{{ paper.fileName }}</button>
          <button v-if="paper.signedName" type="button" class="deal-btn" :disabled="busy" @click="download(paper, true)">{{ t('contracts.signedCopy') }}: {{ paper.signedName }}</button>
        </div>
        <p v-else class="papers__quiet">{{ t('contracts.ownerOnlyNote') }}</p>

        <div v-if="side === 'vendor' && paper.mayDownload && !asking" class="papers__acts">
          <template v-if="open(paper)">
            <label class="deal-btn papers__file" :class="{ off: busy }">{{ t(paper.fileName ? 'contracts.replace' : 'contracts.attach') }}<input type="file" :accept="ACCEPT" :disabled="busy" data-testid="paper-attach" @change="attach(paper, $event)" /></label>
            <button v-if="paper.status === 'DRAFT' && paper.fileName" type="button" class="deal-btn deal-btn--main" :disabled="busy" data-testid="paper-send" @click="run(() => bookingPapersService.send(paper.id))">{{ t('bookingPapers.show') }}</button>
            <button type="button" class="deal-btn" :disabled="busy" data-testid="paper-sign" @click="ask('sign', paper)">{{ t('contracts.markSigned') }}</button>
            <button type="button" class="deal-btn deal-btn--quiet" :disabled="busy" @click="remove(paper)">{{ t('common.delete') }}</button>
          </template>
          <template v-else-if="paper.status === 'SIGNED'">
            <button v-if="!paper.parentId" type="button" class="deal-btn" :disabled="busy" data-testid="paper-annex" @click="ask('add', paper)">+ {{ t('contracts.addAnnex') }}</button>
            <button type="button" class="deal-btn deal-btn--quiet" :disabled="busy" @click="ask('end', paper)">{{ t('contracts.markEnded') }}</button>
          </template>
        </div>

        <form v-if="asking && asking.what !== 'add' && asking.id === paper.id" class="papers__form" @submit.prevent="answer">
          <template v-if="asking.what === 'sign'">
            <p class="papers__quiet">{{ t('bookingPapers.signHint') }}</p>
            <label>{{ t('contracts.signedCopy') }}<input type="file" :accept="ACCEPT" required data-testid="paper-signed-file" @change="asking.file = $event.target.files[0]" /></label>
            <label>{{ t('contracts.signedOn') }}<input v-model="asking.on" type="date" :max="localToday()" required /></label>
          </template>
          <label>{{ t(asking.what === 'sign' ? 'bookingPapers.proof' : 'bookingPapers.why') }}<input v-model.trim="asking.note" maxlength="500" :required="asking.what === 'end'" data-testid="paper-note" /></label>
          <div class="papers__acts">
            <button type="submit" class="deal-btn deal-btn--main" :disabled="busy || (asking.what === 'sign' && !asking.file)" data-testid="paper-answer">{{ t(asking.what === 'sign' ? 'contracts.markSigned' : 'contracts.markEnded') }}</button>
            <button type="button" class="deal-btn" @click="asking = null">{{ t('common.cancel') }}</button>
          </div>
        </form>

        <details v-if="paper.history.length"><summary>{{ t('contracts.history') }}</summary>
          <ol><li v-for="(entry, index) in paper.history" :key="index">{{ momentText(entry.at, locale) }} · {{ t(`contracts.did.${entry.what}`) }} · {{ t(`bookingPapers.by.${entry.side}`) }}</li></ol>
        </details>
      </li>
    </ul>

    <form v-if="asking?.what === 'add'" class="papers__form" @submit.prevent="answer">
      <label>{{ t(asking.id ? 'contracts.annexName' : 'contracts.name') }}<input v-model.trim="asking.title" maxlength="200" required data-testid="paper-title" /></label>
      <label v-if="ownerOf('VENDOR')" class="papers__tick"><input v-model="asking.ownerOnly" type="checkbox" />{{ t('contracts.ownerOnly') }}</label>
      <div class="papers__acts">
        <button type="submit" class="deal-btn deal-btn--main" :disabled="busy" data-testid="paper-save">{{ t('common.save') }}</button>
        <button type="button" class="deal-btn" @click="asking = null">{{ t('common.cancel') }}</button>
      </div>
    </form>
    <button v-else-if="side === 'vendor' && loaded && !asking" type="button" class="deal-btn" data-testid="paper-new" @click="ask('add')">+ {{ t('contracts.add') }}</button>
  </section>
</template>

<script setup>
/** The contracts of one booking for either side of it (VD-43). Opening one signs nothing; only a signed copy does. */
import { computed, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { dayText, momentText } from '@/composables/useAdminNames'
import { confirmDialog } from '@/composables/useConfirm'
import { saveBlob } from '@/composables/useGuestImport'
import { localToday } from '@/composables/useLeadPipeline'
import { usePrivileges } from '@/composables/usePrivileges'
import { getErrorMessage } from '@/services/apiError'
import { bookingPapersService } from '@/services/bookingPapers.service'

const ACCEPT = '.pdf,.doc,.docx,.odt,.jpg,.jpeg,.png'

const props = defineProps({ bookingId: { type: String, required: true }, side: { type: String, required: true } })

const { t, locale } = useI18n()
const { ownerOf } = usePrivileges()
const papers = ref([])
const loaded = ref(false)
const busy = ref(false)
const error = ref('')
/** What is being typed: `{ what: 'add' | 'sign' | 'end', id, … }` */
const asking = ref(null)

/** Each contract with its annexes under it. */
const rows = computed(() => papers.value.filter((one) => !one.parentId)
  .flatMap((one) => [one, ...papers.value.filter((annex) => annex.parentId === one.id)]))
const open = (paper) => paper.status === 'DRAFT' || paper.status === 'SENT'

const facts = (paper) => [
  paper.parentId && t('contracts.annex'),
  paper.quoteVersion && t('bookingPapers.forVersion', { n: paper.quoteVersion }),
  paper.signedOn && `${t('contracts.signedOn')}: ${dayText(paper.signedOn, locale.value)}`,
  paper.proofNote,
  paper.ownerOnly && t('bookingPapers.ownerOnly'),
].filter(Boolean).join(' · ')

watch(() => props.bookingId, () => {
  papers.value = []
  loaded.value = false
  asking.value = null
  run(() => bookingPapersService.of(props.bookingId))
}, { immediate: true })

/** What was typed stays when it is refused. */
async function run(action) {
  const booking = props.bookingId
  busy.value = true
  error.value = ''
  try {
    const answered = await action()
    if (booking !== props.bookingId) return false
    papers.value = Array.isArray(answered?.data) ? answered.data : []
    loaded.value = true
    return true
  } catch (failure) {
    if (booking === props.bookingId) error.value = getErrorMessage(failure)
    return false
  } finally {
    busy.value = false
  }
}

function ask(what, paper = null) {
  asking.value = { what, id: paper?.id ?? null, title: '', ownerOnly: paper?.ownerOnly ?? false, file: null, on: localToday(), note: '' }
}

async function answer() {
  const { what, id, title, ownerOnly, file, on, note } = asking.value
  const done = await run(() => ({
    add: () => bookingPapersService.create(props.bookingId, { title, parentId: id, ownerOnly }),
    sign: () => bookingPapersService.sign(id, file, on, note),
    end: () => bookingPapersService.end(id, note),
  })[what]())
  if (done) asking.value = null
}

function attach(paper, event) {
  const file = event.target.files[0]
  event.target.value = ''
  if (file) run(() => bookingPapersService.attach(paper.id, file))
}

async function remove(paper) {
  if (await confirmDialog(t('contracts.confirmRemove', { name: paper.title }), { danger: true })) await run(() => bookingPapersService.remove(paper.id))
}

const download = (paper, signed) => run(async () => {
  saveBlob(await bookingPapersService.download(paper.id, signed), signed ? paper.signedName : paper.fileName)
  // The history now has one more line.
  return bookingPapersService.of(props.bookingId)
})
</script>

<style scoped src="./deals.css"></style>
<style scoped>
.papers { display: grid; gap: 10px; justify-items: start; padding-top: 10px; border-top: 1px solid var(--line); }
.papers h4, .papers p { margin: 0; overflow-wrap: anywhere; }
.papers h4 { font-size: 15px; }
.papers ul, .papers ol { display: grid; gap: 10px; width: 100%; margin: 0; padding: 0; list-style: none; }
.papers ul > li { display: grid; gap: 6px; padding: 12px; border: 1px solid var(--line); border-radius: 10px; }
.papers ul > li.annex { margin-left: 16px; }
.papers ol { gap: 4px; font-size: 13.5px; }
.papers summary { display: inline-flex; align-items: center; min-height: 44px; cursor: pointer; font-size: 14px; }
.papers__head { display: flex; flex-wrap: wrap; justify-content: space-between; gap: 8px; }
.papers__state { padding: 2px 10px; border: 1px solid var(--line); border-radius: 999px; font-size: 13px; }
.papers__state.SIGNED { border-color: var(--ivy); color: var(--ivy); }
.papers__quiet { color: var(--ink-2); font-size: 14px; }
.papers__quiet:empty { display: none; }
.papers__acts { display: flex; flex-wrap: wrap; gap: 8px; }
.papers__file { position: relative; display: inline-flex; align-items: center; }
.papers__file.off { opacity: 0.6; }
.papers__file:focus-within { outline: 2px solid var(--ivy); outline-offset: 2px; }
.papers__file input { position: absolute; inset: 0; width: 100%; opacity: 0; cursor: pointer; }
.papers__form { display: grid; gap: 10px; width: 100%; }
.papers__form label { display: grid; gap: 4px; font-size: 14px; }
.papers__form input { box-sizing: border-box; width: 100%; min-height: 44px; padding: 8px 10px; border: 1px solid var(--line); border-radius: 8px; background: var(--card); color: var(--ink); font: inherit; }
.papers__form .papers__tick { display: flex; flex-direction: row; align-items: center; gap: 10px; min-height: 44px; }
.papers__form .papers__tick input { flex: none; width: 18px; min-height: 18px; }
.papers .papers__error { color: #a4312a; font-size: 14px; }
</style>
