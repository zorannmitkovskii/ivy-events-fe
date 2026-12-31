<template>
  <div class="dash-page">
    <PageHeader :title="t('eventCalendar.title')" :subtitle="t('eventCalendar.subtitle')">
      <template #actions>
        <ButtonMain variant="main" data-testid="calendar-add" @click="create(selectedDay)">{{ t('eventCalendar.add') }}</ButtonMain>
      </template>
    </PageHeader>
    <PlanningNotice management />
    <UnconfirmedTerms :event-id="String(eventId || '')" />

    <section class="card">
      <div class="month-head">
        <h2>{{ monthLabel }}</h2>
        <div class="month-steps">
          <button class="btn btn-ghost btn-sm" type="button" @click="step(-1)">{{ t('agencyCalendar.previous') }}</button>
          <button class="btn btn-ghost btn-sm" type="button" @click="goToday">{{ t('agencyCalendar.today') }}</button>
          <button class="btn btn-ghost btn-sm" type="button" @click="step(1)">{{ t('agencyCalendar.next') }}</button>
        </div>
      </div>

      <div class="cal">
        <span v-for="name in weekdays" :key="name" class="weekday">{{ name }}</span>
        <div v-for="cell in cells" :key="cell.key" class="day" :class="{ out: !cell.inMonth, 'is-today': cell.key === today }">
          <button class="day-add" type="button" :aria-label="t('eventCalendar.addOn', { day: fullDay(cell.key) })" @click="create(cell.key)">{{ cell.day }}</button>
          <button
            v-for="item in cell.items"
            :key="item.id"
            type="button"
            class="chip"
            :class="[`is-${item.kind.toLowerCase()}`, { done: item.done }]"
            :title="item.title"
            @click="open(item)"
          ><span>{{ item.title }}</span></button>
        </div>
      </div>
      <ul class="legend">
        <li v-for="kind in KINDS" :key="kind"><i class="dot" :class="`is-${kind.toLowerCase()}`" />{{ t(`eventCalendar.kinds.${kind}`) }}</li>
      </ul>
    </section>

    <section class="card" data-testid="calendar-list">
      <h2>{{ t('eventCalendar.inMonth') }}</h2>
      <ul v-if="monthItems.length" class="list">
        <li v-for="item in monthItems" :key="item.id" :class="{ done: item.done }">
          <i class="dot" :class="`is-${item.kind.toLowerCase()}`" />
          <button type="button" class="line" @click="open(item)">
            <b>{{ item.title }}</b>
            <small>{{ detailsOf(item) }}</small>
          </button>
          <label v-if="isOwn(item)" class="check">
            <input type="checkbox" :checked="item.done" @change="toggle(item, $event)" />
            {{ t(item.kind === 'PAYMENT' ? 'eventCalendar.paid' : 'eventCalendar.held') }}
          </label>
        </li>
      </ul>
      <p v-else-if="loaded" class="muted">{{ t('eventCalendar.empty') }}</p>
      <p class="muted" data-testid="calendar-tasks-note">{{ t('eventCalendar.tasksNote') }}</p>
      <p v-if="error" class="err" role="alert">{{ error }}</p>
    </section>

    <CalendarEntryModal
      :open="Boolean(editing)"
      :entry="editing"
      :currency="currency"
      :saving="saving"
      :agency="agency"
      :people="people"
      :clashes="clashes"
      @close="editing = null"
      @submit="save"
      @remove="remove"
    />
  </div>
</template>

<script setup>
import { computed, onMounted, ref } from 'vue'
import { useRouter } from 'vue-router'
import { useI18n } from 'vue-i18n'
import PageHeader from '@/components/ui/PageHeader.vue'
import ButtonMain from '@/components/generic/ButtonMain.vue'
import UnconfirmedTerms from '@/components/agency/UnconfirmedTerms.vue'
import PlanningNotice from '@/components/dashboard/packages/PlanningNotice.vue'
import CalendarEntryModal from '@/components/dashboard/planning/CalendarEntryModal.vue'
import { eventCalendarService } from '@/services/planning.service'
import { getErrorMessage } from '@/services/apiError'
import { hasRole } from '@/services/auth.service'
import { leadOrganizerService } from '@/services/leadOrganizer.service'
import { clashesOf } from '@/utils/scheduleOverlap'
import { useAuthUser } from '@/composables/useAuthUser'
import { useToast } from '@/composables/useToast'
import { confirmDialog } from '@/composables/useConfirm'
import { dayKey, dayOf, monthGrid } from '@/utils/monthGrid'

/*
  The couple's own meetings and payments, with the deadlines of their tasks and
  expenses beside them. Those two are changed on their own pages.
*/
const KINDS = ['MEETING', 'PAYMENT', 'TASK', 'EXPENSE']
const PAGE_OF = { TASK: 'dashboard.tasks', EXPENSE: 'dashboard.budget' }

const { t, locale } = useI18n()
const router = useRouter()
const toast = useToast()
const { eventId } = useAuthUser()

const items = ref([])
const currency = ref('MKD')
const loaded = ref(false)
const error = ref('')
const editing = ref(null)
const saving = ref(false)
const now = new Date()
const today = dayKey(now)
const month = ref(new Date(now.getFullYear(), now.getMonth(), 1))

const isOwn = (item) => !PAGE_OF[item.kind]
const monthPrefix = computed(() => dayKey(month.value).slice(0, 7))
/** A new entry starts on today in this month, on the first in another. */
const selectedDay = computed(() => (today.startsWith(monthPrefix.value) ? today : dayKey(month.value)))
const cells = computed(() => monthGrid(month.value)
  .map((cell) => ({ ...cell, items: items.value.filter((item) => item.day === cell.key) })))
const monthItems = computed(() => items.value.filter((item) => item.day.startsWith(monthPrefix.value)))

const monthLabel = computed(() => month.value.toLocaleDateString(locale.value, { month: 'long', year: 'numeric' }))
// 1 January 2024 was a Monday.
const weekdays = computed(() => Array.from({ length: 7 }, (_, i) =>
  new Date(2024, 0, 1 + i).toLocaleDateString(locale.value, { weekday: 'short' })))
const fullDay = (key) => dayOf(key).toLocaleDateString(locale.value, { day: 'numeric', month: 'long' })

function money(amount) {
  try {
    return new Intl.NumberFormat(locale.value, { style: 'currency', currency: currency.value, maximumFractionDigits: 2, minimumFractionDigits: 0 }).format(amount)
  } catch {
    return `${amount} ${currency.value}`
  }
}
const detailsOf = (item) => [
  fullDay(item.day),
  [item.time, item.until].filter(Boolean).map((time) => time.slice(0, 5)).join('–'),
  item.overlapReason && t('scheduleOverlap.kept', { reason: item.overlapReason }),
  item.place,
  item.amount != null && money(item.amount),
  item.note,
].filter(Boolean).join(' · ')

function step(months) {
  month.value = new Date(month.value.getFullYear(), month.value.getMonth() + months, 1)
}
function goToday() {
  month.value = new Date(now.getFullYear(), now.getMonth(), 1)
}
/** Only the agency sees whose meeting it is and what else its people have then (AG-60). */
const agency = hasRole('AGENCY') || hasRole('AGENCY_MEMBER')
const people = ref([])
const clashes = ref([])
async function loadPeople() {
  if (!agency || !eventId.value) return
  const team = await leadOrganizerService.eventTeam(eventId.value).catch(() => null)
  people.value = team?.members ?? []
}

function create(day) {
  clashes.value = []
  editing.value = { day }
}
function open(item) {
  clashes.value = []
  if (isOwn(item)) editing.value = item
  else router.push({ name: PAGE_OF[item.kind], params: { lang: locale.value } })
}

async function load() {
  if (!eventId.value) return
  try {
    const view = await eventCalendarService.list(eventId.value)
    items.value = view?.items ?? []
    currency.value = view?.currency || 'MKD'
    loaded.value = true
    error.value = ''
  } catch (e) {
    error.value = getErrorMessage(e)
  }
}

/** One change, then the list as the server orders it. */
async function apply(change) {
  saving.value = true
  try {
    await change()
    editing.value = null
    await load()
    return true
  } catch (e) {
    clashes.value = editing.value ? clashesOf(e) : []
    if (!clashes.value.length) toast.apiError(e)
    return false
  } finally {
    saving.value = false
  }
}

function save(entry) {
  const id = editing.value?.id
  return apply(() => (id
    ? eventCalendarService.change(eventId.value, id, entry)
    : eventCalendarService.add(eventId.value, entry)))
}

async function toggle(item, event) {
  const box = event.target
  const { id, ...entry } = item
  // A refusal leaves the box as it was.
  if (!await apply(() => eventCalendarService.change(eventId.value, id, { ...entry, done: box.checked }))) box.checked = item.done
}

async function remove(item) {
  if (!(await confirmDialog(t('eventCalendar.confirmDelete', { title: item.title }), { danger: true }))) return
  await apply(() => eventCalendarService.remove(eventId.value, item.id))
}

onMounted(() => {
  load()
  loadPeople()
})
</script>

<style scoped>
.card {margin-bottom:20px}
.card h2 {margin:0;font-size:20px}
.month-head {display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:12px;margin-bottom:14px}
.month-head h2 {text-transform:capitalize}
.month-steps {display:flex;gap:6px}
.cal {display:grid;grid-template-columns:repeat(7,minmax(0,1fr));gap:6px}
.weekday {padding:4px 6px;color:var(--ink-3);font-size:13px;font-weight:600}
.day {min-height:96px;padding:6px;border:1px solid var(--line);border-radius:10px;background:var(--card)}
.day.out {background:var(--mist-2);opacity:.6}
.day.is-today {border-color:var(--ivy);box-shadow:inset 0 0 0 1px var(--ivy)}
.day-add {display:block;width:100%;min-height:26px;margin-bottom:4px;padding:0 4px;border:0;border-radius:6px;background:none;color:var(--ink-2);font-size:14px;font-weight:600;text-align:left}
.day-add:hover {background:var(--mist)}
.chip {display:block;width:100%;margin-bottom:4px;padding:3px 7px;overflow:hidden;border:0;border-radius:6px;font-size:13px;text-align:left;text-overflow:ellipsis;white-space:nowrap}
.chip.done span,.list .done b {text-decoration:line-through}
.is-meeting {background:var(--mist);color:var(--ivy)}
.is-payment {background:var(--gold-soft);color:var(--gold-deep)}
.is-task {background:var(--mist-2);color:var(--ink-2)}
.is-expense {background:var(--rose);color:var(--rose-ink)}
.legend {display:flex;flex-wrap:wrap;gap:6px 18px;margin:14px 0 0;padding:0;color:var(--ink-3);font-size:14px;list-style:none}
.legend li {display:flex;align-items:center;gap:7px}
.dot {flex:none;width:12px;height:12px;border:2px solid currentColor;border-radius:50%}
.list {margin:8px 0 0;padding:0;list-style:none}
.list li {display:flex;align-items:center;gap:12px;padding:6px 0;border-top:1px solid var(--line)}
.list li:first-child {border-top:0}
.line {flex:1;min-width:0;min-height:44px;padding:4px 0;border:0;background:none;color:var(--ink);font-size:16px;text-align:left;overflow-wrap:anywhere}
.line small {display:block;margin-top:2px;color:var(--ink-3);font-size:14px}
.check {display:flex;flex:none;align-items:center;gap:7px;min-height:44px;font-size:14px}
.check input {width:18px;height:18px}
.muted {margin:10px 0 0;color:var(--ink-3)}
.err {margin:10px 0 0;color:var(--error)}
@media (max-width:700px) {
  .cal {gap:3px}
  .weekday {padding:4px 0;font-size:12px;text-align:center}
  .day {min-height:58px;padding:2px;border-radius:7px}
  .day-add {min-height:30px;padding:0;text-align:center}
  /* No room for words: a bar in the day, the words in the list below. */
  .chip {height:7px;margin-bottom:2px;padding:0;border-radius:4px;background:currentColor}
  .chip span {display:none}
}
</style>
