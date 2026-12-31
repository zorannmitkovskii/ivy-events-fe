<template>
  <div v-if="changes.length || canAsk" class="dates">
    <div v-if="open" class="dates__open" data-testid="date-change-open">
      <p><b>{{ t(mine ? 'deals.dates.youAsked' : 'deals.dates.theyAsk', { when: termText(open.startsAt, open.endsAt, locale) }) }}</b></p>
      <p v-if="open.note">{{ open.note }}</p>
      <p>{{ t('deals.dates.oldStands', { when: termText(open.wasStartsAt, open.wasEndsAt, locale) }) }}</p>
      <div class="dates__actions">
        <button v-if="!mine" type="button" class="deal-btn deal-btn--main" :disabled="busy" data-testid="date-accept" @click="$emit('answer', true)">{{ t('deals.dates.accept') }}</button>
        <button type="button" class="deal-btn deal-btn--quiet" :disabled="busy" data-testid="date-decline" @click="$emit('answer', false)">{{ t(mine ? 'deals.dates.withdraw' : 'deals.dates.decline') }}</button>
      </div>
    </div>
    <template v-else-if="canAsk">
      <button v-if="!writing" type="button" class="deal-btn" data-testid="date-ask" @click="start">{{ t('deals.dates.ask') }}</button>
      <form v-else novalidate @submit.prevent="send">
        <p>{{ t('deals.dates.askHint') }}</p>
        <label><span>{{ t('deals.form.startsAt') }}</span><input v-model="startsAt" type="datetime-local" data-testid="date-starts"></label>
        <label><span>{{ t('deals.form.endsAt') }}</span><input v-model="endsAt" type="datetime-local" :min="startsAt" data-testid="date-ends"></label>
        <label><span>{{ t('deals.dates.note') }}</span><textarea v-model.trim="note" rows="2" maxlength="1000"></textarea></label>
        <div class="dates__actions">
          <button type="button" class="deal-btn" @click="writing = false">{{ t('common.cancel') }}</button>
          <button type="submit" class="deal-btn deal-btn--main" :disabled="busy || !startsAt || endsAt <= startsAt" data-testid="date-send">{{ t('deals.dates.send') }}</button>
        </div>
      </form>
    </template>
    <ul v-if="past.length">
      <li v-for="change in past" :key="change.id">{{ termText(change.startsAt, change.endsAt, locale) }}: {{ t(`deals.dates.status.${change.status}`) }}<template v-if="change.decisionNote"> ({{ change.decisionNote }})</template></li>
    </ul>
  </div>
</template>

<script setup>
/** Another date suggested for an agreed booking, and the answer to it (VD-23). */
import { computed, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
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

const open = computed(() => props.changes.find((change) => change.status === 'ASKED') ?? null)
const past = computed(() => props.changes.filter((change) => change.status !== 'ASKED'))
const mine = computed(() => open.value?.askedBySide === props.side.toUpperCase())

function start() {
  startsAt.value = toLocalInput(props.term.startsAt)
  endsAt.value = toLocalInput(props.term.endsAt)
  note.value = ''
  writing.value = true
}

function send() {
  if (!startsAt.value || endsAt.value <= startsAt.value) return
  emit('ask', { startsAt: fromLocalInput(startsAt.value), endsAt: fromLocalInput(endsAt.value), note: note.value || null })
}

// Only a suggestion that arrived closes the form; a refused one stays to be corrected.
watch(open, (now) => { if (now) writing.value = false })
</script>

<style scoped src="./deals.css"></style>
<style scoped>
.dates { display: grid; gap: 10px; justify-items: start; font-size: 14px; }
.dates p { margin: 0; }
.dates__open { display: grid; gap: 6px; box-sizing: border-box; width: 100%; padding: 12px 14px; border-radius: 10px; background: var(--gold-soft, #f6ecd4); color: #22302a; }
.dates form { display: grid; gap: 10px; box-sizing: border-box; width: 100%; padding: 14px; border: 1px solid var(--line, #d9d5ca); border-radius: 10px; }
.dates label { display: grid; gap: 4px; }
.dates input, .dates textarea { box-sizing: border-box; width: 100%; min-height: 44px; padding: 8px 10px; border: 1px solid var(--line, #d9d5ca); border-radius: 8px; background: var(--card, #fff); color: inherit; font: inherit; }
.dates__actions { display: flex; flex-wrap: wrap; gap: 8px; }
.dates ul { margin: 0; padding-left: 18px; color: var(--ink-2, #4b5a52); }
</style>
