<template>
  <div class="approvals">
    <PageHeader :title="t('approvals.title')" :subtitle="t('approvals.subtitle')">
      <template v-if="isAgencyStaff" #actions>
        <button type="button" class="btn btn-primary" :disabled="!approvers.length" data-testid="approval-ask" @click="ask(null)">{{ t('approvals.ask') }}</button>
      </template>
    </PageHeader>

    <p v-if="error" class="error" role="alert">{{ error }}</p>
    <p v-if="isAgencyStaff && loaded && !approvers.length" class="nobody" data-testid="approval-nobody">{{ t('approvals.nobody') }}</p>

    <ul class="list">
      <li v-for="item in items" :key="item.id" :class="{ old: item.superseded }" data-testid="approval-row">
        <div class="head">
          <h2>{{ title(item) }} <small>{{ t('offers.version', { n: item.version }) }}</small></h2>
          <span class="state" :class="tone(item)">{{ state(item) }}</span>
        </div>
        <p v-if="item.changed && !item.superseded" class="warn">{{ t(item.status === 'APPROVED' ? 'approvals.changedAfter' : 'approvals.changedWaiting') }}</p>
        <p v-if="item.note" class="long">{{ item.note }}</p>
        <p class="quiet">{{ facts(item) }}</p>
        <p v-if="item.comment" class="comment">{{ item.comment }}</p>

        <ApprovalContent v-if="shown[item.id]" :kind="item.kind" :content="shown[item.id]" :approval="item.id" />
        <p class="acts">
          <button v-if="item.kind" type="button" class="btn btn-ghost btn-sm" :disabled="busy" :aria-expanded="!!shown[item.id]" @click="look(item)">{{ t(shown[item.id] ? 'approvals.hide' : 'approvals.look') }}</button>
          <button v-if="isAgencyStaff && item.kind && again(item)" type="button" class="btn btn-ghost btn-sm" :disabled="busy || !approvers.length" @click="ask(item)">{{ t('approvals.newVersion') }}</button>
        </p>
        <ApprovalAnswer v-if="item.mine" may :busy="busy" @answer="(yes, comment) => decide(item, yes, comment)" />
      </li>
    </ul>
    <EmptyState v-if="loaded && !items.length" tone="no-results" :title="t('approvals.empty')" />

    <AskApprovalDialog v-if="isAgencyStaff" :open="asking" :event-id="eventId" :approvers="approvers" :again="repeated" @close="asking = false" @sent="sent" />
  </div>
</template>

<script setup>
/** What the client was asked to approve, version by version. The agency asks and reads; the couple whose event it is answers here (AG-77). */
import { computed, onMounted, reactive, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRoute } from 'vue-router'
import AskApprovalDialog from '@/components/agency/AskApprovalDialog.vue'
import ApprovalAnswer from '@/components/clientspace/ApprovalAnswer.vue'
import ApprovalContent from '@/components/clientspace/ApprovalContent.vue'
import EmptyState from '@/components/ui/EmptyState.vue'
import PageHeader from '@/components/ui/PageHeader.vue'
import { dayText, momentText } from '@/composables/useAdminNames'
import { useAuthUser } from '@/composables/useAuthUser'
import { localToday } from '@/composables/useLeadPipeline'
import { getErrorMessage } from '@/services/apiError'
import { hasRole } from '@/services/auth.service'
import { crmService } from '@/services/crm.service'

const { t, locale } = useI18n()
const route = useRoute()
const { eventId: currentEventId } = useAuthUser()
const isAgencyStaff = computed(() => hasRole('AGENCY') || hasRole('AGENCY_MEMBER'))
const eventId = currentEventId.value

const items = ref([])
const approvers = ref([])
const loaded = ref(false)
const shown = reactive({})
const error = ref('')
const busy = ref(false)
const asking = ref(false)
const repeated = ref(null)

const isOpen = (item) => item.status === 'PENDING' && !item.superseded
const isLate = (item) => isOpen(item) && item.dueDate && item.dueDate < localToday()
const title = (item) => (item.kind === 'CONCEPT' ? `${t('approvals.kind.CONCEPT')}: ${item.title}` : item.kind ? t(`approvals.kind.${item.kind}`) : item.title)
const state = (item) => t(item.superseded && item.status === 'PENDING' ? 'approvals.superseded' : isLate(item) ? 'approvals.overdue' : `approvals.status${item.status}`)
const tone = (item) => (item.superseded && item.status === 'PENDING' ? '' : isLate(item) || item.status === 'REJECTED' ? 'bad' : item.status === 'APPROVED' ? 'good' : '')
/** Only the latest of each kind can be followed by a new one. */
const again = (item) => items.value.find((one) => one.kind === item.kind && one.itemId === item.itemId)?.id === item.id
const facts = (item) => [
  item.approver && t('approvals.askedOf', { name: item.approver }),
  t('approvals.askedOn', { at: momentText(item.askedAt, locale.value) }),
  item.decidedAt ? t(item.status === 'APPROVED' ? 'approvals.approvedAt' : 'approvals.returnedAt', { at: momentText(item.decidedAt, locale.value) }) : item.dueDate && t('approvals.dueOn', { date: dayText(item.dueDate, locale.value) }),
].filter(Boolean).join(' · ')

onMounted(async () => {
  await run(load)
  // Sent here from the inspiration board (AG-81).
  if (route.query.concept && isAgencyStaff.value && approvers.value.length) {
    repeated.value = { kind: 'CONCEPT', itemId: route.query.concept }
    asking.value = true
  }
})

async function load() {
  const [list, people] = await Promise.all([crmService.approvals(eventId), isAgencyStaff.value ? crmService.approvers(eventId) : null])
  items.value = list?.data ?? []
  approvers.value = people?.data ?? []
  loaded.value = true
}

async function run(what) {
  busy.value = true
  error.value = ''
  try {
    await what()
  } catch (failure) {
    error.value = getErrorMessage(failure)
  } finally {
    busy.value = false
  }
}

const contentOf = async (item) => (await crmService.approvalContent(item.id))?.data ?? null

function look(item) {
  if (shown[item.id]) delete shown[item.id]
  else run(async () => { shown[item.id] = await contentOf(item) })
}

/** The words of the last menu are the start of the next one. */
async function ask(item) {
  await run(async () => {
    repeated.value = item && { kind: item.kind, itemId: item.itemId, text: item.kind === 'MENU' ? (await contentOf(item))?.text : null }
    asking.value = true
  })
}

async function sent() {
  asking.value = false
  await run(load)
}

/** Answered or replaced meanwhile: the list then says what it is now. */
function decide(item, yes, comment) {
  return run(async () => {
    try {
      await crmService.decideApproval(item.id, yes, comment)
    } finally {
      await load()
    }
  })
}
</script>

<style scoped>
.approvals { display: grid; grid-template-columns: minmax(0, 1fr); gap: 14px; }
.approvals p { margin: 0; overflow-wrap: anywhere; }
.list { display: grid; gap: 12px; margin: 0; padding: 0; list-style: none; }
.list > li { display: grid; grid-template-columns: minmax(0, 1fr); gap: 10px; padding: 16px; border: 1px solid var(--line, #ddd); border-radius: 14px; background: var(--card); }
.list > li.old { border-style: dashed; }
.head { display: flex; flex-wrap: wrap; align-items: baseline; justify-content: space-between; gap: 6px 12px; }
.head h2 { margin: 0; font-size: 18px; }
.head small, .quiet { color: var(--ink-3); font-size: 14px; font-weight: 400; }
.state { font-weight: 600; }
.state.good { color: var(--success); }
.state.bad, .warn, .error { color: var(--error); }
.warn, .error { font-weight: 600; }
.nobody { padding: 14px 16px; border: 1px solid var(--line, #ddd); border-radius: 12px; }
.long, .comment { white-space: pre-line; }
.comment { padding-left: 12px; border-left: 3px solid var(--line, #ddd); }
.acts { display: flex; flex-wrap: wrap; gap: 10px; }
</style>
