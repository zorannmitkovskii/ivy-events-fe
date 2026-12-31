<template>
  <div class="pipeline-page">
    <PageHead :title="t('agencyScreens.clients.title')" :subtitle="t('agencyScreens.clients.subtitle')">
      <template #actions>
        <button v-if="mayEditClients && tab === 'clients'" type="button" class="btn btn-ghost btn-sm" data-testid="client-new" @click="newClient = true">
          + {{ t('clientCard.new') }}
        </button>
        <button v-if="mayEditClients" type="button" class="btn btn-primary btn-sm" @click="openForm(null)">
          + {{ t('agencyScreens.clients.newInquiry') }}
        </button>
      </template>
    </PageHead>

    <div class="kpis">
      <div class="kpi">
        <span>{{ t('agencyScreens.clients.kpiAll') }}</span>
        <strong>{{ openCount }}</strong>
        <small>{{ t('agencyScreens.clients.kpiAllNote') }}</small>
      </div>
      <div class="kpi">
        <span>{{ t('agencyScreens.clients.kpiNew') }}</span>
        <strong>{{ byStage.INQUIRY.length }}</strong>
        <small>{{ t('agencyScreens.clients.kpiNewNote') }}</small>
      </div>
      <div :class="['kpi', { caution: byStage.PROPOSAL.length > 0 }]">
        <span>{{ t('agencyScreens.clients.kpiProposals') }}</span>
        <strong>{{ byStage.PROPOSAL.length }}</strong>
        <small>{{ t('agencyScreens.clients.kpiProposalsNote') }}</small>
      </div>
      <div class="kpi">
        <span>{{ t('agencyScreens.clients.kpiWon') }}</span>
        <strong>{{ byStage.WON.length }}</strong>
        <small>{{ t('agencyScreens.clients.kpiWonNote') }}</small>
      </div>
    </div>

    <p v-if="error && !formOpen && !losing" class="error" role="alert">{{ error }}</p>
    <p v-if="!mayEditClients" class="quiet" data-testid="clients-read-only">{{ t('memberAccess.clientsReadOnly') }}</p>

    <LeadDialog
      :open="formOpen" :lead="editing" :client="askingAgain" :people="people" :amounts="seesAmounts" :currency="currency"
      :busy="saving" :error="formOpen ? error || '' : ''" @close="formOpen = false" @save="saveLead"
    />

    <div class="view-switch" role="group" :aria-label="t('clientCard.view')">
      <button v-for="one in ['requests', 'clients']" :key="one" type="button" :class="{ on: tab === one }" :aria-pressed="tab === one" :data-testid="`tab-${one}`" @click="tab = one">{{ t(`clientCard.tabs.${one}`) }}</button>
    </div>

    <ClientDirectory v-if="tab === 'clients'" ref="directory" :may-edit="mayEditClients" :is-owner="isOwner" @open="showCard" />
    <ClientCardDialog
      :client-id="cardId" :creating="newClient" :may-edit="mayEditClients" :may-create-events="mayCreateEvents" :sees-amounts="seesAmounts" :people="people"
      @close="closeCard" @opened="showCard" @changed="refresh" @request="askAgain" @event="planAgain"
    />

    <template v-if="tab === 'requests'">
    <div class="section-line">
      <div>
        <h2>{{ t('agencyScreens.clients.pipeline') }}</h2>
        <p>{{ t('agencyScreens.clients.pipelineHint') }}</p>
      </div>
    </div>

    <section class="card board-card">
      <div class="board">
        <section v-for="stage in LEAD_STAGES" :key="stage" class="lane">
          <h3>
            {{ t(`crm.stage${stage}`) }}
            <span class="pill slate">{{ byStage[stage].length }}</span>
          </h3>

          <article v-for="lead in byStage[stage]" :key="lead.id" class="lead-card" v-bind="marks(lead.id)">
            <b class="lead-name">{{ lead.name }}</b>
            <button v-if="lead.clientId" type="button" class="link-btn lead-edit" :data-testid="`card-${lead.id}`" @click="showCard(lead.clientId)">
              {{ lead.clientName && lead.clientName !== lead.name ? lead.clientName : t('clientCard.open') }}
            </button>
            <small v-if="lead.eventType || lead.expectedDate">{{ whatAndWhen(lead) }}</small>
            <small v-if="lead.contactPhone || lead.contactEmail" class="contact">
              <a v-if="lead.contactPhone" :href="`tel:${lead.contactPhone.replace(/[^+\d]/g, '')}`">{{ lead.contactPhone }}</a>
              <a v-if="lead.contactEmail" :href="`mailto:${lead.contactEmail}`">{{ lead.contactEmail }}</a>
            </small>
            <small v-if="ownerName(lead)">{{ t('crm.form.owner') }}: {{ ownerName(lead) }}</small>
            <small v-if="lead.source">{{ t('crm.source') }}: {{ lead.source }}</small>
            <small v-if="lead.nextAction" :class="{ due: isDue(lead) }">
              {{ lead.nextAction }}<span v-if="lead.nextActionAt"> · {{ formatDay(lead.nextActionAt, locale) }}</span>
            </small>
            <small v-else-if="isOpen(lead)" class="quiet">{{ t('crm.noAction') }}</small>

            <!--
              The fee and the budget are shown as two lines and never summed. An
              agency that adds them believes it is five times its size.
            -->
            <small v-if="lead.expectedValue" class="fee">{{ t('crm.fee') }}: {{ money(lead.expectedValue) }}</small>
            <small v-if="lead.estimatedBudget" class="fee">{{ t('crm.budget') }}: {{ money(lead.estimatedBudget) }}</small>

            <small v-if="lead.lostReason" class="quiet">
              {{ t(`crm.lost${lead.lostReason}`) }}<span v-if="lead.lostNote"> — {{ lead.lostNote }}</span>
            </small>

            <button v-if="isOpen(lead) && mayEditClients" type="button" class="link-btn lead-edit" :disabled="busyLeadId === lead.id" @click="openForm(lead)">{{ t('crm.form.change') }}</button>
            <button type="button" class="link-btn lead-edit" :data-testid="`talks-${lead.id}`" @click="talkingId = lead.id">{{ t('leadTalks.open') }}</button>
            <button type="button" class="link-btn lead-edit" :data-testid="`offers-${lead.id}`" @click="offeringId = lead.id">{{ t('offers.open') }}</button>
            <button v-if="mayEditClients" type="button" class="link-btn lead-edit" :data-testid="`message-${lead.id}`" @click="writingId = lead.id">{{ t('clientMessage.open') }}</button>
            <div v-if="isOpen(lead) && mayEditClients" class="lead-actions">
              <select
                :value="lead.stage"
                :disabled="busyLeadId === lead.id"
                :aria-label="t('crm.moveTo')"
                @change="onMove(lead, $event.target.value)"
              >
                <option v-for="option in MOVABLE" :key="option" :value="option">{{ t(`crm.stage${option}`) }}</option>
              </select>
              <button class="link-btn" :disabled="busyLeadId === lead.id" @click="winning = lead">{{ t('crm.win') }}</button>
              <button class="link-btn" :disabled="busyLeadId === lead.id" @click="startLosing(lead)">{{ t('crm.lose') }}</button>
            </div>

            <router-link v-else-if="lead.convertedEventId" class="link-btn"
                         :to="`/dashboard/overview?eventId=${lead.convertedEventId}`">
              {{ t('crm.openEvent') }} →
            </router-link>
          </article>

          <p v-if="!byStage[stage].length" class="lane-empty">{{ t('crm.emptyColumn') }}</p>
        </section>
      </div>
    </section>


    <AgencyInvitesPanel v-if="isOwner" ref="invitePanel" kind="CLIENT" />

    <!-- A loss with no reason teaches nobody anything, so the reason is asked
         for rather than assumed. -->
    <BaseModal :open="!!losing" :title="t('crm.loseHeading', { name: losing?.name })" @close="losing = null">
      <form id="lose-form" class="lose-form" @submit.prevent="confirmLoss">
        <select v-model="lossReason" required :aria-label="t('crm.lostReason')">
          <option value="" disabled>{{ t('crm.pickReason') }}</option>
          <option v-for="reason in LOST_REASONS" :key="reason" :value="reason">{{ t(`crm.lost${reason}`) }}</option>
        </select>
        <input v-model="lossNote" type="text" :placeholder="t('crm.lostNote')" :aria-label="t('crm.lostNote')" maxlength="300" />
        <p v-if="error" class="error" role="alert">{{ error }}</p>
      </form>
      <template #footer>
        <button class="dialog-btn" type="button" @click="losing = null">{{ t('common.cancel') }}</button>
        <button class="dialog-btn dialog-btn--main" type="submit" form="lose-form" :disabled="!lossReason || !!busyLeadId">{{ t('crm.confirmLoss') }}</button>
      </template>
    </BaseModal>

    <!--
      "What are we dropping?" — the leads whose next step is late, then the
      ones nobody has given a next step. Before, this sat above the board as
      two sentences; the design gives it a panel of its own.
    -->
    <div class="section-line">
      <div>
        <h2>{{ t('agencyScreens.clients.followUp') }}</h2>
        <p>{{ t('agencyScreens.clients.followUpHint') }}</p>
      </div>
    </div>
    <section class="card">
      <p v-if="overdue.length" class="summary warn">{{ t('crm.overdue', { count: overdue.length }) }}</p>
      <p v-if="missingNextAction.length" class="summary">{{ t('crm.noNextAction', { count: missingNextAction.length }) }}</p>
      <ul v-if="overdue.length || missingNextAction.length" class="lines">
        <li v-for="lead in overdue" :key="`o-${lead.id}`" class="line">
          <div>
            <button type="button" class="link-btn" @click="talkingId = lead.id">{{ lead.name }}</button>
            <small>{{ [lead.nextAction, formatDay(lead.nextActionAt, locale)].filter(Boolean).join(' · ') }}</small>
          </div>
          <span v-if="lead.nextActionAt === localToday()" class="pill amber">{{ t('leadTalks.today') }}</span>
          <span v-else class="pill red">{{ t('agencyScreens.clients.late') }}</span>
        </li>
        <li v-for="lead in missingNextAction" :key="`m-${lead.id}`" class="line">
          <div>
            <button type="button" class="link-btn" @click="talkingId = lead.id">{{ lead.name }}</button>
            <small>{{ t(`crm.stage${lead.stage}`) }}</small>
          </div>
          <span class="pill amber">{{ t('crm.noAction') }}</span>
        </li>
      </ul>
      <p v-else class="lane-empty">{{ t('agencyScreens.clients.nothingDropped') }}</p>
    </section>
    </template>
    <LeadTalksDialog :lead="talking" :may-edit="mayEditClients" @close="talkingId = ''" @changed="load" />
    <ClientMessageDialog :lead="writing" :language="locale" @close="writingId = ''" />
    <ProposalsDialog :lead="offering" :may-write="mayEditClients && seesAmounts" :currency="currency" @close="offeringId = ''" @changed="load" />
    <NewAgencyEventDialog :open="!!winning || !!planningFor" :client="winning" :regular="planningFor" @close="winning = planningFor = null" @won="refresh" @invite="inviteCouple" />
  </div>
</template>

<script setup>
/**
 * The agency's clients (2026 agency design, "Клиенти"): four counts, the
 * pipeline by stage, and the leads that are being dropped.
 *
 * <p>Presentation only changed. The stages, the win and lose actions and the
 * loss reasons are the pipeline's own, driven by {@link useLeadPipeline}.
 */
import PageHead from '@/components/dashboard/shell/PageHead.vue'
import AgencyInvitesPanel from '@/components/agency/AgencyInvitesPanel.vue'
import { useAgencyRole } from '@/composables/useAgencyRole'
import BaseModal from '@/components/ui/BaseModal.vue'
import NewAgencyEventDialog from '@/components/agency/NewAgencyEventDialog.vue'
import LeadTalksDialog from '@/components/agency/LeadTalksDialog.vue'
import ClientMessageDialog from '@/components/agency/ClientMessageDialog.vue'
import ProposalsDialog from '@/components/agency/ProposalsDialog.vue'
import LeadDialog from '@/components/agency/LeadDialog.vue'
import ClientDirectory from '@/components/agency/ClientDirectory.vue'
import ClientCardDialog from '@/components/agency/ClientCardDialog.vue'
import { crmService } from '@/services/crm.service'
import { computed, onMounted, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRoute, useRouter } from 'vue-router'
import useLeadPipeline, { LEAD_STAGES, localToday } from '@/composables/useLeadPipeline'
import { useLinkedRow } from '@/composables/useLinkedRow'
import { useAgencyPreferences } from '@/composables/useAgencyPreferences'
import { formatDay, formatMoney } from '@/utils/agencyFormat.js'

/** WON and LOST are reached through their own actions — winning creates an
 *  event and losing asks for a reason, and neither is a dropdown change. */
const MOVABLE = ['INQUIRY', 'CONSULTATION', 'PROPOSAL']

const LOST_REASONS = ['PRICE', 'AVAILABILITY', 'COMPETITOR', 'CANCELLED', 'NO_RESPONSE', 'OTHER']

const { t, locale } = useI18n()

// Inviting is the owner's; the server refuses a member too.
const { isOwner, mayEditClients, mayCreateEvents, seesAmounts } = useAgencyRole()

/** A lead's fee is drawn in the agency's own currency, from its settings. */
const { currency, load: loadPreferences } = useAgencyPreferences()
loadPreferences()
const {
  leads, byStage, overdue, missingNextAction, error, busyLeadId,
  load, create, update, moveTo, lose,
} = useLeadPipeline()

// The view and the open card stand in the address, so coming back from an event finds the same card (AG-68).
const route = useRoute()
const router = useRouter()
const inAddress = (changes) => router.replace({ query: Object.fromEntries(
  Object.entries({ ...route?.query, ...changes }).filter(([, value]) => value)) })
const tab = computed({
  get: () => (route?.query?.view === 'clients' ? 'clients' : 'requests'),
  set: (next) => inAddress({ view: next === 'clients' ? next : '', lead: '' }),
})
const cardId = computed(() => (typeof route?.query?.client === 'string' ? route.query.client : ''))
const directory = ref(null)
const newClient = ref(false)
/** The client whose card a new request or event was started from. */
const askingAgain = ref(null)
const planningFor = ref(null)

function showCard(id) {
  newClient.value = false
  inAddress({ client: id })
}
function closeCard() {
  newClient.value = false
  if (cardId.value) inAddress({ client: '' })
}
function refresh() {
  load()
  directory.value?.load()
}
function askAgain(client) {
  closeCard()
  openForm(null)
  askingAgain.value = client
}
function planAgain(client) {
  closeCard()
  planningFor.value = client
}

const { marks } = useLinkedRow('lead', computed(() => leads.value.length > 0))

const people = ref([])
const formOpen = ref(false)
const editing = ref(null)
const saving = ref(false)

/** Whose talks are open; read from the board, so the next step in the dialog is the one just agreed. */
const talkingId = ref('')
const talking = computed(() => leads.value.find((lead) => lead.id === talkingId.value) ?? null)

const writingId = ref('')
const writing = computed(() => leads.value.find((lead) => lead.id === writingId.value) ?? null)
const offeringId = ref('')
const offering = computed(() => leads.value.find((lead) => lead.id === offeringId.value) ?? null)

const losing = ref(null)
/** The client whose event is being chosen; nothing is won until that is confirmed. */
const winning = ref(null)
const invitePanel = ref(null)

/** Everything still in play — won and lost leads are history, not pipeline. */
const openCount = computed(() => ['INQUIRY', 'CONSULTATION', 'PROPOSAL'].reduce((n, stage) => n + byStage.value[stage].length, 0))
const lossReason = ref('')
const lossNote = ref('')

onMounted(() => {
  load()
  loadPeople()
})

/** The board is worth reading without the names; then nobody is offered as responsible either. */
async function loadPeople() {
  try {
    const response = await crmService.leadTeam()
    people.value = response?.data ?? []
  } catch {
    people.value = []
  }
}

const isOpen = (lead) => lead.stage !== 'WON' && lead.stage !== 'LOST'

function isDue(lead) {
  return isOpen(lead) && lead.nextActionAt
    && lead.nextActionAt <= localToday()
}

function money(amount) {
  return formatMoney(amount, currency.value, locale.value)
}

const ownerName = (lead) => people.value.find((person) => person.id === lead.ownerId)?.name

const whatAndWhen = (lead) => [lead.eventType && t(`eventTypes.${lead.eventType}`), lead.expectedDate && formatDay(lead.expectedDate, locale.value)]
  .filter(Boolean).join(' · ')

function openForm(lead) {
  error.value = null
  editing.value = lead
  askingAgain.value = null
  formOpen.value = true
}

/** Stays open when it was refused: what was typed is not lost. */
async function saveLead(details) {
  saving.value = true
  const saved = editing.value ? await update(editing.value.id, details) : await create(details)
  saving.value = false
  if (!saved) return
  formOpen.value = false
  directory.value?.load()
}

const onMove = (lead, stage) => moveTo(lead.id, stage)

/** The couple says yes to the link themselves; their client is connected once they have. */
function inviteCouple(lead) {
  winning.value = null
  invitePanel.value?.focus(lead?.contactEmail)
}

function startLosing(lead) {
  losing.value = lead
  lossReason.value = ''
  error.value = null
  lossNote.value = ''
}

async function confirmLoss() {
  const lost = await lose(losing.value.id, lossReason.value, lossNote.value)
  if (lost) losing.value = null
}
</script>

<style scoped src="../../components/agency/agency-panels.css"></style>

<style scoped>
/* `.kpis`, `.kpi` and `.card` are the design's, in `ivy/dash.css`. */
.kpi.caution strong {
  color: var(--gold-deep);
}

.view-switch { display: inline-flex; margin-top: 20px; border: 1px solid var(--line); border-radius: 9px; overflow: hidden; }
.view-switch button { min-height: 44px; padding: 7px 18px; border: 0; background: var(--card); color: var(--ink-2); font-size: 15px; }
.view-switch button.on { background: var(--ivy); color: var(--on-ivy); }
.view-switch ~ .card { margin-top: 14px; }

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

.lose-form input,
.lose-form select,
.lead-actions select {
  min-height: 36px;
  padding: 6px 10px;
  border: 1px solid var(--line);
  border-radius: 8px;
  background: var(--card);
  font: inherit;
  font-size: 13.5px;
}

.board-card {
  padding: 0;
  overflow-x: auto;
}

.board {
  display: grid;
  grid-template-columns: repeat(5, minmax(220px, 1fr));
}

.lane {
  min-width: 0;
  padding: 16px;
  border-right: 1px solid var(--line);
}

.lane:last-child {
  border-right: 0;
}

.lane h3 {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin: 0 0 12px;
  font-size: 16px;
}

.lead-card {
  display: flex;
  flex-direction: column;
  gap: 3px;
  margin-bottom: 10px;
  padding: 12px;
  border: 1px solid var(--line);
  border-radius: 10px;
  background: var(--paper);
}

.lead-card small {
  color: var(--ink-3);
  font-size: 12.5px;
}

.lead-card small.due {
  color: var(--gold-deep);
  font-weight: 600;
}

.lead-card small.quiet {
  color: var(--ink-4, var(--ink-3));
}

.lead-card .fee {
  color: var(--ink-2);
}

.lead-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  align-items: center;
  margin-top: 8px;
}

.link-btn {
  padding: 0;
  border: 0;
  background: none;
  color: var(--ivy);
  font-size: 13px;
  font-weight: 700;
}

.lane-empty {
  margin: 0;
  color: var(--ink-3);
  font-size: 13px;
}

.lose-form {
  display: grid;
  gap: 12px;
}

.lose-form input,
.lose-form select {
  width: 100%;
  min-height: 44px;
  font-size: 16px;
}

.lead-edit {
  align-self: flex-start;
  margin-top: 4px;
}

.contact {
  display: flex;
  flex-wrap: wrap;
  gap: 2px 10px;
}

.contact a {
  overflow-wrap: anywhere;
  color: inherit;
  text-decoration: underline;
}

.summary {
  margin: 0 0 6px;
  color: var(--ink-2);
  font-size: 13.5px;
}

.summary.warn {
  color: var(--gold-deep);
  font-weight: 600;
}

.error {
  color: var(--rose-ink);
}

/* The dialog is drawn outside the page, where the workspace's buttons have no style. */
.dialog-btn { min-height: 44px; padding: 0 20px; border: 1px solid var(--line, #ddd); border-radius: 999px; background: transparent; color: inherit; font: inherit; font-weight: 600; cursor: pointer; }
.dialog-btn--main { background: var(--brand); border-color: var(--brand); color: var(--on-ivy); }
.dialog-btn:disabled { opacity: 0.6; cursor: default; }
</style>
