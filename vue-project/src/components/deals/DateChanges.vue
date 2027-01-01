<template>
  <div v-if="changes.length || canAsk" class="dates">
    <div v-if="open" class="dates__open" data-testid="date-change-open">
      <p><b>{{ t(mine ? 'deals.change.youAsk' : 'deals.change.theyAsk') }}</b></p>
      <dl>
        <template v-if="moved(open)"><dt>{{ t('deals.change.term') }}</dt><dd><s>{{ termText(open.wasStartsAt, open.wasEndsAt, locale) }}</s> → <b>{{ termText(open.startsAt, open.endsAt, locale) }}</b></dd></template>
        <template v-if="open.place"><dt>{{ t('deals.change.place') }}</dt><dd><s v-if="open.wasPlace">{{ open.wasPlace }}</s> → <b>{{ open.place }}</b></dd></template>
        <template v-if="open.scope"><dt>{{ t('deals.change.scope') }}</dt><dd><b>{{ open.scope }}</b></dd></template>
      </dl>
      <p v-if="open.note">{{ open.note }}</p>
      <p v-if="overdue" data-testid="change-overdue">{{ t('deals.change.overdue') }}</p>
      <p v-else>{{ open.answerBy ? t('deals.change.until', { when: momentText(open.answerBy, locale) }) : t('deals.change.stands') }}</p>
      <div class="dates__actions">
        <button v-if="!mine && !overdue" type="button" class="deal-btn deal-btn--main" :disabled="busy" data-testid="date-accept" @click="$emit('answer', true)">{{ t('deals.change.accept') }}</button>
        <button type="button" class="deal-btn deal-btn--quiet" :disabled="busy" data-testid="date-decline" @click="$emit('answer', false)">{{ t(mine ? 'deals.dates.withdraw' : 'deals.change.decline') }}</button>
      </div>
    </div>
    <template v-if="canAsk && (!open || (overdue && mine))">
      <button v-if="!writing" type="button" class="deal-btn" data-testid="date-ask" @click="start">{{ t('deals.change.ask') }}</button>
      <form v-else novalidate @submit.prevent="send">
        <p>{{ t('deals.change.hint') }}</p>
        <label><span>{{ t('deals.form.startsAt') }}</span><input v-model="startsAt" type="datetime-local" data-testid="date-starts"></label>
        <label><span>{{ t('deals.form.endsAt') }}</span><input v-model="endsAt" type="datetime-local" :min="startsAt" data-testid="date-ends"></label>
        <label><span>{{ t('deals.change.newPlace') }}</span><input v-model.trim="place" maxlength="300" data-testid="change-place"></label>
        <label><span>{{ t('deals.change.newScope') }}</span><textarea v-model.trim="scope" rows="2" maxlength="1000" data-testid="change-scope"></textarea></label>
        <label><span>{{ t('deals.change.answerBy') }}</span><input v-model="answerBy" type="datetime-local" :max="toLocalInput(term.startsAt)" data-testid="change-answer-by"></label>
        <label><span>{{ t('deals.dates.note') }}</span><textarea v-model.trim="note" rows="2" maxlength="1000"></textarea></label>
        <div class="dates__actions">
          <button type="button" class="deal-btn" @click="writing = false">{{ t('common.cancel') }}</button>
          <button type="submit" class="deal-btn deal-btn--main" :disabled="busy || !startsAt || endsAt <= startsAt || !different" data-testid="date-send">{{ t('deals.dates.send') }}</button>
        </div>
      </form>
    </template>
    <ul v-if="past.length">
      <li v-for="change in past" :key="change.id">{{ [moved(change) && termText(change.startsAt, change.endsAt, locale), change.place, change.scope].filter(Boolean).join(' · ') || termText(change.startsAt, change.endsAt, locale) }}: {{ t(`deals.dates.status.${change.status}`) }}<template v-if="change.decisionNote"> ({{ change.decisionNote }})</template></li>
    </ul>
  </div>
</template>

<script setup>
/** Another date, place or work suggested for an agreed booking, beside what stands now, and the answer to it (VD-23, VD-55). */
import { computed, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { momentText } from '@/composables/useAdminNames'
import { fromLocalInput, toLocalInput } from '@/utils/localMoment'
import { termText } from '@/utils/termText'

const props = defineProps({
  changes: { type: Array, default: () => [] },
  side: { type: String, required: true, validator: (side) => ['client', 'vendor'].includes(side) },
  term: { type: Object, required: true },
  /** Whether this side may suggest one; a client on a link only answers. */
  canAsk: { type: Boolean, default: false },
  busy: { type: Boolean, default: false },
})
const emit = defineEmits(['ask', 'answer'])

const { t, locale } = useI18n()
const writing = ref(false)
const startsAt = ref('')
const endsAt = ref('')
const note = ref('')
const place = ref('')
const scope = ref('')
const answerBy = ref('')

const open = computed(() => props.changes.find((change) => change.status === 'ASKED') ?? null)
const past = computed(() => props.changes.filter((change) => change.status !== 'ASKED'))
const overdue = computed(() => !!open.value?.answerBy && new Date(open.value.answerBy) < new Date())
const same = (a, b) => new Date(a).getTime() === new Date(b).getTime()
const moved = (change) => !same(change.startsAt, change.wasStartsAt) || !same(change.endsAt, change.wasEndsAt)
/** Nothing to ask for while everything is as it was. */
const different = computed(() => !!(place.value || scope.value) || startsAt.value !== toLocalInput(props.term.startsAt) || endsAt.value !== toLocalInput(props.term.endsAt))
const mine = computed(() => open.value?.askedBySide === props.side.toUpperCase())

function start() {
  startsAt.value = toLocalInput(props.term.startsAt)
  endsAt.value = toLocalInput(props.term.endsAt)
  note.value = ''
  place.value = ''
  scope.value = ''
  answerBy.value = ''
  writing.value = true
}

function send() {
  if (!startsAt.value || endsAt.value <= startsAt.value) return
  // A time left alone is sent as it was, with its seconds: the picker cuts them off.
  const at = (now, was) => (now === toLocalInput(was) ? was : fromLocalInput(now))
  emit('ask', { startsAt: at(startsAt.value, props.term.startsAt), endsAt: at(endsAt.value, props.term.endsAt), place: place.value || null, scope: scope.value || null, answerBy: fromLocalInput(answerBy.value), note: note.value || null })
}

// Only a suggestion that arrived closes the form; a refused one stays to be corrected.
watch(() => open.value?.id, (now) => { if (now) writing.value = false })
</script>

<style scoped src="./deals.css"></style>
<style scoped>
.dates { display: grid; gap: 10px; justify-items: start; font-size: 14px; }
.dates p { margin: 0; }
.dates__open { display: grid; gap: 6px; box-sizing: border-box; width: 100%; padding: 12px 14px; border-radius: 10px; background: var(--gold-soft, #f6ecd4); color: #22302a; }
.dates form { display: grid; gap: 10px; box-sizing: border-box; width: 100%; padding: 14px; border: 1px solid var(--line, #d9d5ca); border-radius: 10px; }
.dates label { display: grid; gap: 4px; }
.dates input, .dates textarea { box-sizing: border-box; width: 100%; min-height: 44px; padding: 8px 10px; border: 1px solid var(--line, #d9d5ca); border-radius: 8px; background: var(--card, #fff); color: inherit; font: inherit; }
.dates dl { display: grid; gap: 4px 10px; grid-template-columns: auto 1fr; margin: 0; }
.dates dd { min-width: 0; margin: 0; overflow-wrap: anywhere; }
.dates__actions { display: flex; flex-wrap: wrap; gap: 8px; }
.dates ul { margin: 0; padding-left: 18px; color: var(--ink-2, #4b5a52); }
</style>
