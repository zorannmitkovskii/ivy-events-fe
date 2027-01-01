<template>
  <section v-if="open || rows.length" class="job-card" aria-labelledby="job-day" data-testid="job-day">
    <h2 id="job-day">{{ t('jobDay.title') }}</h2>
    <div v-if="open" class="presses">
      <button v-for="kind in ['ARRIVED', 'STARTED', 'DONE']" :key="kind" type="button" class="big" :class="{ on: has(kind) }" :disabled="has(kind)" :data-testid="`mark-${kind}`" @click="press({ kind })">{{ has(kind) ? '✓ ' : '' }}{{ t(`jobDay.kind.${kind}`) }}</button>
      <button type="button" class="big" data-testid="mark-LATE" @click="start('LATE')">{{ t('jobDay.kind.LATE') }}</button>
      <button type="button" class="big problem" data-testid="mark-PROBLEM" @click="start('PROBLEM')">{{ t('jobDay.kind.PROBLEM') }}</button>
    </div>
    <label v-if="open" class="share"><input v-model="share" type="checkbox" data-testid="mark-share" /> {{ t(agency ? 'jobDay.shareAgency' : 'jobDay.shareClient') }}</label>

    <form v-if="writing" class="fields" @submit.prevent="send">
      <label v-if="writing === 'LATE'">{{ t('jobDay.minutes') }}<input v-model.number="minutes" type="number" inputmode="numeric" min="1" max="1440" required data-testid="mark-minutes" /></label>
      <label>{{ t(writing === 'LATE' ? 'jobDay.why' : 'jobDay.what') }}<textarea v-model.trim="note" rows="2" maxlength="500" :required="writing === 'PROBLEM'" data-testid="mark-note"></textarea></label>
      <div class="tools">
        <button type="button" class="btn btn-ghost" @click="writing = ''">{{ t('common.cancel') }}</button>
        <button type="submit" class="btn btn-primary" data-testid="mark-send">{{ t('jobDay.write') }}</button>
      </div>
    </form>

    <div v-if="unsent.length" class="changed" role="status" data-testid="marks-unsent">
      <p>{{ t('jobDay.unsent', { n: unsent.length }) }}</p>
      <button type="button" class="btn btn-ghost btn-sm" :disabled="sending" @click="flush">{{ t('jobDay.sendNow') }}</button>
    </div>
    <p v-if="error" class="error" role="alert">{{ error }}</p>

    <ul v-if="rows.length" class="marks">
      <li v-for="mark in rows" :key="mark.id" data-testid="job-mark">
        <div>
          <b>{{ t(`jobDay.kind.${mark.kind}`) }}{{ mark.minutes ? `, ${t('jobDay.min', { n: mark.minutes })}` : '' }}</b> · {{ momentText(mark.at, locale) }}
          <p v-if="mark.note" class="words">{{ mark.note }}</p>
          <small>{{ [mark.waiting ? t('jobDay.waiting') : mark.by, mark.shared && t('jobDay.shared'), mark.solvedAt && t('jobDay.solved')].filter(Boolean).join(' · ') }}</small>
        </div>
        <div v-if="open && mark.mine && !mark.waiting" class="tools">
          <button v-if="mark.kind === 'PROBLEM'" type="button" class="btn btn-ghost btn-sm" @click="change(mark, { solved: !mark.solvedAt })">{{ t(mark.solvedAt ? 'jobDay.notSolved' : 'jobDay.solve') }}</button>
          <button type="button" class="btn btn-ghost btn-sm" @click="change(mark, { shared: !mark.shared })">{{ t(mark.shared ? 'jobDay.hide' : 'jobDay.show') }}</button>
          <button type="button" class="btn btn-ghost btn-sm" @click="remove(mark)">{{ t('jobDay.undo') }}</button>
        </div>
      </li>
    </ul>
  </section>
</template>

<script setup>
/** The day itself, for a thumb on a phone: a press is kept on it until the server has it (VD-54). */
import { computed, onMounted, onUnmounted, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { momentText } from '@/composables/useAdminNames'
import { useUnsentMarks } from '@/composables/useUnsentMarks'
import { confirmDialog } from '@/composables/useConfirm'
import { getErrorMessage } from '@/services/apiError'
import { vendorJobsService } from '@/services/vendorJobs.service'

const props = defineProps({
  bookingId: { type: String, required: true },
  open: { type: Boolean, default: true },
  agency: { type: Boolean, default: false },
})

const { t, locale } = useI18n()
const { unsent, add, drop } = useUnsentMarks(props.bookingId)
const marks = ref([])
const share = ref(false)
const writing = ref('')
const minutes = ref(null)
const note = ref('')
const sending = ref(false)
const error = ref('')

const rows = computed(() => [...marks.value, ...unsent.value.filter((mine) => !marks.value.some((one) => one.id === mine.id)).map((one) => ({ ...one, waiting: true, mine: true }))]
  .sort((a, b) => new Date(b.at) - new Date(a.at)))
const has = (kind) => rows.value.some((one) => one.kind === kind)

onMounted(async () => {
  window.addEventListener('online', flush)
  try {
    marks.value = await vendorJobsService.marks(props.bookingId)
  } catch (failure) {
    error.value = getErrorMessage(failure)
  }
  flush()
})
onUnmounted(() => window.removeEventListener('online', flush))

const uuid = () => crypto.randomUUID?.() ?? '10000000-1000-4000-8000-100000000000'.replace(/[018]/g, (c) => (c ^ (crypto.getRandomValues(new Uint8Array(1))[0] & (15 >> (c / 4)))).toString(16))

function press(what) {
  error.value = ''
  const kept = add({ id: uuid(), at: new Date().toISOString(), minutes: null, note: null, resourceId: null, shared: share.value, ...what })
  if (!kept) error.value = t('jobDay.notKept')
  return flush()
}

function start(kind) {
  minutes.value = null
  note.value = ''
  writing.value = kind
}

function send() {
  const kind = writing.value
  writing.value = ''
  return press({ kind, minutes: kind === 'LATE' ? minutes.value : null, note: note.value || null })
}

/** In the order they were pressed. Without a connection they wait; one the server refuses does not hold back the rest. */
async function flush() {
  if (sending.value) return
  sending.value = true
  try {
    while (unsent.value.length) {
      const mark = unsent.value[0]
      try {
        marks.value = await vendorJobsService.mark(props.bookingId, mark)
      } catch (failure) {
        if (!failure.status || failure.status >= 500 || failure.status === 401 || failure.status === 429) return
        error.value = `${t(`jobDay.kind.${mark.kind}`)}: ${getErrorMessage(failure)}`
      }
      drop(mark.id)
    }
  } finally {
    sending.value = false
  }
}

async function run(action) {
  error.value = ''
  try {
    marks.value = await action()
  } catch (failure) {
    error.value = getErrorMessage(failure)
  }
}
const change = (mark, what) => run(() => vendorJobsService.changeMark(props.bookingId, mark.id, { shared: mark.shared, solved: !!mark.solvedAt, ...what }))

async function remove(mark) {
  if (await confirmDialog(t('jobDay.undoSure', { what: t(`jobDay.kind.${mark.kind}`) }))) await run(() => vendorJobsService.removeMark(props.bookingId, mark.id))
}
</script>

<style scoped src="./job.css"></style>
<style scoped>
.presses { display: grid; gap: 10px; grid-template-columns: repeat(auto-fit, minmax(140px, 1fr)); }
.big { min-height: 64px; padding: 10px; border: 1px solid var(--line); border-radius: 12px; background: var(--card); color: var(--ink); font: inherit; font-size: 17px; font-weight: 600; cursor: pointer; }
.big.on { border-color: var(--ivy); background: var(--ivy); color: var(--on-ivy, #fff); cursor: default; }
.big.problem { border-color: var(--rose-ink); color: var(--rose-ink); }
.big:focus-visible { outline: 3px solid var(--ivy); outline-offset: 2px; }
.share { display: flex; align-items: center; gap: 10px; min-height: 44px; }
.share input { width: 22px; height: 22px; }
.changed { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 8px; }
.marks { margin: 0; padding: 0; list-style: none; }
.marks li { display: flex; flex-wrap: wrap; justify-content: space-between; gap: 8px; padding: 10px 0; border-top: 1px solid var(--line); }
.marks li > div:first-child { flex: 1 1 220px; min-width: 0; overflow-wrap: anywhere; }
small { color: var(--ink-3); }
</style>
