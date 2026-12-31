<template>
  <div>
    <PageHead
      :title="isOwner ? t('agencyCalendar.title') : t('agencyCalendar.myTitle')"
      :subtitle="t('agencyCalendar.subtitle')"
    >
      <template #actions>
        <button class="btn btn-ghost btn-sm" type="button" @click="step(-1)">{{ t('agencyCalendar.previous') }}</button>
        <button class="btn btn-ghost btn-sm" type="button" data-testid="calendar-today" @click="anchor = today">{{ t('agencyCalendar.today') }}</button>
        <button class="btn btn-ghost btn-sm" type="button" data-testid="calendar-next" @click="step(1)">{{ t('agencyCalendar.next') }}</button>
        <button class="btn btn-ghost btn-sm" type="button" data-testid="calendar-export-open" :disabled="!loaded || filters.kind === 'PAYMENT'" @click="exporting = true">{{ t('agencyCalendar.export.open') }}</button>
      </template>
    </PageHead>

    <!-- The Agency-Organizer design's four. All of them count what the filters
         leave on the screen, so no figure speaks of a hidden record. -->
    <div class="kpis">
      <div class="kpi" data-testid="kpi-events"><span>{{ t('agencyCalendar.kpi.events') }}</span><strong>{{ going.length }}</strong><small>{{ draftsShown ? t('agencyCalendar.kpi.draftsNote', { n: draftsShown }, draftsShown) : t('agencyCalendar.kpi.eventsNote') }}</small></div>
      <div class="kpi"><span>{{ t('agencyCalendar.kpi.soon', { days: riskWindowDays }) }}</span><strong>{{ soonCount }}</strong><small>{{ t('agencyCalendar.kpi.soonNote') }}</small></div>
      <div class="kpi" data-testid="kpi-deadlines"><span>{{ t('agencyCalendar.kpi.deadlines') }}</span><strong>{{ weekDeadlines }}</strong><small>{{ t('agencyCalendar.kpi.deadlinesNote') }}</small></div>
      <div class="kpi"><span>{{ t('agencyCalendar.kpi.month') }}</span><strong class="month-kpi">{{ monthLabel }}</strong><small>{{ t('agencyCalendar.kpi.monthNote') }}</small></div>
    </div>

    <div class="view-line">
      <div>
        <h2>{{ t('agencyCalendar.schedule') }}</h2>
        <p>{{ t('agencyCalendar.scheduleHint') }}</p>
      </div>
      <div class="view-switch" role="group" :aria-label="t('agencyCalendar.viewLabel')">
        <button type="button" :class="{ on: view === 'month' }" :aria-pressed="view === 'month'" @click="view = 'month'">{{ t('agencyCalendar.month') }}</button>
        <button type="button" :class="{ on: view === 'week' }" :aria-pressed="view === 'week'" @click="showWeek('week')">{{ t('agencyCalendar.thisWeek') }}</button>
        <button type="button" :class="{ on: view === 'team' }" :aria-pressed="view === 'team'" data-testid="view-team" @click="showWeek('team')">{{ t('teamWeek.view') }}</button>
      </div>
    </div>

    <TeamWeek v-if="view === 'team'" :from="shownDay" @changed="load" />

    <div v-if="view !== 'team'" class="filters">
      <label>
        <span>{{ t('agencyCalendar.filters.kind') }}</span>
        <select v-model="filters.kind" data-testid="filter-kind">
          <option value="">{{ t('agencyCalendar.filters.allKinds') }}</option>
          <option v-for="kind in KINDS" :key="kind" :value="kind">{{ t(`agencyCalendar.kinds.${kind}`) }}</option>
        </select>
      </label>
      <label>
        <span>{{ t('agencyCalendar.filters.event') }}</span>
        <select v-model="filters.eventId" data-testid="filter-event">
          <option value="">{{ t('agencyCalendar.filters.allEvents') }}</option>
          <option v-for="event in eventChoices" :key="event.eventId" :value="event.eventId">{{ event.name || t('organizerOverview.untitled') }}</option>
        </select>
      </label>
      <label v-if="people.length > 1 || filters.person">
        <span>{{ t('agencyCalendar.filters.person') }}</span>
        <select v-model="filters.person" data-testid="filter-person">
          <option value="">{{ t('agencyCalendar.filters.everyone') }}</option>
          <option v-for="person in people" :key="person.id" :value="person.id">{{ person.name || t('agencyCalendar.filters.unnamed') }}</option>
        </select>
      </label>
      <label>
        <span>{{ t('agencyCalendar.filters.due') }}</span>
        <select v-model="filters.due" data-testid="filter-due">
          <option value="">{{ t('agencyCalendar.filters.anyDue') }}</option>
          <option v-for="due in DEADLINES" :key="due" :value="due">{{ t(`agencyCalendar.filters.dues.${due}`, { days: riskWindowDays }) }}</option>
        </select>
      </label>
      <label v-if="hasDrafts" class="check">
        <input v-model="filters.drafts" type="checkbox" data-testid="filter-drafts" />
        {{ t('agencyCalendar.filters.drafts') }}
      </label>
    </div>

    <p v-if="error" class="empty" role="alert">
      {{ error }}
      <button type="button" class="clear" @click="load">{{ t('directory.retry') }}</button>
    </p>

    <section v-if="view !== 'team'" class="card">
      <div class="card-head">
        <h2>{{ view === 'week' ? weekLabel : monthLabel }}</h2>
        <span class="muted small">{{ view === 'week'
          ? t('agencyCalendar.records', { n: listed.length }, listed.length)
          : t('agencyCalendar.inMonth', { n: eventsThisMonth }, eventsThisMonth) }}</span>
      </div>

      <div v-if="view === 'month'" class="cal">
        <span v-for="name in weekdayNames" :key="name" class="cal-weekday">{{ name }}</span>

        <div v-for="cell in cells" :key="cell.key" class="cal-day" :class="{ out: !cell.inMonth, 'is-today': cell.key === today }" :data-day="cell.key">
          <button v-if="mayCreateEvents" class="day-add" type="button" :aria-label="t('agencyCalendar.createOn', { day: dayText(cell.key, locale) })" @click="startCreate(cell.key)">{{ cell.day }}</button>
          <b v-else>{{ cell.day }}</b>
          <button
            v-for="entry in cell.shown"
            :key="keyOf(entry)"
            type="button"
            class="cal-chip"
            :class="chipClass(entry)"
            :data-entry="keyOf(entry)"
            :title="[titleOf(entry), detailsOf(entry)].filter(Boolean).join(' · ')"
            @click="open(entry)"
          ><span>{{ titleOf(entry) }}<small v-if="isDraft(entry)"> · {{ t('agencyWork.status.DRAFT') }}</small></span></button>
          <button v-if="cell.more" type="button" class="cal-more" :aria-label="t('agencyCalendar.more', { n: cell.more })" @click="showDay(cell.key)">+{{ cell.more }}</button>
        </div>
      </div>

      <ul v-if="listed.length" class="week-list" :class="{ 'phone-only': view === 'month' }" data-testid="calendar-list">
        <li v-for="entry in listed" :key="keyOf(entry)" class="week-item">
          <button type="button" class="week-open" @click="open(entry)">
            <b>{{ spanOf(entry) }} · {{ titleOf(entry) }}</b>
            <small>{{ detailsOf(entry) }}</small>
          </button>
          <span class="week-tag" :class="chipClass(entry)">{{ entry.overdue ? t('agencyCalendar.overdue') : t(`agencyCalendar.kinds.${entry.kind}`) }}</span>
        </li>
      </ul>
      <p v-else-if="!loaded && !error" class="week-empty" role="status">{{ t('common.loading') }}</p>
      <p v-else-if="loaded" class="week-empty" :class="{ 'phone-only': view === 'month' && !filtered }">
        {{ filtered ? t('agencyCalendar.noneLeft') : view === 'week' ? t('agencyCalendar.weekEmpty') : t('agencyCalendar.monthEmpty') }}
        <button v-if="filtered" type="button" class="clear" @click="clearFilters">{{ t('agencyCalendar.filters.clear') }}</button>
      </p>
    </section>

    <CalendarExportDialog v-model="exporting" :period="period" :filters="filters" />
    <CreateEventOnDayModal
      :open="creating"
      :day="creatingDay"
      @close="creating = false"
      @created="load"
    />
  </div>
</template>

<script setup>
import { computed, onMounted, reactive, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useI18n } from 'vue-i18n'
import TeamWeek from '@/components/agency/TeamWeek.vue'
import PageHead from '@/components/dashboard/shell/PageHead.vue'
import CalendarExportDialog from '@/components/agency/CalendarExportDialog.vue'
import CreateEventOnDayModal from '@/components/modals/CreateEventOnDayModal.vue'
import { selectEvent } from '@/services/eventSelection.service'
import { agencyWorkspaceService } from '@/services/agencyWorkspace.service'
import { getErrorMessage } from '@/services/apiError'
import { dayText } from '@/composables/useAdminNames'
import { useAgencyRole } from '@/composables/useAgencyRole'
import { DEADLINES, KINDS, WEEK_DAYS, isDeadline, isWithin, keyOf, plusDays, visible } from '@/utils/agencyCalendar'
import { calendarQuery, rememberCalendarQuery } from '@/utils/agencyEventsQuery'
import { dayKey, dayOf, monthGrid } from '@/utils/monthGrid'

/*
  Everything the agency has on a day: its events, the deadlines of their tasks,
  the vendors' appointments, and the meetings and payments of each event. The
  server decides whose they are and tells every day in the agency's zone.

  The period, the view and the filters stand in the address, so coming back
  from a task or an event finds the calendar as it was left (AG-59).
*/

/** More than three chips turn a day into a list; the week has the rest. */
const MAX_PER_DAY = 3
/** Where in the event a record is changed. A task has the agency's own board. */
const SECTION = { EVENT: 'overview', BOOKING: 'quotes', MEETING: 'calendar', PAYMENT: 'calendar' }

const { t, locale } = useI18n()
const route = useRoute()
const router = useRouter()
const { isOwner, mayCreateEvents } = useAgencyRole()

const board = ref({ entries: [], events: [] })
const loaded = ref(false)
const error = ref('')
/** The reader's day until the server says which it is for the agency. */
const today = ref(dayKey(new Date()))
const riskWindowDays = ref(30)

const asked = Object.keys(route.query ?? {}).length ? route.query : calendarQuery()
const oneOf = (value, allowed, otherwise) => (allowed.includes(value) ? value : otherwise)
const text = (value) => (typeof value === 'string' ? value : '')
const view = ref(oneOf(asked.view, ['month', 'week', 'team'], 'month'))
const anchor = ref(/^\d{4}-\d{2}-\d{2}$/.test(text(asked.day)) ? asked.day : '')
const filters = reactive({
  kind: oneOf(asked.kind, KINDS, ''),
  eventId: text(asked.event),
  person: text(asked.person),
  due: oneOf(asked.due, DEADLINES, ''),
  drafts: asked.drafts !== 'hide',
})
const shownDay = computed(() => anchor.value || today.value)
const month = computed(() => {
  const day = dayOf(shownDay.value)
  return new Date(day.getFullYear(), day.getMonth(), 1)
})

async function load() {
  try {
    const response = await agencyWorkspaceService.calendar()
    const data = response?.data?.data ?? response?.data ?? {}
    board.value = { entries: data.entries ?? [], events: data.events ?? [] }
    today.value = data.today ?? today.value
    riskWindowDays.value = data.riskWindowDays ?? riskWindowDays.value
    loaded.value = true
    error.value = ''
  } catch (failure) {
    error.value = getErrorMessage(failure)
  }
}
onMounted(load)

watch([view, anchor, filters], () => {
  const query = Object.fromEntries(Object.entries({
    view: view.value === 'month' ? '' : view.value,
    day: anchor.value === today.value ? '' : anchor.value,
    kind: filters.kind,
    event: filters.eventId,
    person: filters.person,
    due: filters.due,
    drafts: filters.drafts ? '' : 'hide',
  }).filter(([, value]) => value))
  rememberCalendarQuery(query)
  router.replace({ query })
})

const byId = computed(() => new Map(board.value.events.map((event) => [event.eventId, event])))
const isDraft = (entry) => Boolean(byId.value.get(entry.eventId)?.draft)
const isCancelled = (entry) => Boolean(byId.value.get(entry.eventId)?.cancelled)
const hasDrafts = computed(() => board.value.events.some((event) => event.draft))
const eventChoices = computed(() => board.value.events.filter((event) => filters.drafts || !event.draft))
const people = computed(() => {
  const found = new Map(board.value.entries.filter((entry) => entry.person).map((entry) => [entry.person.id, entry.person]))
  return [...found.values()].sort((a, b) => (a.name || '').localeCompare(b.name || '', locale.value))
})
// An event chosen before its draft was hidden would leave an empty calendar and no choice saying why.
watch(() => filters.drafts, (drafts) => {
  if (!drafts && byId.value.get(filters.eventId)?.draft) filters.eventId = ''
})

const filtered = computed(() => Boolean(filters.kind || filters.eventId || filters.person || filters.due))
function clearFilters() {
  Object.assign(filters, { kind: '', eventId: '', person: '', due: '' })
}

const entries = computed(() => visible(board.value.entries, byId.value, filters, { today: today.value, riskWindowDays: riskWindowDays.value }))

/** One called off is still drawn, and no longer counted among the ones ahead. */
const going = computed(() => entries.value.filter((entry) => entry.kind === 'EVENT' && !isCancelled(entry)))
const draftsShown = computed(() => going.value.filter(isDraft).length)
const soonCount = computed(() => going.value.filter((entry) => isWithin(entry, today.value, plusDays(today.value, riskWindowDays.value))).length)
const weekDeadlines = computed(() => entries.value
  .filter((entry) => isDeadline(entry) && isWithin(entry, today.value, plusDays(today.value, WEEK_DAYS - 1))).length)

const monthEnd = computed(() => dayKey(new Date(month.value.getFullYear(), month.value.getMonth() + 1, 0)))
const period = computed(() => (view.value !== 'month'
  ? { from: shownDay.value, to: plusDays(shownDay.value, WEEK_DAYS - 1) }
  : { from: dayKey(month.value), to: monthEnd.value }))
const inPeriod = (entry) => isWithin(entry, period.value.from, period.value.to)
const exporting = ref(false)
const listed = computed(() => entries.value.filter(inPeriod))
const eventsThisMonth = computed(() => going.value.filter((entry) => isWithin(entry, dayKey(month.value), monthEnd.value)).length)

const cells = computed(() => monthGrid(month.value).map((cell) => {
  const on = entries.value.filter((entry) => isWithin(entry, cell.key, cell.key))
    // The event itself first; a day full of deadlines must not push it out of sight.
    .sort((a, b) => Number(b.kind === 'EVENT') - Number(a.kind === 'EVENT'))
  const shown = on.length > MAX_PER_DAY ? on.slice(0, MAX_PER_DAY - 1) : on
  return { ...cell, shown, more: on.length - shown.length }
}))

const monthLabel = computed(() => month.value.toLocaleDateString(locale.value, { month: 'long', year: 'numeric' }))
const shortDay = (key) => dayOf(key).toLocaleDateString(locale.value, { day: 'numeric', month: 'short' })
const weekLabel = computed(() => `${shortDay(shownDay.value)} – ${shortDay(plusDays(shownDay.value, WEEK_DAYS - 1))}`)
// 1 January 2024 was a Monday.
const weekdayNames = computed(() => Array.from({ length: WEEK_DAYS }, (_, i) =>
  new Date(2024, 0, 1 + i).toLocaleDateString(locale.value, { weekday: 'short' })))

const titleOf = (entry) => entry.title || t('organizerOverview.untitled')
const spanOf = (entry) => (entry.until > entry.from ? `${shortDay(entry.from)} – ${shortDay(entry.until)}` : shortDay(entry.from))
const hours = (entry) => [entry.time, entry.endTime].filter(Boolean).map((time) => time.slice(0, 5)).join('–')
const detailsOf = (entry) => [
  hours(entry),
  entry.kind !== 'EVENT' && byId.value.get(entry.eventId)?.name,
  entry.person?.name,
  isDraft(entry) && t('agencyWork.status.DRAFT'),
  isCancelled(entry) && t('agencyCalendar.cancelled'),
].filter(Boolean).join(' · ')
const chipClass = (entry) => [`is-${entry.kind.toLowerCase()}`, { draft: isDraft(entry), late: entry.overdue, done: entry.done || isCancelled(entry) }]

function step(by) {
  anchor.value = view.value !== 'month'
    ? plusDays(shownDay.value, by * WEEK_DAYS)
    : dayKey(new Date(month.value.getFullYear(), month.value.getMonth() + by, 1))
}

/** From this month it is this week; from another one, its first. */
function showWeek(as) {
  if (view.value !== 'month') {
    view.value = as
    return
  }
  if (shownDay.value.slice(0, 7) === today.value.slice(0, 7)) anchor.value = today.value
  view.value = as
}

function showDay(key) {
  anchor.value = key
  view.value = 'week'
}

const creating = ref(false)
const creatingDay = ref('')
function startCreate(day) {
  creatingDay.value = day
  creating.value = true
}

function open(entry) {
  const base = `/${route.params.lang || 'mk'}`
  if (entry.kind === 'TASK') return router.push({ path: `${base}/agency/tasks`, query: { task: entry.id } })
  const event = byId.value.get(entry.eventId)
  // The event workspace reads which event it is about from the selection.
  selectEvent({ id: entry.eventId, categoryType: event?.categoryType, status: event?.status })
  return router.push(`${base}/dashboard/events/${SECTION[entry.kind]}`)
}
</script>

<style scoped>
.kpi .month-kpi {font-size:22px;text-transform:capitalize}
.view-line {display:flex;flex-wrap:wrap;justify-content:space-between;align-items:flex-end;gap:12px;margin:22px 0 12px}
.view-line h2 {margin:0;font-size:22px}
.view-line p {margin:3px 0 0;color:var(--ink-3);font-size:14px}
.view-switch {display:flex;border:1px solid var(--line);border-radius:9px;overflow:hidden}
.view-switch button {min-height:40px;padding:7px 14px;border:0;background:var(--card);color:var(--ink-2);font-size:14px}
.view-switch button.on {background:var(--ivy);color:var(--on-ivy)}
.filters {display:grid;grid-template-columns:repeat(auto-fit,minmax(170px,1fr));align-items:end;gap:10px 12px;margin-bottom:16px}
.filters label {display:grid;gap:4px;min-width:0;color:var(--ink-3);font-size:13px}
.filters select {width:100%;min-height:44px;padding:8px 10px;border:1px solid var(--line);border-radius:10px;background:var(--card);color:var(--ink);font-size:15px}
.filters .check {display:flex;align-items:center;gap:8px;min-height:44px;color:var(--ink-2);font-size:14px}
.check input {width:18px;height:18px}
.card-head h2::first-letter {text-transform:uppercase}
.cal {display:grid;grid-template-columns:repeat(7,minmax(0,1fr));gap:6px}
.cal-weekday {padding:4px 6px 8px;color:var(--ink-3);font-size:13px;font-weight:600}
.cal-day {min-height:104px;padding:6px;border:1px solid var(--line);border-radius:10px;background:var(--card)}
.cal-day.out {background:var(--mist-2);opacity:.6}
.cal-day.is-today {border-color:var(--ivy);box-shadow:inset 0 0 0 1px var(--ivy)}
.cal-day b,.day-add {display:block;width:100%;min-height:26px;margin-bottom:4px;padding:0 4px;border:0;border-radius:6px;background:none;color:var(--ink-2);font-size:14px;font-weight:600;text-align:left}
.day-add:hover {background:var(--mist)}
.cal-chip {display:block;width:100%;margin-bottom:4px;padding:3px 7px;overflow:hidden;border:1px solid transparent;border-radius:6px;font-size:13px;text-align:left;text-overflow:ellipsis;white-space:nowrap}
.cal-chip:hover {text-decoration:underline}
.cal-more {min-width:32px;min-height:26px;padding:2px 7px;border:0;background:none;color:var(--ink-2);font-size:13px;text-decoration:underline}
.is-event {background:var(--ivy);color:var(--on-ivy)}
.is-task {background:var(--gold-soft);color:var(--gold-deep)}
.is-booking {background:var(--mist);color:var(--ivy)}
.is-meeting {background:var(--mist-2);color:var(--ink-2)}
.is-payment {border:1px solid var(--gold-deep);background:var(--card);color:var(--gold-deep)}
.late {border-color:transparent;background:var(--rose);color:var(--rose-ink)}
.draft {border:1px dashed var(--line);background:transparent;color:var(--ink-3)}
.cal-chip.done span {text-decoration:line-through}
.week-list {margin:0;padding:0;list-style:none}
.week-item {display:flex;justify-content:space-between;align-items:center;gap:12px;padding:6px 0;border-top:1px solid var(--line)}
.week-item:first-child {border-top:0}
.week-open {flex:1;min-width:0;min-height:44px;padding:4px 0;border:0;background:none;color:var(--ink);font-size:15px;text-align:left;overflow-wrap:anywhere}
.week-open:hover b {text-decoration:underline}
.week-open small {display:block;margin-top:3px;color:var(--ink-3);font-size:13px}
.week-tag {flex:none;padding:3px 8px;border-radius:7px;font-size:13px;font-weight:700}
.week-empty {margin:12px 0 0;color:var(--ink-3)}
.clear {min-height:44px;padding:0 6px;border:0;background:none;color:var(--ivy);text-decoration:underline}
.phone-only {display:none}
@media (max-width:700px) {
  .filters {grid-template-columns:repeat(2,minmax(0,1fr))}
  .cal {gap:3px}
  .cal-weekday {padding:4px 0;font-size:12px;text-align:center}
  .cal-day {min-height:58px;padding:2px;border-radius:7px}
  .cal-day b,.day-add {min-height:30px;padding:0;text-align:center}
  /* No room for words: a bar in the day, the words in the list below. */
  .cal-chip {height:7px;margin-bottom:2px;padding:0;border-radius:4px}
  .cal-chip span {display:none}
  .cal-more {width:100%;padding:0;font-size:12px;text-align:center}
  .phone-only {display:block;margin-top:14px}
}
</style>
