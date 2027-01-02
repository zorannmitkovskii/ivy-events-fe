<template>
  <div class="agency-home">
    <PageHead
      :title="isOwner ? t('agencyWork.home.ownerTitle') : t('agencyWork.home.memberTitle')"
      :subtitle="isOwner ? t('agencyWork.home.ownerSubtitle') : t('agencyWork.home.memberSubtitle')"
    >
      <template #actions>
        <button v-if="mayCreateEvents" type="button" class="btn btn-primary btn-sm" data-testid="new-event" @click="creating = true">{{ t('dash.newEvent') }}</button>
        <RouterLink v-else class="btn btn-primary btn-sm" :to="`/${lang}/agency/tasks`">{{ t('agencyWork.newTask') }}</RouterLink>
      </template>
    </PageHead>

    <!-- A phone shows the figures first; whose event is next, when and who leads it comes before them (UI-08). -->
    <button v-if="nextEvent" type="button" class="card next-event" data-testid="next-event" @click="openEvent(nextEvent)">
      <small>{{ t('workspaceStrip.nextEvent') }}</small>
      <b>{{ nextEvent.client || nextEvent.name }}</b>
      <span>{{ formatDay(nextEvent.date, locale) }} · {{ nextEvent.lead?.name ? t('workspaceStrip.lead', { name: nextEvent.lead.name }) : t('workspaceStrip.noLead') }}</span>
    </button>

    <TransferOffer v-if="!isOwner" />
    <DraftImportCard :for-agency="mayCreateEvents" />
    <NewAgencyEventDialog v-if="mayCreateEvents" :open="creating" @close="creating = false" />

    <div v-if="error" class="failed" role="alert">
      <p class="error">{{ error }}</p>
      <button type="button" class="btn btn-sm" :disabled="loading" data-testid="retry-home" @click="load">{{ t('agencyWork.home.retry') }}</button>
    </div>
    <p v-else-if="loading && !home" class="loading">{{ t('common.loading') }}</p>

    <EmptyDashboard
      v-if="home && isEmpty && home.kpis.drafts"
      :title="t('agencyWork.home.draftsTitle', { n: home.kpis.drafts }, home.kpis.drafts)"
      :body="t('agencyWork.home.draftsBody')"
      :action="t('agencyWork.home.continueDraft')"
      @go="continueDraft"
    />
    <EmptyDashboard
      v-else-if="home && isEmpty"
      :title="isOwner ? t('emptyDashboard.title') : t('agencyWork.home.memberEmptyTitle')"
      :body="isOwner ? t('emptyDashboard.body') : t('agencyWork.home.memberEmptyBody')"
      :action="mayCreateEvents ? t('emptyDashboard.action') : ''"
      @go="creating = true"
    />

    <EmptyDashboard
      v-if="home && !isEmpty && !home.events.length"
      :title="t('agencyWork.home.noneAheadTitle')"
      :body="t('agencyWork.home.noneAheadBody')"
      :action="t('agencyWork.home.openEvents')"
      :to="`/${lang}/agency/events`"
    />

    <template v-if="home && !isEmpty">
      <!-- The four the Agency-Organizer design asks for, per role. Each leads to
           where its number comes from. -->
      <div class="kpis">
        <RouterLink :to="links.active" class="kpi">
          <span>{{ isOwner ? t('agencyWork.kpi.inProgress') : t('agencyWork.kpi.myEvents') }}</span>
          <strong>{{ home.kpis.activeEvents }}</strong>
          <small>{{ isOwner ? activeNote : t('agencyWork.kpi.leadOrAssistant') }}</small>
        </RouterLink>

        <RouterLink :to="links.soon(home.riskWindowDays)" class="kpi">
          <span>{{ t('agencyWork.kpi.soon', { days: home.riskWindowDays }) }}</span>
          <strong>{{ home.kpis.activeEventsSoon }}</strong>
          <small>{{ soonNote }}</small>
        </RouterLink>

        <RouterLink :to="links.overdue" :class="['kpi', { danger: overdueFigure > 0 }]">
          <span>{{ isOwner ? t('agencyWork.kpi.overdue') : t('agencyWork.kpi.myOverdue') }}</span>
          <strong>{{ overdueFigure }}</strong>
          <small>{{ overdueNote }}</small>
        </RouterLink>

        <RouterLink v-if="isOwner" :to="links.overBudget" :class="['kpi', { warn: home.kpis.overBudgetEvents > 0 }]">
          <span>{{ t('agencyWork.kpi.overBudget') }}</span>
          <strong>{{ home.kpis.overBudgetEvents ?? 0 }}</strong>
          <small>{{ t('agencyWork.kpi.overBudgetNote') }}</small>
        </RouterLink>
        <button v-else type="button" :class="['kpi', { warn: home.kpis.awaitingRsvp > 0 }]" @click="scrollTo('agency-awaiting')">
          <span>{{ t('agencyWork.kpi.noRsvp') }}</span>
          <strong>{{ home.kpis.awaitingRsvp }}</strong>
          <small>{{ awaitingNote }}</small>
        </button>
      </div>

      <AgencyToday :kpis="home.kpis" :is-owner="isOwner" :lang="lang" />

      <div class="section-line">
        <div>
          <h2>{{ isOwner ? t('agencyWork.home.attentionTitle') : t('agencyWork.home.priorityTitle') }}</h2>
          <p>{{ t('agencyWork.home.attentionLine') }}</p>
        </div>
        <RouterLink :to="`/${lang}/agency/tasks`">{{ t('agencyWork.home.allTasks') }} →</RouterLink>
      </div>

      <div class="two-col">
        <AgencyAttentionPanel :items="home.attention" :events="home.events" :window-days="home.riskWindowDays" :all-link="links.risk" />
        <AgencyDeadlinesPanel v-model:range="range" :items="home.deadlines" :today="home.today" />
      </div>

      <div class="section-line">
        <div>
          <h2 id="agency-active-events">{{ t('agencyWork.home.upcomingEvents') }}</h2>
          <p>{{ t('agencyWork.home.upcomingEventsHint') }}</p>
        </div>
        <RouterLink :to="`/${lang}/agency/events`">{{ t('agencyWork.home.openEvents') }} →</RouterLink>
      </div>

      <section class="card events-card" aria-labelledby="agency-active-events">
        <AgencyEventsTable :rows="home.events" :is-owner="isOwner" :risk-window-days="home.riskWindowDays" />
      </section>

      <div class="lower">
        <AgencyTeamPanel v-if="isOwner && home.team" :team="home.team" />
        <AgencyNextSteps v-else :rows="home.events" />
        <AgencyVendorDecisions :decisions="home.vendorDecisions" />
        <AgencyBudgetPanel v-if="isOwner && home.budget" :budget="home.budget" />
        <AgencyAwaitingGuests v-else :rows="home.events" />
      </div>
    </template>
  </div>
</template>

<script setup>
/**
 * The agency home (2026 design, "Табла на агенцијата").
 *
 * <p>One page for both people who work in the agency, drawn from one request.
 * The owner's version answers "what needs the agency today": every active
 * event, who is carrying it, the team's load and the money. A member's answers
 * "what needs me today": the events they are on, the overdue work that is
 * theirs, their next step on each — and nothing about colleagues' workloads or
 * the budgets, which the server does not send them in the first place.
 */
import { computed, onMounted, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRoute, useRouter } from 'vue-router'
import EmptyDashboard from '@/components/dashboard/EmptyDashboard.vue'
import PageHead from '@/components/dashboard/shell/PageHead.vue'
import TransferOffer from '@/components/agency/TransferOffer.vue'
import DraftImportCard from '@/components/agency/DraftImportCard.vue'
import NewAgencyEventDialog from '@/components/agency/NewAgencyEventDialog.vue'
import AgencyToday from '@/components/agency/AgencyToday.vue'
import AgencyAttentionPanel from '@/components/agency/AgencyAttentionPanel.vue'
import AgencyDeadlinesPanel from '@/components/agency/AgencyDeadlinesPanel.vue'
import AgencyEventsTable from '@/components/agency/AgencyEventsTable.vue'
import AgencyTeamPanel from '@/components/agency/AgencyTeamPanel.vue'
import AgencyNextSteps from '@/components/agency/AgencyNextSteps.vue'
import AgencyVendorDecisions from '@/components/agency/AgencyVendorDecisions.vue'
import AgencyBudgetPanel from '@/components/agency/AgencyBudgetPanel.vue'
import AgencyAwaitingGuests from '@/components/agency/AgencyAwaitingGuests.vue'
import { agencyWorkspaceService } from '@/services/agencyWorkspace.service'
import { boardLinks } from '@/utils/agencyBoardLinks'
import { formatDay } from '@/utils/agencyFormat'
import { getErrorMessage } from '@/services/apiError'
import { useOpenAgencyEvent } from '@/composables/useOpenAgencyEvent'
import { useAgencyRole } from '@/composables/useAgencyRole'

const { t, locale } = useI18n()
const route = useRoute()
const router = useRouter()
const { openEvent } = useOpenAgencyEvent()
const { isOwner, mayCreateEvents } = useAgencyRole()

const lang = computed(() => route.params.lang || 'mk')
const links = computed(() => boardLinks(lang.value, isOwner.value))
const creating = ref(false)

const home = ref(null)
const range = ref(7)
const loading = ref(false)
const error = ref('')

async function load() {
  loading.value = true
  error.value = ''
  try {
    const response = await agencyWorkspaceService.home(range.value)
    home.value = response?.data?.data ?? response?.data ?? null
  } catch (failure) {
    error.value = getErrorMessage(failure)
  } finally {
    loading.value = false
  }
}

onMounted(load)
watch(range, load)

/**
 * A brand-new agency, a member not yet put on anything, or drafts alone. Only an
 * answer can say so: a failed request leaves `home` empty and shows the error (AG-43).
 */
const isEmpty = computed(() => {
  if (!home.value || home.value.events.length) return false
  const { events: known = 0, drafts = 0 } = home.value.kpis
  return drafts > 0 || (!known && !home.value.deadlines.length)
})

/** The rows come nearest first; one without a date or already over is not next. */
const nextEvent = computed(() => home.value?.events.find((row) => row.date && row.daysUntil >= 0))

const overdueFigure = computed(() =>
  isOwner.value ? home.value.kpis.overdueTasks : home.value.kpis.myOverdueTasks ?? 0,
)

/** "10 Ивана · 5 Маја · 0 без одговорен" — the owner's split of the same number. */
const overdueNote = computed(() => {
  if (!isOwner.value) return t('agencyWork.kpi.myOverdueNote', { n: home.value.kpis.overdueTasks })
  const team = home.value.team
  if (!team) return ''
  const people = team.members
    .filter((member) => member.overdueTasks > 0)
    .map((member) => `${member.overdueTasks} ${firstName(member.name)}`)
  return [...people, t('agencyWork.kpi.unassignedCount', { n: team.unassignedOverdue })].join(' · ')
})

/** Drafts are not in the figure, so they are named beside it. */
const activeNote = computed(() => {
  const { drafts = 0, activeEventsSoon } = home.value.kpis
  return drafts
    ? t('agencyScreens.reports.kpiActiveNote', { n: drafts }, drafts)
    : t('agencyWork.kpi.nextDays', { n: activeEventsSoon, days: home.value.riskWindowDays })
})

function continueDraft() {
  if (home.value.kpis.drafts === 1 && home.value.kpis.draftId) openEvent({ eventId: home.value.kpis.draftId })
  else router.push(`/${lang.value}/agency/events?status=DRAFT`)
}

/** "16 за Марија & Филип" — where most of the unanswered invitations are. */
const awaitingNote = computed(() => {
  const worst = [...home.value.events].sort((a, b) => b.awaitingCount - a.awaitingCount)[0]
  return worst?.awaitingCount ? t('agencyWork.kpi.awaitingMost', { n: worst.awaitingCount, name: worst.name }) : ''
})

/** The nearest event inside the agency's risk window, by name — the design's note under "next N days". */
const soonNote = computed(() => {
  const nearest = home.value.events.find((row) => row.daysUntil != null && row.daysUntil <= home.value.riskWindowDays)
  return nearest ? nearest.name : t('agencyWork.kpi.nothingSoon', { days: home.value.riskWindowDays })
})

function firstName(fullName) {
  return (fullName || '').split(' ')[0] || ''
}

function scrollTo(id) {
  document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' })
}
</script>

<style scoped>
.next-event {
  display: none;
}

@media (max-width: 860px) {
  .next-event {
    display: grid;
    gap: 2px;
    width: 100%;
    margin-bottom: 16px;
    padding: 14px 18px;
    color: var(--ink);
    font: inherit;
    text-align: start;
    overflow-wrap: anywhere;
    cursor: pointer;
  }

  .next-event small,
  .next-event span {
    color: var(--ink-2);
    font-size: 14px;
  }
}

/* `.kpis`, `.kpi`, `.card` and `.card-head` are the design's, in `ivy/dash.css`. */
.kpi {
  border: 1px solid var(--line);
  text-align: left;
  font: inherit;
  color: inherit;
  cursor: pointer;
  transition: transform 0.15s, border-color 0.15s;
}

.kpi:hover {
  transform: translateY(-2px);
  border-color: var(--moss);
  text-decoration: none;
}

.kpi.danger strong {
  color: var(--rose-ink);
}

.kpi.warn strong {
  color: var(--gold-deep);
}

.two-col {
  display: grid;
  grid-template-columns: minmax(0, 1.25fr) minmax(320px, 0.85fr);
  gap: 16px;
  margin-bottom: 16px;
}

.events-card {
  margin-bottom: 16px;
  padding: 6px 18px;
}

.section-line {
  display: flex;
  justify-content: space-between;
  align-items: flex-end;
  gap: 12px;
  margin: 24px 0 12px;
}

.section-line h2 {
  margin: 0;
  font-size: 22px;
}

.section-line p {
  margin: 3px 0 0;
  color: var(--ink-3);
  font-size: 13px;
}

.section-line a {
  color: var(--ivy);
  font-size: 13.5px;
  font-weight: 700;
  white-space: nowrap;
}

.lede {
  margin-top: 4px;
  color: var(--ink-3);
  font-size: 13px;
}

.lower {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 16px;
}

.failed {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 12px;
  margin-bottom: 16px;
}

.error {
  margin: 0;
  color: var(--rose-ink);
}

.loading {
  color: var(--ink-3);
}

@media (max-width: 1180px) {
  .lower {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}

@media (max-width: 900px) {
  .two-col,
  .lower {
    grid-template-columns: 1fr;
  }
}
</style>
