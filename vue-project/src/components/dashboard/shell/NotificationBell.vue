<template>
  <div ref="root" class="bell">
    <button class="icon-btn" type="button" :aria-expanded="open" :aria-label="t('common.notifications')" @click="toggle">
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true">
        <path d="M6 16V11a6 6 0 0 1 12 0v5l1.5 2h-15zM10 20a2 2 0 0 0 4 0" />
      </svg>
      <span v-if="notificationStore.unreadCount > 0 || notices.some((notice) => !notice.read)" class="dot"></span>
    </button>

    <div v-if="open" class="panel">
      <div class="panel-head">
        <b>{{ t('notifications.title') }}</b>
        <button v-if="notificationStore.unreadCount > 0" type="button" @click="onMarkAllRead">
          {{ t('notifications.markAllRead') }}
        </button>
      </div>

      <p v-if="notificationStore.loading" class="panel-empty">{{ t('common.loading') }}</p>

      <p v-else-if="!notificationStore.notifications.length && !notices.length" class="panel-empty">
        {{ t('notifications.empty') }}
      </p>

      <ul v-else class="panel-list">
        <li v-for="notice in notices" :key="notice.id" :class="{ unread: !notice.read }">
          <span class="ok-dot" :class="{ 'warn-dot': notice.template.startsWith('BOOKING_CANCELLED') }"></span>
          <div>
            <button type="button" class="notice" data-testid="vendor-notice" @click="openNotice(notice)">
              {{ t(`workspaceInbox.templates.${notice.template}`, notice.params || {}) }}
            </button>
            <small>{{ formatTime(notice.createdAt) }}</small>
          </div>
        </li>
        <li
          v-for="n in notificationStore.notifications"
          :key="n.id"
          :class="{ unread: !n.isRead }"
          @click="onNotifClick(n)"
        >
          <span class="ok-dot" :class="{ 'warn-dot': n.inviteStatus === 'DECLINED' || n.type === 'RSVP_POSSIBLE_DUPLICATE' || n.type === 'TASK_OVERDUE' }"></span>
          <div>
            <p data-testid="notification-text">{{ wording(n) }}</p>
            <TaskReminderActions
              v-if="isActionable(n)"
              :task-id="n.taskId"
              :status="statusOf(n.taskId)"
              @acted="(outcome) => onTaskActed(n, outcome)"
            />
            <small>{{ formatTime(n.createdAt) }}</small>
          </div>
        </li>
        <li v-if="notificationStore.hasMore" class="more-row">
          <button
            type="button"
            class="more"
            data-testid="notifications-more"
            :disabled="notificationStore.loadingMore"
            @click.stop="onShowMore"
          >
            {{ notificationStore.loadingMore ? t('listPager.loadingMore') : t('listPager.showMore') }}
          </button>
        </li>
      </ul>
    </div>
  </div>
</template>

<script setup>
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRouter } from 'vue-router'
import { onboardingStore } from '@/store/onboarding.store'
import { unwrapData, workspaceInboxService } from '@/services/workspaceInbox.service'
import { tasksService } from '@/services/tasks.service'
import { ACTIONABLE_TASK_REMINDERS, useTaskStatuses } from '@/composables/useTaskStatuses'
import TaskReminderActions from '@/components/dashboard/shell/TaskReminderActions.vue'
import {
  notificationStore,
  fetchNotifications,
  fetchMoreNotifications,
  fetchUnreadCount,
  markAsRead,
  markAllAsRead,
  startPolling,
  stopPolling,
} from '@/store/notification.store'

/**
 * The bell and its panel, lifted out of the old `TopBar` so all four
 * workspaces share one — the notification store is per-event and global, and
 * three copies of this markup would have meant three unread counts to keep
 * agreeing with each other.
 */

const MINUTE_MS = 60000
const HOUR_MIN = 60
const DAY_HOURS = 24
const TASK_WORDS = { TASK_BEFORE: 'before', TASK_TODAY: 'today', TASK_OVERDUE: 'overdue' }

const { t, te, locale } = useI18n()
const router = useRouter()

const root = ref(null)
const open = ref(false)
/** What vendors did: addressed to the person, not to the event, so the event's own list never holds it. */
const notices = ref([])

const eventId = computed(() => onboardingStore.eventId)
const { load: loadTaskStatuses, statusOf, setStatus } = useTaskStatuses()

/** A reminder of a task still to do: "done" and "tomorrow" go under it. */
function isActionable(n) {
  return Boolean(n?.taskId) && ACTIONABLE_TASK_REMINDERS.includes(n.type)
}

/** One list call, and only when the panel holds a reminder to act on. */
async function loadStatusesFor(id) {
  if (id && notificationStore.notifications.some(isActionable)) {
    await loadTaskStatuses(() => tasksService.list(id))
  }
}

function onTaskActed(n, outcome) {
  if (outcome === 'DONE') setStatus(n.taskId, 'DONE')
  if (!n.isRead) markAsRead(n.id)
}

async function loadNotices() {
  try {
    const page = unwrapData(await workspaceInboxService.page())
    notices.value = (page?.items ?? []).filter((item) =>
      /^(QUOTE|BOOKING)_/.test(item.template) && te(`workspaceInbox.templates.${item.template}`))
  } catch {
    // The guests' replies still show; vendor news waits for the next look.
  }
}

async function openNotice(notice) {
  open.value = false
  if (!notice.read) {
    notice.read = true
    workspaceInboxService.markRead(notice.id).catch(() => {})
  }
  await router.push({ name: 'dashboard.quotes', params: { lang: locale.value } })
}

function toggle() {
  open.value = !open.value
  if (open.value) loadNotices()
  if (open.value && eventId.value) {
    const id = eventId.value
    fetchNotifications(id).then(() => loadStatusesFor(id))
    if (notificationStore.unreadCount > 0) markAllAsRead(eventId.value)
  }
}

function onNotifClick(n) {
  if (!n.isRead) markAsRead(n.id)
  if (TASK_WORDS[n.type]) {
    open.value = false
    router.push({ name: 'dashboard.tasks', params: { lang: locale.value } })
  }
}

function onMarkAllRead() {
  if (eventId.value) markAllAsRead(eventId.value)
}

/** The next page under the list; a reminder on it may need its task's status too. */
async function onShowMore() {
  const id = eventId.value
  if (!id) return
  await fetchMoreNotifications(id)
  await loadStatusesFor(id)
}

/**
 * A guest's reply in the reader's language. The server's line is English and
 * the fallback for other kinds; a reply that is neither yes nor no is
 * "replied", never "declined" (production, 20.12).
 */
function wording(n) {
  // The server sends the task's title and its deadline, as a bare day.
  if (TASK_WORDS[n?.type]) {
    return t(`notifications.task.${TASK_WORDS[n.type]}`, { title: n.title, date: dayOf(n.message) })
  }
  // A different answer under the name of a guest who already replied: the
  // list was left alone and the host decides (IVY-1605).
  if (n?.type === 'RSVP_POSSIBLE_DUPLICATE' && n.guestName) {
    return t('notifications.rsvp.possibleDuplicate', { name: n.guestName })
  }
  if (n?.type !== 'RSVP_RESPONSE' || !n.guestName) return n?.message || ''
  const key = n.inviteStatus === 'CONFIRMED' ? 'confirmed' : n.inviteStatus === 'DECLINED' ? 'declined' : 'replied'
  return t(`notifications.rsvp.${key}`, { name: n.guestName })
}

/** Noon, so that no time zone moves it to the day before. */
function dayOf(isoDay) {
  const day = new Date(`${isoDay}T12:00:00`)
  return Number.isNaN(day.getTime()) ? '' : day.toLocaleDateString(locale.value, { day: 'numeric', month: 'long' })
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

function onClickOutside(e) {
  if (root.value && !root.value.contains(e.target)) open.value = false
}

function onKeydown(e) {
  if (e.key === 'Escape') open.value = false
}

watch(
  eventId,
  (id) => {
    stopPolling()
    if (id) {
      fetchUnreadCount(id)
      startPolling(id)
    }
  },
  { immediate: true },
)

onMounted(() => {
  loadNotices()
  document.addEventListener('click', onClickOutside)
  document.addEventListener('keydown', onKeydown)
})

onBeforeUnmount(() => {
  document.removeEventListener('click', onClickOutside)
  document.removeEventListener('keydown', onKeydown)
  stopPolling()
})
</script>

<style scoped>
.notice { padding: 0; border: 0; background: none; color: inherit; font: inherit; text-align: left; text-decoration: underline; cursor: pointer; }
/* `.icon-btn`, its `.dot` and `.ok-dot` are the design's, in `ivy/dash.css`.
   The panel is what the mockup has no version of — its bell opens nothing. */
.bell {
  position: relative;
}

.panel {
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

.panel-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 14px 16px;
  border-bottom: 1px solid var(--line);
}

.panel-head button {
  font-size: 13.5px;
  color: var(--ink-2);
}

.panel-head button:hover {
  color: var(--ivy);
}

.panel-empty {
  padding: 28px 16px;
  text-align: center;
  font-size: 14.5px;
  color: var(--ink-3);
}

.panel-list {
  margin: 0;
  padding: 6px;
  list-style: none;
}

.panel-list li {
  display: grid;
  grid-template-columns: auto 1fr;
  gap: 10px;
  align-items: start;
  padding: 10px;
  border-radius: 10px;
  cursor: pointer;
}

.panel-list li.more-row {
  display: block;
  padding: 8px 12px;
  cursor: default;
  text-align: center;
}

.panel-list .more {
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

.panel-list .more:disabled {
  opacity: 0.6;
  cursor: default;
}

.panel-list li:hover {
  background: var(--mist-2);
}

.panel-list li.unread {
  background: var(--mist);
}

.panel-list p {
  margin: 0;
  font-size: 14.5px;
  line-height: 1.4;
}

.panel-list small {
  font-size: 12.5px;
  color: var(--ink-3);
}

.panel-list .ok-dot {
  margin-top: 6px;
}
</style>
