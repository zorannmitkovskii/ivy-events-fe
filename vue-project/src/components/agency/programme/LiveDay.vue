<template>
  <div data-testid="live-day">
    <p v-if="problem" class="err" role="alert">{{ problem }}</p>
    <p v-if="!day && !problem" class="muted">{{ t('common.loading') }}</p>
    <p v-if="day && !day.lines.length" class="muted">{{ t('dayProgramme.empty') }}</p>

    <section v-if="day?.shift && !dismissed" class="shift" role="status" data-testid="live-shift">
      <b>{{ t('liveDay.shiftTitle', { n: day.shift.minutes }) }}</b>
      <p>{{ t('liveDay.shiftHint') }}</p>
      <ul>
        <li v-for="one in day.shift.lines" :key="one.id">{{ nameOf(lineOf(one.id)) }}: <s>{{ one.was }}</s> → <b>{{ one.startsAt }}</b></li>
      </ul>
      <div class="acts">
        <button type="button" class="go" :disabled="busy" data-testid="shift-confirm" @click="run(() => programmeLiveService.move(eventId, day.shift.lineId, day.shift.lines))">{{ t('liveDay.shiftConfirm') }}</button>
        <button type="button" :disabled="busy" data-testid="shift-dismiss" @click="dismissed = true">{{ t('liveDay.shiftDismiss') }}</button>
      </div>
    </section>

    <ol v-if="day?.lines.length" class="day">
      <li v-for="one in day.lines" :key="one.line.id" :class="one.state.toLowerCase()" data-testid="live-line">
        <div class="hour">
          <strong>{{ timeOf(one.line) }}</strong>
          <s v-if="one.plannedStart !== one.line.startsAt">{{ one.plannedStart }}</s>
        </div>
        <div class="about">
          <b>{{ nameOf(one.line) }}</b>
          <small>
            <span class="state">{{ t(`liveDay.state.${one.state}`) }}</span>
            <template v-if="one.startedAt"> · {{ t('liveDay.began', { at: hour(one.startedAt) }) }}</template>
            <template v-if="one.finishedAt"> · {{ t('liveDay.ended', { at: hour(one.finishedAt) }) }}</template>
            <template v-if="one.pausedMinutes"> · {{ t('liveDay.paused', { n: one.pausedMinutes }) }}</template>
          </small>
          <small v-if="one.late && one.state !== 'DONE'" class="late">{{ t('liveDay.late', { n: one.late }) }}</small>
          <small v-if="one.line.responsible || one.line.contactPhone">{{ one.line.responsible }} <a v-if="one.line.contactPhone" :href="callLink(one.line.contactPhone)">{{ one.line.contactPhone }}</a></small>
        </div>
        <div class="acts">
          <button v-for="(action, i) in ACTIONS[one.state]" :key="action" type="button" :class="{ go: i === 0 && one.state !== 'DONE' }" :disabled="busy" :aria-label="`${t(`liveDay.act.${action}`)}: ${nameOf(one.line)}`" :data-testid="`live-${action}`" @click="act(one, action)">{{ t(`liveDay.act.${action}`) }}</button>
          <button v-if="one.state === 'WAITING'" type="button" :disabled="busy" :aria-pressed="one.locked" :aria-label="`${t('liveDay.lock')}: ${nameOf(one.line)}`" data-testid="live-lock" @click="run(() => programmeLiveService.lock(eventId, one.line.id, !one.locked))">{{ t(one.locked ? 'liveDay.locked' : 'liveDay.lock') }}</button>
        </div>
      </li>
    </ol>

    <DayIncidents :event-id="eventId" />
  </div>
</template>

<script setup>
/**
 * Running the day (AG-104): what is on now, how late, and what the rest of the
 * day becomes. Nobody's time moves before somebody has seen it and said yes.
 */
import { onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { confirmDialog } from '@/composables/useConfirm'
import { getErrorMessage } from '@/services/apiError'
import { programmeLiveService } from '@/services/programmeLive.service'
import { callLink } from '@/utils/callLink'
import DayIncidents from './DayIncidents.vue'
import { useLineText } from './useLineText'

const EVERY = 30_000
const ACTIONS = { WAITING: ['START'], RUNNING: ['FINISH', 'PAUSE', 'CANCEL'], PAUSED: ['RESUME', 'FINISH', 'CANCEL'], DONE: ['REOPEN'] }

const props = defineProps({ eventId: { type: String, required: true } })
const emit = defineEmits(['moved'])
const { t, locale } = useI18n()
const { nameOf, timeOf } = useLineText()

const day = ref(null)
const busy = ref(false)
const problem = ref('')
const dismissed = ref(false)
let timer = 0
let asked = 0

const lineOf = (id) => day.value.lines.find((one) => one.line.id === id)?.line ?? {}
const hour = (at) => new Date(at).toLocaleTimeString(locale.value, { hour: '2-digit', minute: '2-digit', hour12: false })

watch(() => day.value?.shift?.lineId, () => { dismissed.value = false })

onMounted(() => {
  load()
  timer = setInterval(() => { if (!document.hidden && !busy.value) load() }, EVERY)
})
onBeforeUnmount(() => clearInterval(timer))

/** An answer that was overtaken by a later one is not shown. */
async function load() {
  const mine = ++asked
  try {
    const now = await programmeLiveService.now(props.eventId)
    if (mine !== asked) return
    day.value = now
    problem.value = ''
  } catch (error) {
    if (mine === asked) problem.value = getErrorMessage(error)
  }
}

async function run(what) {
  busy.value = true
  const mine = ++asked
  try {
    const now = await what()
    problem.value = ''
    if (mine === asked) day.value = now
    emit('moved')
  } catch (error) {
    await load()
    problem.value = error?.errorCode === 'CONFLICT_PROGRAMME_CHANGED' ? t('liveDay.changedMeanwhile') : getErrorMessage(error)
  } finally {
    busy.value = false
  }
}

async function act(one, action) {
  if (action === 'CANCEL' && !(await confirmDialog(t('liveDay.cancelConfirm', { name: nameOf(one.line) }), { danger: true }))) return
  await run(() => programmeLiveService.act(props.eventId, one.line.id, action, one.state))
}
</script>

<style scoped>
.err { color: var(--rose-ink); font-weight: 600; }
.muted, small { color: var(--ink-3); font-size: 14px; }
small { display: block; margin-top: 3px; }
.shift { margin-bottom: 14px; padding: 14px 18px; border: 1px solid var(--gold); border-radius: 12px; background: var(--card); }
.shift p, .shift ul { margin: 6px 0; }
.shift ul { padding-left: 18px; }
.day { margin: 0; padding: 0; border: 1px solid var(--line); border-radius: 12px; background: var(--card); list-style: none; overflow: hidden; }
.day li { display: flex; flex-wrap: wrap; align-items: flex-start; gap: 10px 16px; padding: 14px 18px; border-top: 1px solid var(--line); }
.day li:first-child { border-top: 0; }
.day li.running, .day li.paused { box-shadow: inset 4px 0 var(--ivy); background: var(--mist-2); }
.day li.done .hour, .day li.done .about > b { color: var(--ink-3); }
.hour { flex: 0 0 104px; font-variant-numeric: tabular-nums; }
.hour s { display: block; color: var(--ink-3); font-size: 13px; }
.about { flex: 1 1 200px; min-width: 0; overflow-wrap: anywhere; }
.state { font-weight: 600; }
.late { color: var(--rose-ink); font-weight: 600; }
.acts { display: flex; flex-wrap: wrap; gap: 8px; }
.acts button { min-height: 44px; padding: 0 16px; border: 1px solid var(--line); border-radius: 9px; background: var(--card); color: var(--ink); font: inherit; font-size: 14px; }
.acts button.go { border-color: var(--ivy); background: var(--ivy); color: var(--on-ivy, #fff); font-weight: 600; }
.acts button[aria-pressed='true'] { border-color: var(--ivy); font-weight: 600; }
.acts button:disabled { opacity: 0.6; }
@media (max-width: 600px) { .hour { flex: 1 0 100%; display: flex; gap: 8px; } .acts { width: 100%; } .acts button { flex: 1 1 auto; } }
</style>
