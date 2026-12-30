<template>
  <section class="card attention" aria-labelledby="agency-attention">
    <div class="card-head">
      <div>
        <h2 id="agency-attention">{{ t('agencyWork.attention.title') }}</h2>
        <p class="lede">{{ t('agencyWork.attention.subtitle', { days: windowDays }) }}</p>
      </div>
      <RouterLink v-if="eventCount && allLink" :to="allLink" class="pill red risk-link" data-testid="risk-events">{{ t('agencyWork.attention.events', { n: eventCount }, eventCount) }} →</RouterLink>
    </div>

    <div class="segments" role="group" :aria-label="t('agencyWork.attention.filterLabel')">
      <button
        v-for="segment in SEGMENTS"
        :key="segment"
        type="button"
        :aria-pressed="active === segment"
        :class="{ selected: active === segment }"
        @click="active = segment"
      >{{ t(`agencyWork.attention.segment.${segment}`) }}</button>
    </div>

    <ul v-if="shown.length" class="items">
      <li v-for="item in shown" :key="`${item.eventId}-${item.kind}`" class="item">
        <span :class="['dot', item.kind === 'TASKS' ? 'red' : 'amber']" aria-hidden="true"></span>
        <div class="body">
          <h3>
            {{ item.eventName }}
            <span :class="['pill', item.kind === 'TASKS' ? 'red' : 'amber']">{{ t(`agencyWork.attention.kind.${item.kind}`) }}</span>
          </h3>
          <p>{{ message(item) }}</p>
        </div>
        <button type="button" class="text-link" @click="openEvent(rowOf(item.eventId), SECTION[item.kind])">
          {{ t('agencyWork.open') }} →
        </button>
      </li>
    </ul>
    <p v-else class="empty">{{ t('agencyWork.attention.empty') }}</p>
  </section>
</template>

<script setup>
/**
 * "Needs attention": what can hold an event back, soonest event first.
 *
 * <p>An event is at risk when a task is late, or when it falls inside the
 * agency's risk window with work still open: tasks, guests who have not
 * answered, vendors that have not confirmed (AG-44). Each reason is a sentence
 * from the server's numbers, with who answers for the event; once the last one
 * is closed the event is no longer in the list.
 */
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { useOpenAgencyEvent } from '@/composables/useOpenAgencyEvent'

const props = defineProps({
  items: { type: Array, required: true },
  /** The rows the items belong to, so an event opens with its category and status. */
  events: { type: Array, default: () => [] },
  /** The agency's risk window: inside it open work counts, past it only work that is late. */
  windowDays: { type: Number, default: 30 },
  /** The same events as a list. */
  allLink: { type: String, default: '' },
})

const SEGMENTS = ['ALL', 'TASKS', 'GUESTS', 'VENDORS']

/** Where "open" goes for each kind: the screen where the problem is fixed. */
const SECTION = { TASKS: 'tasks', OPEN_TASKS: 'tasks', GUESTS: 'guests', VENDORS: 'overview' }

/** Work still open and work already late are both under "tasks". */
const SEGMENT = { TASKS: 'TASKS', OPEN_TASKS: 'TASKS', GUESTS: 'GUESTS', VENDORS: 'VENDORS' }

const { t } = useI18n()
const { openEvent } = useOpenAgencyEvent()

const active = ref('ALL')

const shown = computed(() =>
  active.value === 'ALL' ? props.items : props.items.filter((item) => SEGMENT[item.kind] === active.value),
)

const rowOf = (eventId) => props.events.find((row) => row.eventId === eventId) || { eventId }

const eventCount = computed(() => new Set(props.items.map((item) => item.eventId)).size)

function message(item) {
  const when = item.daysUntil == null ? t('agencyWork.attention.noDate') : item.daysUntil === 0 ? t('agencyWork.today') : t('agencyWork.inDays', { n: item.daysUntil })
  const lead = item.lead?.name || t('agencyWork.unassigned')
  if (item.kind === 'TASKS') return t('agencyWork.attention.tasks', { n: item.count, when, lead })
  if (item.kind === 'OPEN_TASKS') return t('agencyWork.attention.openTasks', { n: item.count, when, lead }, item.count)
  if (item.kind === 'GUESTS') return t('agencyWork.attention.guests', { n: item.count, when, lead })
  return t('agencyWork.attention.vendors', { n: item.count, names: (item.subjects || []).join(', '), lead })
}
</script>

<style scoped>
.lede {
  margin-top: 4px;
  color: var(--ink-3);
  font-size: 13px;
}

.segments {
  display: flex;
  gap: 6px;
  margin-bottom: 10px;
  overflow-x: auto;
}

.segments button {
  padding: 6px 11px;
  border: 1px solid transparent;
  border-radius: 8px;
  background: transparent;
  color: var(--ink-2);
  font-size: 13px;
  white-space: nowrap;
}

.segments button.selected {
  background: var(--mist);
  color: var(--ivy);
  font-weight: 700;
}

.items {
  list-style: none;
  margin: 0;
  padding: 0;
}

.item {
  display: grid;
  grid-template-columns: auto 1fr auto;
  gap: 12px;
  align-items: center;
  padding: 12px 2px;
  border-top: 1px solid var(--line);
}

.item h3 {
  margin: 0 0 3px;
  font-family: var(--ui);
  font-size: 14px;
  font-weight: 600;
}

.item p {
  margin: 0;
  color: var(--ink-2);
  font-size: 13px;
}

.dot {
  width: 8px;
  height: 8px;
  border-radius: 50%;
  align-self: start;
  margin-top: 6px;
}

.dot.red {
  background: var(--rose-ink);
}

.dot.amber {
  background: var(--gold);
}

.pill {
  display: inline-block;
  margin-left: 6px;
  padding: 2px 7px;
  border-radius: 7px;
  font-size: 11px;
  font-weight: 700;
  vertical-align: 1px;
}

.pill.red {
  background: var(--rose);
  color: var(--rose-ink);
}

.pill.amber {
  background: var(--gold-soft);
  color: var(--gold-deep);
}

.text-link {
  border: 0;
  background: none;
  color: var(--ivy);
  font-size: 13px;
  font-weight: 700;
  white-space: nowrap;
}

.text-link:hover {
  text-decoration: underline;
}

.empty {
  padding: 18px 0 4px;
  color: var(--ink-3);
  font-size: 14px;
}
.risk-link {
  white-space: nowrap;
  text-decoration: none;
}
</style>
