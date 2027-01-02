<template>
  <div class="vendor-inbox">
    <PageHead :title="t('vendorWork.inbox.title')" :subtitle="t('vendorWork.inbox.subtitle')">
      <template #actions>
        <button type="button" class="btn btn-primary btn-sm" data-testid="enter-inquiry" @click="entering = true">{{ t('vendorWork.entry.open') }}</button>
      </template>
    </PageHead>
    <InquiryEntry :open="entering" :services="services" @close="entering = false" @saved="entered" />

    <div class="kpis">
      <div class="kpi">
        <span>{{ t('vendorWork.inbox.total') }}</span>
        <strong>{{ metrics?.received ?? '—' }}</strong>
        <small v-if="metrics">{{ medianLabel }}</small>
      </div>
      <div :class="['kpi', { danger: count('NEW') > 0 }]">
        <span>{{ t('vendorWork.workflow.NEW') }}</span>
        <strong>{{ count('NEW') ?? '—' }}</strong>
        <small>{{ t('vendorWork.inbox.newNote') }}</small>
      </div>
      <div class="kpi">
        <span>{{ t('vendorWork.workflow.IN_CONVERSATION') }}</span>
        <strong>{{ metrics ? count('IN_CONVERSATION') + count('ANSWERED') : '—' }}</strong>
        <small>{{ t('vendorWork.inbox.conversationNote') }}</small>
      </div>
      <div class="kpi">
        <span>{{ t('vendorWork.inbox.fromMicrosite') }}</span>
        <strong>{{ metrics ? metrics.bySource?.MICROSITE ?? 0 : '—' }}</strong>
        <small>{{ t('vendorWork.inbox.sourceNote') }}</small>
      </div>
    </div>

    <section class="card inbox-card">
      <div class="inbox-toolbar">
        <label class="field wide">
          <span>{{ t('vendorWork.inbox.search') }}</span>
          <input v-model="filters.q" type="search" :placeholder="t('vendorWork.inbox.searchPlaceholder')" />
        </label>
        <label class="field">
          <span>{{ t('vendorWork.inbox.status') }}</span>
          <select v-model="filters.workflow">
            <option value="">{{ t('vendorWork.inbox.allStatuses') }}</option>
            <option value="AWAITING">{{ t('vendorWork.kpi.awaitingReply') }}</option>
            <option v-for="status in WORKFLOW" :key="status" :value="status">{{ t(`vendorWork.workflow.${status}`) }}</option>
          </select>
        </label>
        <label class="field">
          <span>{{ t('vendorWork.inbox.source') }}</span>
          <select v-model="filters.source">
            <option value="">{{ t('vendorWork.inbox.allSources') }}</option>
            <option v-for="source in SOURCES" :key="source" :value="source">{{ t(`vendorWork.source.${source}`) }}</option>
          </select>
        </label>
        <label v-if="services.length" class="field">
          <span>{{ t('vendorWork.publicForm.service') }}</span>
          <select v-model="filters.service" data-testid="inbox-service">
            <option value="">{{ t('vendorWork.inbox.allServices') }}</option>
            <option v-for="service in services" :key="service" :value="service">{{ service }}</option>
          </select>
        </label>
        <label class="field">
          <span>{{ t('vendorWork.inbox.eventFrom') }}</span>
          <input v-model="filters.eventFrom" type="date" :max="filters.eventTo || undefined" data-testid="inbox-from" />
        </label>
        <label class="field">
          <span>{{ t('vendorWork.inbox.eventTo') }}</span>
          <input v-model="filters.eventTo" type="date" :min="filters.eventFrom || undefined" />
        </label>
      </div>

      <p v-if="error" class="error" role="alert">{{ error }}</p>

      <p v-if="filters.workflow === 'CLOSED' && lostLine" class="lost" data-testid="lost-line">{{ t('vendorWork.lost.title') }}: {{ lostLine }}</p>
      <div class="inbox">
        <div class="list" role="list">
          <p v-if="loading && !listed.length" class="empty">{{ t('common.loading') }}</p>
          <p v-else-if="!listed.length" class="empty">{{ t('vendorWork.inbox.none') }}</p>
          <button
            v-for="inquiry in listed"
            :key="inquiry.id"
            type="button"
            role="listitem"
            :class="['request', { active: inquiry.id === selectedId }]"
            :aria-current="inquiry.id === selectedId ? 'true' : null"
            @click="select(inquiry.id)"
          >
            <span>
              <b>{{ inquiry.organizerName || t('inbox.someone') }}</b>
              <small>{{ [inquiry.service || inquiry.eventType, day(inquiry.eventDate) || inquiry.period, inquiry.location].filter(Boolean).join(' · ') }}</small>
              <small>{{ t(`vendorWork.source.${inquiry.source || 'IVY'}`) }} · {{ day(inquiry.createdAt) }}</small>
            </span>
            <span :class="['pill', TONE[inquiry.workflowStatus]]">{{ t(`vendorWork.workflow.${inquiry.workflowStatus || 'NEW'}`) }}</span>
          </button>
          <div v-if="hasMore" class="more">
            <small class="muted">{{ t('listPager.shownOf', { shown: items.length, total }) }}</small>
            <button type="button" class="btn btn-ghost btn-xs" data-testid="inbox-more" :disabled="loadingMore" @click="loadMore">
              {{ loadingMore ? t('listPager.loadingMore') : t('listPager.showMore') }}
            </button>
          </div>
        </div>

        <div v-if="selected" class="detail">
          <div class="detail-head">
            <div>
              <h2>{{ selected.organizerName || t('inbox.someone') }}</h2>
              <span class="muted">{{ t(`vendorWork.source.${selected.source || 'IVY'}`) }} · {{ day(selected.createdAt) }}</span>
            </div>
            <span :class="['pill', TONE[selected.workflowStatus]]">{{ t(`vendorWork.workflow.${selected.workflowStatus || 'NEW'}`) }}</span>
          </div>

          <dl class="facts">
            <div><dt>{{ t('vendorWork.inbox.eventType') }}</dt><dd>{{ selected.eventType || '—' }}</dd></div>
            <div><dt>{{ t('vendorWork.inbox.date') }}</dt><dd>{{ day(selected.eventDate) || selected.period || '—' }}</dd></div>
            <div v-if="selected.service"><dt>{{ t('vendorWork.publicForm.service') }}</dt><dd>{{ selected.service }}</dd></div>
            <div><dt>{{ t('vendorWork.inbox.city') }}</dt><dd>{{ selected.location || '—' }}</dd></div>
            <div><dt>{{ t('vendorWork.inbox.guests') }}</dt><dd>{{ selected.guestCount || t('vendorWork.inbox.notGiven') }}</dd></div>
          </dl>

          <InquiryClient :inquiry-id="selected.id" :client-id="selected.clientId || null" @changed="patchSelected" />
          <InquiryPlan v-if="!['BOOKED', 'CLOSED'].includes(selected.workflowStatus)" :inquiry-id="selected.id" :follow-up-on="selected.followUpOn || ''" :owner-id="selected.ownerId || ''" :owner-name="selected.ownerName || ''" @changed="patchSelected" />
          <p v-if="isByHand(selected)" class="to-whom" data-testid="own-entry">
            {{ t('vendorWork.entry.ownEntry') }}
            <template v-if="selected.contactPhone"> <a :href="`tel:${selected.contactPhone.replace(/[^+\d]/g, '')}`">{{ selected.contactPhone }}</a></template>
            <template v-if="selected.requirements"><br />{{ selected.requirements }}</template>
          </p>
          <p v-if="mayWrite" class="to-whom" data-testid="reply-recipient">
            {{ t('vendorWork.inbox.recipient') }}: <b>{{ selected.organizerName || t('inbox.someone') }}</b>, {{ t(`vendorWork.inbox.askedBy.${selected.askedBy || 'ORGANIZER'}`) }}
          </p>

          <InquiryThread :inquiry-id="selected.id" :messages="thread" mine-role="VENDOR" :opening="isByHand(selected) ? '' : selected.requirements || ''">
            <template #after="{ message }">
              <!-- A visitor who wrote from a public page has no account: the e-mail is the
                   only way the reply reaches them, so say whether it went. -->
              <span
                v-if="message.authorRole === 'VENDOR' && isAnonymous(selected)"
                :class="['delivery', message.emailedAt ? 'sent' : 'unsent']"
                data-testid="reply-delivery"
              >
                {{ message.emailedAt ? t('vendorWork.inbox.emailed') : t(message.deliveryError ? `vendorWork.inbox.deliveryError.${message.deliveryError}` : 'vendorWork.inbox.notEmailed') }}
                <button v-if="message.deliveryError === 'FAILED'" type="button" class="btn btn-ghost btn-xs" :disabled="sending" data-testid="resend" @click="resend(message)">{{ t('vendorWork.inbox.resend') }}</button>
              </span>
            </template>
          </InquiryThread>

          <form class="reply" @submit.prevent="sendReply">
            <template v-if="mayWrite">
            <label class="field">
              <span>{{ t('vendorWork.inbox.replyTo', { email: selected.contactEmail || selected.organizerName || '' }) }}</span>
              <textarea v-model="replyBody" rows="4" maxlength="4000" :placeholder="t('vendorWork.inbox.replyPlaceholder')"></textarea>
            </label>
            <div class="extras">
              <label class="field">
                <span>{{ t('vendorWork.inbox.otherDate') }}</span>
                <input v-model="proposedDate" type="datetime-local" data-testid="proposed-date-input" />
              </label>
              <label v-if="!isAnonymous(selected)" class="field">
                <span>{{ t('vendorWork.inbox.attach') }}</span>
                <input ref="fileInput" type="file" @change="file = $event.target.files?.[0] || null" />
              </label>
            </div>
            <p v-if="proposedDate" class="note">{{ t('vendorWork.inbox.otherDateNote') }}</p>
            </template>
            <div class="reply-actions">
              <div class="status-actions">
                <template v-if="awaitsDecision">
                  <button type="button" class="btn btn-ghost btn-xs" @click="decide('ACCEPTED')">{{ t('inbox.accept') }}</button>
                  <button type="button" class="btn btn-ghost btn-xs" data-testid="decline-inquiry" @click="askWhy('DECLINED')">{{ t('inbox.decline') }}</button>
                </template>
                <button
                  v-for="status in manualTargets"
                  :key="status"
                  type="button"
                  class="btn btn-ghost btn-xs"
                  :data-testid="`move-${status}`"
                  @click="status === 'CLOSED' ? askWhy('CLOSED') : moveTo(status)"
                >{{ t(selected.workflowStatus === 'CLOSED' && status === 'IN_CONVERSATION' ? 'vendorWork.inbox.reopen' : `vendorWork.inbox.markAs.${status}`) }}</button>
              </div>
              <button v-if="mayWrite" type="submit" class="btn btn-primary btn-xs" :disabled="!hasReply || sending">
                {{ t('vendorWork.inbox.send') }}
              </button>
            </div>
            <p v-if="mayWrite" class="note">{{ t('vendorWork.inbox.replyNote') }}</p>
          </form>

          <ReadyMessage v-if="mayWrite" :inquiry-id="selected.id" @sent="afterReady" />

          <!-- A client without an account answers the offer on its own link. -->
          <VendorQuotePanel v-if="selected.status !== 'DECLINED'" :inquiry-id="selected.id" :offer-path="selected.offerPath || ''" :job="job" :may-write="can('vendor:quotes')" @changed="refresh" />
          <form class="own-note" @submit.prevent="saveNote">
            <label class="field">
              <span>{{ t('vendorWork.inbox.ownNote') }}</span>
              <textarea v-model="ownNote" rows="2" maxlength="2000" data-testid="own-note"></textarea>
            </label>
            <button type="submit" class="btn btn-ghost btn-xs" :disabled="ownNote === (selected.internalNote || '') || savingNote">{{ t('vendorWork.inbox.saveNote') }}</button>
          </form>
          <InquiryHistory :inquiry-id="selected.id" :stage="selected.workflowStatus" />
        </div>
        <p v-else class="detail empty">{{ t('vendorWork.inbox.pick') }}</p>
      </div>
    </section>

    <BaseModal :open="!!asking" :title="t(asking === 'DECLINED' ? 'inbox.decline' : 'vendorWork.inbox.closeTitle')" @close="asking = ''">
      <form id="inbox-reason" class="reason" @submit.prevent="giveReason">
        <label for="inbox-lost">{{ t('vendorWork.lost.label') }}</label>
        <select id="inbox-lost" v-model="lost" required data-testid="lost-reason">
          <option value="" disabled>{{ t('vendorWork.lost.pick') }}</option>
          <option v-for="one in LOST_REASONS" :key="one" :value="one">{{ t(`vendorWork.lost.${one}`) }}</option>
        </select>
        <label for="inbox-reason-text">{{ t(asking === 'DECLINED' ? 'vendorWork.inbox.declineWhy' : 'vendorWork.inbox.closeWhy') }}</label>
        <textarea id="inbox-reason-text" v-model.trim="reason" rows="3" maxlength="500" :required="needsWords"></textarea>
        <p v-if="error" class="error" role="alert">{{ error }}</p>
      </form>
      <template #footer>
        <button type="button" class="btn btn-ghost btn-sm" @click="asking = ''">{{ t('common.cancel') }}</button>
        <button type="submit" form="inbox-reason" class="btn btn-primary btn-sm" :disabled="!lost || (needsWords && !reason) || moving" data-testid="reason-confirm">
          {{ t(asking === 'DECLINED' ? 'inbox.decline' : 'vendorWork.inbox.markAs.CLOSED') }}
        </button>
      </template>
    </BaseModal>
  </div>
</template>

<script setup>
/**
 * The vendor's inbox (2026 vendor design, "Барања").
 *
 * <p>A list on the left, the whole inquiry on the right, and the vendor's own
 * pipeline status on every row — new, in conversation, answered, booked. That
 * status is the vendor's bookkeeping, not the organizer's contract: replying
 * moves it to "answered" on the server, and the vendor can move it by hand.
 * Inquiries from the public microsite and from Ivy Events sit side by side,
 * told apart by their source.
 */
import { computed, onBeforeUnmount, onMounted, reactive, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRoute, useRouter } from 'vue-router'
import PageHead from '@/components/dashboard/shell/PageHead.vue'
import BaseModal from '@/components/ui/BaseModal.vue'
import InquiryThread from '@/components/deals/InquiryThread.vue'
import InquiryClient from '@/components/vendor/InquiryClient.vue'
import InquiryEntry from '@/components/vendor/InquiryEntry.vue'
import InquiryPlan from '@/components/vendor/InquiryPlan.vue'
import ReadyMessage from '@/components/vendor/ReadyMessage.vue'
import InquiryHistory from '@/components/vendor/InquiryHistory.vue'
import VendorQuotePanel from '@/components/deals/VendorQuotePanel.vue'
import { unwrap, vendorWorkspaceService } from '@/services/vendorWorkspace.service'
import { vendorInboxSource } from '@/services/pagedSources'
import { getErrorMessage } from '@/services/apiError'
import { inquiriesService } from '@/services/inquiries.service'
import { INQUIRY_SOURCES, isByHand } from '@/config/inquirySources.js'
import { LOST_REASONS } from '@/config/lostReasons.js'
import { usePrivileges } from '@/composables/usePrivileges'
import { formatDay } from '@/utils/agencyFormat.js'

/** The five stages of a request (VD-15). An answered one is still a conversation, so it is no filter of its own. */
const WORKFLOW = ['NEW', 'IN_CONVERSATION', 'QUOTED', 'BOOKED', 'CLOSED']
const SOURCES = INQUIRY_SOURCES
const TONE = { NEW: 'red', IN_CONVERSATION: 'amber', ANSWERED: 'green', QUOTED: 'amber', BOOKED: 'green', CLOSED: 'slate' }
const SEARCH_DEBOUNCE_MS = 250
/** A screenful and a half; the rest comes with "show more" (IVA-12.4). */
const PAGE_SIZE = 30

const { t, locale } = useI18n()
const route = useRoute()
const router = useRouter()
const { can } = usePrivileges()

/** A filter out of the address, when it is one the screen offers. */
const inAddress = (key, allowed) => {
  const value = typeof route.query?.[key] === 'string' ? route.query[key] : ''
  return !allowed || allowed.includes(value) ? value : ''
}

function dateInAddress(key) {
  const value = inAddress(key)
  return /^\d{4}-\d{2}-\d{2}$/.test(value) ? value : ''
}

const filters = reactive({
  q: inAddress('q'),
  workflow: inAddress('workflow', ['AWAITING', ...WORKFLOW]),
  source: inAddress('source', SOURCES),
  service: inAddress('service'),
  eventFrom: dateInAddress('eventFrom'),
  eventTo: dateInAddress('eventTo'),
})
const source = vendorInboxSource()
const items = ref([])
const total = ref(0)
const totalPages = ref(0)
const loadedPages = ref(0)
const loadingMore = ref(false)
/** An inquiry opened by link that is further down than the pages loaded so far. */
const pinned = ref(null)
const metrics = ref(null)
const thread = ref([])
const selectedId = ref(route.query.inquiry ? String(route.query.inquiry) : null)
const replyBody = ref('')
/** Another day offered with the reply; it holds nothing on the calendar. */
const proposedDate = ref('')
const file = ref(null)
const fileInput = ref(null)
const ownNote = ref('')
const savingNote = ref(false)
const loading = ref(false)
const sending = ref(false)
const error = ref('')

const entering = ref(false)
async function entered(inquiry) {
  entering.value = false
  selectedId.value = inquiry.id
  await refresh()
}

/** What clients asked for, as they wrote it; the server lists each once. */
const services = computed(() => metrics.value?.services ?? [])

/** Closing and declining say why; which of the two is being asked. */
const asking = ref('')
const reason = ref('')
const lost = ref('')
/** The client reads why they were declined; a closed one needs words only when none of the usual reasons fits. */
const needsWords = computed(() => asking.value === 'DECLINED' || lost.value === 'OTHER')
const moving = ref(false)

const hasMore = computed(() => loadedPages.value < totalPages.value)

/** The loaded pages, with the linked inquiry on top while it is not among them. */
const listed = computed(() =>
  pinned.value && !items.value.some((inquiry) => inquiry.id === pinned.value.id)
    ? [pinned.value, ...items.value]
    : items.value,
)

const selected = computed(() => listed.value.find((inquiry) => inquiry.id === selectedId.value) || null)

/** The moves the vendor makes by hand — everything but where it already is and "new". */
const manualTargets = computed(() =>
  ['IN_CONVERSATION', 'BOOKED', 'CLOSED'].filter((status) => status !== selected.value?.workflowStatus),
)

/** Null while the figures were not read: an unknown count is not a zero (VS-11). */
const count = (status) => (metrics.value ? metrics.value.byWorkflow?.[status] ?? 0 : null)

const lostLine = computed(() => LOST_REASONS.filter((one) => metrics.value?.byLostReason?.[one])
  .map((one) => `${t(`vendorWork.lost.${one}`)} ${metrics.value.byLostReason[one]}`).join(' · '))

const medianLabel = computed(() =>
  metrics.value?.medianMinutes == null
    ? t('vendorWork.inbox.noMedian')
    : t('vendorWork.inbox.median', { time: humanMinutes(metrics.value.medianMinutes) }),
)

const day = (value) => (value ? formatDay(value, locale.value) : '')

const pageQuery = (page) => ({ ...filters, page, size: PAGE_SIZE })

/** Only the newest answer counts: a slow search must not overwrite the one typed after it. */
let asked = 0

/**
 * The list from its first page. After a reply or a decision (`keepPages`) the
 * pages already on screen are read again, so the list does not jump back to
 * its first thirty rows under the person's hand.
 */
async function loadList({ keepPages = false } = {}) {
  const turn = ++asked
  loading.value = true
  error.value = ''
  try {
    source.invalidate()
    const wanted = keepPages ? Math.max(1, loadedPages.value) : 1
    const rows = []
    let found = null
    let read = 0
    while (read < wanted) {
      found = await source.load(pageQuery(read))
      rows.push(...found.content)
      read += 1
      if (read >= found.totalPages) break
    }
    if (turn !== asked) return
    items.value = distinct(rows)
    total.value = found.totalElements
    totalPages.value = found.totalPages
    loadedPages.value = read
    await keepSelection()
  } catch (failure) {
    if (turn === asked) error.value = getErrorMessage(failure)
  } finally {
    if (turn === asked) loading.value = false
  }
}

async function loadMore() {
  if (loadingMore.value || !hasMore.value) return
  const turn = asked
  loadingMore.value = true
  try {
    const found = await source.load(pageQuery(loadedPages.value))
    // The filters changed while this page was on its way: it belongs to the old list.
    if (turn !== asked) return
    // An inquiry that arrived meanwhile pushes one row onto the next page.
    items.value = distinct([...items.value, ...found.content])
    total.value = found.totalElements
    totalPages.value = found.totalPages
    loadedPages.value += 1
  } catch (failure) {
    error.value = getErrorMessage(failure)
  } finally {
    loadingMore.value = false
  }
}

function distinct(rows) {
  const seen = new Set()
  return rows.filter((inquiry) => !seen.has(inquiry.id) && seen.add(inquiry.id))
}

/**
 * The open inquiry stays open when it is still listed. One opened by link may
 * be further down than the first page: it is looked up in the whole inbox
 * (there is no endpoint for one inquiry) and shown on top. Anything else
 * falls to the first row.
 */
async function keepSelection() {
  const id = selectedId.value
  if (listed.value.some((inquiry) => inquiry.id === id)) return
  if (id && String(route.query?.inquiry || '') === id) {
    try {
      const everything = unwrap(await vendorWorkspaceService.inbox({})) ?? []
      const linked = Array.isArray(everything) ? everything.find((inquiry) => inquiry.id === id) : null
      if (linked) {
        pinned.value = linked
        return
      }
    } catch {
      // The link is not worth an error: the first row opens instead.
    }
  }
  selectedId.value = items.value[0]?.id ?? null
}

async function loadMetrics() {
  try {
    metrics.value = unwrap(await vendorWorkspaceService.metrics())
  } catch {
    metrics.value = null
  }
}

const refresh = () => Promise.all([loadList({ keepPages: true }), loadMetrics()])

async function loadThread() {
  const id = selectedId.value
  thread.value = []
  if (!id) return
  try {
    const messages = unwrap(await vendorWorkspaceService.thread(id)) ?? []
    // Another request was opened meanwhile: these are not its messages (ST-02).
    if (id === selectedId.value) thread.value = messages
  } catch {
    if (id === selectedId.value) thread.value = []
  }
}

const afterReady = () => Promise.all([refresh(), loadThread()])

const hasReply = computed(() => !!(replyBody.value.trim() || proposedDate.value || file.value))

function clearReply() {
  replyBody.value = ''
  proposedDate.value = ''
  file.value = null
  if (fileInput.value) fileInput.value.value = ''
}

function select(id) {
  selectedId.value = id
  clearReply()
}

async function sendReply() {
  const body = replyBody.value.trim()
  if (!hasReply.value || !selected.value || sending.value) return
  sending.value = true
  error.value = ''
  try {
    await vendorWorkspaceService.reply(selected.value.id, body, {
      proposedDate: proposedDate.value ? new Date(proposedDate.value).toISOString() : null,
      file: file.value,
    })
    clearReply()
    await Promise.all([loadList({ keepPages: true }), loadMetrics(), loadThread()])
  } catch (failure) {
    error.value = getErrorMessage(failure)
  } finally {
    sending.value = false
  }
}

async function resend(message) {
  sending.value = true
  error.value = ''
  try {
    await vendorWorkspaceService.resend(selected.value.id, message.id)
  } catch (failure) {
    error.value = getErrorMessage(failure)
  }
  await loadThread()
  sending.value = false
}

/** What changed on the open inquiry, shown without reading the whole list again. */
function patchSelected(change) {
  const { id } = selected.value
  items.value = items.value.map((inquiry) => (inquiry.id === id ? { ...inquiry, ...change } : inquiry))
  if (pinned.value?.id === id) pinned.value = { ...pinned.value, ...change }
}

async function saveNote() {
  if (!selected.value || savingNote.value) return
  const { id } = selected.value
  const note = ownNote.value.trim()
  savingNote.value = true
  error.value = ''
  try {
    await vendorWorkspaceService.saveNote(id, note || null)
    items.value = items.value.map((inquiry) => (inquiry.id === id ? { ...inquiry, internalNote: note || null } : inquiry))
    if (pinned.value?.id === id) pinned.value = { ...pinned.value, internalNote: note || null }
  } catch (failure) {
    error.value = getErrorMessage(failure)
  } finally {
    savingNote.value = false
  }
}

/**
 * An inquiry sent through Ivy Events waits for the vendor's decision on the
 * organizer's side as well. Microsite inquiries have nobody signed in to
 * receive one, so they get the pipeline alone.
 */
/** Sent without an account: replies go by e-mail, offers by a link of their own. */
const isAnonymous = (inquiry) => (inquiry.source || 'IVY') !== 'IVY'

/** Somebody the vendor wrote down without an e-mail can only be called. */
const mayWrite = computed(() => !isByHand(selected.value) || !!selected.value?.contactEmail)

/** What an offer can be priced from without asking the client again. */
const job = computed(() => ({ day: selected.value?.eventDate?.slice(0, 10) || '', city: selected.value?.location || '', guests: selected.value?.guestCount || null }))

const awaitsDecision = computed(() => selected.value?.source === 'IVY' && selected.value?.status === 'SENT')

function askWhy(what) {
  reason.value = ''
  lost.value = ''
  error.value = ''
  asking.value = what
}

async function giveReason() {
  if (!lost.value || (needsWords.value && !reason.value) || moving.value) return
  moving.value = true
  const done = asking.value === 'DECLINED' ? await decide('DECLINED', reason.value, lost.value) : await moveTo('CLOSED', reason.value || null, lost.value)
  moving.value = false
  if (done) asking.value = ''
}

async function decide(decision, note = replyBody.value.trim() || null, why = undefined) {
  if (!selected.value) return
  error.value = ''
  try {
    await inquiriesService.respond(selected.value.id, decision, note, why)
    if (decision !== 'DECLINED') replyBody.value = ''
    await Promise.all([loadList({ keepPages: true }), loadMetrics(), loadThread()])
    return true
  } catch (failure) {
    error.value = getErrorMessage(failure)
  }
}

async function moveTo(status, why = null, lostTo = null) {
  if (!selected.value) return
  error.value = ''
  try {
    const updated = unwrap(await vendorWorkspaceService.setWorkflow(selected.value.id, status, why, lostTo))
    items.value = items.value.map((inquiry) => (inquiry.id === updated.id ? { ...inquiry, ...updated } : inquiry))
    if (pinned.value?.id === updated.id) pinned.value = { ...pinned.value, ...updated }
    await loadMetrics()
    return true
  } catch (failure) {
    error.value = getErrorMessage(failure)
  }
}

function humanMinutes(minutes) {
  if (minutes < 60) return t('vendorWork.inbox.minutes', { n: minutes })
  const hours = Math.round(minutes / 60)
  return hours < 48 ? t('vendorWork.inbox.hours', { n: hours }) : t('vendorWork.inbox.days', { n: Math.round(hours / 24) })
}

/** The filters live in the address (IVA-12.4), so a reload or a shared link opens the same list. */
function filtersChanged() {
  const query = { ...route.query }
  for (const key of Object.keys(filters)) {
    const value = String(filters[key] || '').trim()
    if (value) query[key] = value
    else delete query[key]
  }
  router.replace({ query })?.catch?.(() => {})
  // The linked inquiry was on top of the unfiltered list; a filter decides for itself.
  pinned.value = null
  return loadList()
}

let searchTimer
watch(() => filters.q, () => {
  clearTimeout(searchTimer)
  searchTimer = setTimeout(filtersChanged, SEARCH_DEBOUNCE_MS)
})
watch(() => [filters.workflow, filters.source, filters.service, filters.eventFrom, filters.eventTo], filtersChanged)
watch(selectedId, loadThread)
// A list read again must not throw away a note half written; another inquiry brings its own.
watch(() => [selected.value?.id, selected.value?.internalNote], () => { ownNote.value = selected.value?.internalNote || '' }, { immediate: true })
// The top-bar search opens an inquiry by link, also while the inbox is showing.
watch(() => route.query.inquiry, async (id) => {
  if (!id) return
  selectedId.value = String(id)
  await keepSelection()
})

onBeforeUnmount(() => clearTimeout(searchTimer))

onMounted(async () => {
  await Promise.all([loadList(), loadMetrics()])
  await loadThread()
})
</script>

<style scoped src="../../components/agency/agency-panels.css"></style>

<style scoped>
.to-whom {
  margin: 0 0 12px;
  font-size: 14px;
  color: var(--ink-2);
}

.extras {
  display: flex;
  flex-wrap: wrap;
  gap: 10px;
  margin-top: 10px;
}

.own-note {
  display: grid;
  gap: 8px;
  justify-items: start;
  margin-top: 18px;
}

.own-note .field {
  width: 100%;
}

.reason {
  display: grid;
  gap: 8px;
}

.lost {
  margin: 0;
  padding: 12px 18px;
  border-bottom: 1px solid var(--line);
  font-size: 14px;
}

.reason select,
.reason textarea {
  padding: 10px;
  border: 1px solid var(--line);
  border-radius: 10px;
  background: var(--card);
  color: var(--ink);
  font: inherit;
}

.kpi.danger strong {
  color: var(--rose-ink);
}

/* The site's buttons are 42px and up; the inbox needs a row of small ones. */
.btn-xs {
  min-height: 34px;
  padding: 0 12px;
  font-size: 13px;
}

.inbox-card {
  padding: 0;
  overflow: hidden;
}

.inbox-toolbar {
  display: flex;
  flex-wrap: wrap;
  gap: 10px;
  align-items: flex-end;
  padding: 14px 18px;
  border-bottom: 1px solid var(--line);
  background: var(--mist-2);
}

.field {
  flex: 1;
  min-width: 150px;
}

.field.wide {
  flex: 2;
  min-width: 220px;
}

.field > span {
  display: block;
  margin-bottom: 5px;
  color: var(--ink-3);
  font-size: 12px;
  font-weight: 600;
}

.field input,
.field select,
.field textarea {
  width: 100%;
  min-height: 36px;
  padding: 8px 10px;
  border: 1px solid var(--line);
  border-radius: 8px;
  background: var(--card);
  color: var(--ink);
  font: inherit;
  font-size: 13.5px;
}

.inbox {
  display: grid;
  grid-template-columns: minmax(300px, 0.8fr) minmax(0, 1.2fr);
  min-height: 460px;
}

.list {
  border-right: 1px solid var(--line);
}

.request {
  display: flex;
  justify-content: space-between;
  gap: 10px;
  width: 100%;
  padding: 14px 18px;
  border: 0;
  border-bottom: 1px solid var(--line);
  background: none;
  text-align: left;
  color: inherit;
}

.more {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  padding: 12px 18px;
  border-top: 1px solid var(--line);
}

.request:hover,
.request.active {
  background: var(--mist-2);
}

.request > .pill {
  align-self: flex-start;
}

.request b {
  font-size: 14px;
  font-weight: 600;
}

.request small {
  display: block;
  margin-top: 3px;
  color: var(--ink-3);
  font-size: 12.5px;
}

.detail {
  padding: 22px;
  min-width: 0;
}

.detail-head {
  display: flex;
  justify-content: space-between;
  align-items: flex-start;
  gap: 12px;
}

.detail-head h2 {
  margin: 0 0 4px;
  font-size: 22px;
}

.muted {
  color: var(--ink-3);
  font-size: 12.5px;
}

.facts {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 10px;
  margin: 16px 0;
}

.facts div {
  padding: 10px;
  border: 1px solid var(--line);
  border-radius: 8px;
}

.facts dt {
  color: var(--ink-3);
  font-size: 12px;
}

.facts dd {
  margin: 3px 0 0;
  font-weight: 600;
  font-size: 14px;
}

.delivery {
  display: block;
  margin-top: 6px;
  color: var(--ink-3);
  font-size: 12.5px;
}

.delivery.unsent {
  color: var(--amber-ink, #8a5a12);
}

.reply {
  padding-top: 14px;
  border-top: 1px solid var(--line);
}

.reply-actions {
  display: flex;
  justify-content: space-between;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px;
  margin-top: 10px;
}

.status-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}

.note {
  margin: 10px 0 0;
  color: var(--ink-3);
  font-size: 12px;
}

.error {
  padding: 10px 18px 0;
  color: var(--rose-ink);
}

@media (max-width: 860px) {
  .inbox {
    grid-template-columns: 1fr;
  }

  .list {
    max-height: 280px;
    overflow: auto;
    border-right: 0;
    border-bottom: 1px solid var(--line);
  }
}
</style>
