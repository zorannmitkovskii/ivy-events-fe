<template>
  <div ref="root" class="wbell">
    <button class="icon-btn" type="button" :aria-expanded="open" :aria-label="t('common.notifications')" @click="toggle">
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true">
        <path d="M6 16V11a6 6 0 0 1 12 0v5l1.5 2h-15zM10 20a2 2 0 0 0 4 0" />
      </svg>
      <span v-if="unread > 0" class="dot"></span>
    </button>

    <div v-if="open" class="wbell-panel">
      <div class="wbell-head">
        <b>{{ t('notifications.title') }}</b>
        <button v-if="unread > 0" type="button" @click="onMarkAllRead">{{ t('notifications.markAllRead') }}</button>
      </div>

      <p v-if="loading && !items.length" class="wbell-note">{{ t('common.loading') }}</p>
      <p v-else-if="!items.length" class="wbell-note">{{ t('notifications.empty') }}</p>

      <template v-else>
      <section v-for="group in groups" :key="group.kind" :data-testid="`wbell-${group.kind}`">
      <h3 class="wbell-kind">{{ t(`workspaceInbox.kinds.${group.kind}`) }}<span v-if="group.unread" class="wbell-count">{{ group.unread }}</span></h3>
      <ul class="wbell-list">
        <li v-for="item in group.rows" :key="item.id" :class="{ 'wbell-unread': !item.read }" @click="onItemClick(item)">
          <span class="ok-dot" :class="{ 'warn-dot': isWarning(item) }"></span>
          <div>
            <p>
              <button v-if="targetOf(item)" type="button" class="wbell-open" data-testid="wbell-open" @click="go(item)">{{ titleOf(item) }}</button>
              <template v-else>{{ titleOf(item) }}</template>
            </p>
            <TaskReminderActions
              v-if="isActionable(item)"
              :task-id="item.params.taskId"
              :status="statusOf(item.params.taskId)"
              @acted="(outcome) => onTaskActed(item, outcome)"
            />
            <small>{{ formatTime(item.createdAt) }}</small>
          </div>
        </li>
      </ul>
      </section>
      <div v-if="hasMore" class="wbell-more-row">
        <button type="button" class="wbell-more" data-testid="wbell-more" :disabled="loadingMore" @click.stop="loadMore">
          {{ loadingMore ? t('listPager.loadingMore') : t('listPager.showMore') }}
        </button>
      </div>
      </template>
    </div>
  </div>
</template>

<script setup>
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRouter } from 'vue-router'
import { dayText } from '@/composables/useAdminNames'
import { grouped, targetOf } from '@/utils/workspaceNotices'
import { unwrapData, workspaceInboxService } from '@/services/workspaceInbox.service'
import { tasksService } from '@/services/tasks.service'
import { ACTIONABLE_TASK_REMINDERS, useTaskStatuses } from '@/composables/useTaskStatuses'
import TaskReminderActions from '@/components/dashboard/shell/TaskReminderActions.vue'

/**
 * The bell of the agency and vendor consoles.
 *
 * <p>The event workspace's bell is about one event and has nothing to say
 * where no event is selected. This one reads the notices addressed to the
 * person, their agency or their vendor — bookings, overdue tasks, a new
 * inquiry — each titled here from its template, in the viewer's language.
 */

const MINUTE_MS = 60000
const HOUR_MIN = 60
const DAY_HOURS = 24
const POLL_MS = 60000
const PAGE_SIZE = 20
/** The templates that mean something went wrong, drawn with the warning dot. */
const WARNINGS = ['BOOKING_CANCELLED_CRITICAL_', 'AGENCY_TASKS_OVERDUE', 'AGENCY_EVENT_DEADLINE', 'EVENT_CANCELLED_TEAM', 'APPROVAL_REFUSED']

const { t, te, locale } = useI18n()
const router = useRouter()

const root = ref(null)
const open = ref(false)
const items = ref([])
const groups = computed(() => grouped(items.value))
const unread = ref(0)
const loading = ref(false)
/** Older notices are still on the server (IVA-12.4). */
const hasMore = ref(false)
const loadingMore = ref(false)
let nextPage = 1
let poll = null
const { load: loadTaskStatuses, statusOf, setStatus } = useTaskStatuses()

/** A reminder of a task given to this person: "done" and "tomorrow" go under it. */
function isActionable(item) {
  return ACTIONABLE_TASK_REMINDERS.includes(item?.template) && Boolean(item?.params?.taskId)
}

async function onTaskActed(item, outcome) {
  if (outcome === 'DONE') setStatus(item.params.taskId, 'DONE')
  await onItemClick(item)
}

async function loadCount() {
  try {
    unread.value = unwrapData(await workspaceInboxService.unreadCount())?.count ?? 0
  } catch {
    // A missed count is retried on the next tick; the bell is not worth an error.
  }
}

async function loadPage() {
  loading.value = true
  try {
    const page = unwrapData(await workspaceInboxService.page(0, PAGE_SIZE))
    items.value = Array.isArray(page?.items) ? page.items : []
    unread.value = page?.unread ?? unread.value
    hasMore.value = moreAfter(page, 0)
    nextPage = 1
    if (items.value.some(isActionable)) await loadTaskStatuses(() => tasksService.workspace())
  } catch {
    items.value = []
    hasMore.value = false
  } finally {
    loading.value = false
  }
}

/**
 * Whether the server holds more than what is shown. `totalPages` came with
 * IVA-12; a server before it sends only `total`, which says the same.
 */
function moreAfter(page, index) {
  if (!page) return false
  if (Number.isFinite(page.totalPages)) return index + 1 < page.totalPages
  return Number.isFinite(page.total) && items.value.length < page.total
}

async function loadMore() {
  if (loadingMore.value || !hasMore.value) return
  loadingMore.value = true
  try {
    const index = nextPage
    const page = unwrapData(await workspaceInboxService.page(index, PAGE_SIZE))
    const rows = Array.isArray(page?.items) ? page.items : []
    // A notice that arrived meanwhile pushes one row onto the next page.
    const shown = new Set(items.value.map((item) => item.id))
    items.value.push(...rows.filter((item) => !shown.has(item.id)))
    nextPage = index + 1
    hasMore.value = rows.length > 0 && moreAfter(page, index)
    if (rows.some(isActionable)) await loadTaskStatuses(() => tasksService.workspace())
  } catch {
    // What is shown stays; the button is still there to try again.
  } finally {
    loadingMore.value = false
  }
}

function toggle() {
  open.value = !open.value
  if (open.value) loadPage()
}

async function onItemClick(item) {
  if (item.read) return
  try {
    await workspaceInboxService.markRead(item.id)
    item.read = true
    unread.value = Math.max(0, unread.value - 1)
  } catch {
    // Left unread; the next click tries again.
  }
}

/** The click also reaches the row, which marks it read. */
function go(item) {
  const { path, query } = targetOf(item)
  open.value = false
  router.push({ path: `/${locale.value}/${path}`, query })
}

async function onMarkAllRead() {
  try {
    await workspaceInboxService.markAllRead()
    items.value.forEach((item) => (item.read = true))
    unread.value = 0
  } catch {
    // Nothing changed on the server, so nothing changes here.
  }
}

/** The template's sentence with its facts filled in; a template this build does not know reads generically. */
function titleOf(item) {
  const params = item.params || {}
  // The owner's count is the whole agency's, and stands beside their own.
  const template = item.template === 'AGENCY_TASKS_OVERDUE' && params.unassigned != null ? 'AGENCY_TASKS_OVERDUE_ALL' : item.template
  const key = `workspaceInbox.templates.${template}`
  if (!te(key)) return t('workspaceInbox.fallback')
  return t(key, params.date ? { ...params, date: dayText(params.date, locale.value) } : params)
}

function isWarning(item) {
  return WARNINGS.some((prefix) => String(item.template).startsWith(prefix))
}

/** A relative time, coarse: this is a glance, not a log. */
function formatTime(dateStr) {
  if (!dateStr) return ''
  const minutes = Math.floor((Date.now() - new Date(dateStr)) / MINUTE_MS)
  if (minutes < 1) return t('notifications.justNow')
  if (minutes < HOUR_MIN) return `${minutes}m`
  const hours = Math.floor(minutes / HOUR_MIN)
  if (hours < DAY_HOURS) return `${hours}h`
  return new Date(dateStr).toLocaleDateString(locale.value)
}

function onClickOutside(event) {
  if (root.value && !root.value.contains(event.target)) open.value = false
}

function onKeydown(event) {
  if (event.key === 'Escape') open.value = false
}

onMounted(() => {
  loadCount()
  poll = setInterval(loadCount, POLL_MS)
  document.addEventListener('click', onClickOutside)
  document.addEventListener('keydown', onKeydown)
})

onBeforeUnmount(() => {
  clearInterval(poll)
  document.removeEventListener('click', onClickOutside)
  document.removeEventListener('keydown', onKeydown)
})
</script>

<style scoped>
/* `.icon-btn`, its `.dot` and `.ok-dot` are the design's, in `ivy/dash.css`.
   The panel mirrors the event bell's; prefixed, as the design's names are global. */
.wbell {
  position: relative;
}

.wbell-panel {
  position: absolute;
  z-index: 40;
  top: calc(100% + 10px);
  right: 0;
  width: min(360px, calc(100vw - 32px));
  max-height: 420px;
  overflow-y: auto;
  border: 1px solid var(--line);
  border-radius: 14px;
  background: var(--card);
  box-shadow: var(--shadow);
}

.wbell-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 14px 16px;
  border-bottom: 1px solid var(--line);
}

.wbell-head button {
  font-size: 13.5px;
  color: var(--ink-2);
}

.wbell-head button:hover {
  color: var(--ivy);
}

.wbell-note {
  padding: 28px 16px;
  text-align: center;
  font-size: 14.5px;
  color: var(--ink-3);
}

.wbell-list {
  margin: 0;
  padding: 6px;
  list-style: none;
}

.wbell-list li {
  display: grid;
  grid-template-columns: auto 1fr;
  gap: 10px;
  align-items: start;
  padding: 10px;
  border-radius: 10px;
  cursor: pointer;
}

.wbell-more-row {
  padding: 8px 12px 14px;
  text-align: center;
}

.wbell-kind {
  display: flex;
  align-items: center;
  gap: 8px;
  margin: 0;
  padding: 12px 16px 2px;
  color: var(--ink-3);
  font-family: inherit;
  font-size: 12.5px;
  font-weight: 700;
}

.wbell-count {
  min-width: 18px;
  padding: 1px 6px;
  border-radius: 999px;
  background: var(--ivy);
  color: var(--on-ivy);
  font-size: 11.5px;
  text-align: center;
}

.wbell-open {
  padding: 0;
  border: 0;
  background: none;
  color: inherit;
  font: inherit;
  text-align: left;
  cursor: pointer;
}

.wbell-open:hover {
  text-decoration: underline;
}

.wbell-more {
  min-height: 36px;
  padding: 6px 14px;
  border: 1px solid var(--line, #e5e0d6);
  border-radius: 999px;
  background: transparent;
  color: inherit;
  font: inherit;
  font-size: 13px;
  cursor: pointer;
}

.wbell-more:disabled {
  opacity: 0.6;
  cursor: default;
}

.wbell-list li:hover {
  background: var(--mist-2);
}

.wbell-list li.wbell-unread {
  background: var(--mist);
}

.wbell-list p {
  margin: 0;
  font-size: 14.5px;
  line-height: 1.4;
}

.wbell-list small {
  font-size: 12.5px;
  color: var(--ink-3);
}

.wbell-list .ok-dot {
  margin-top: 6px;
}
</style>
