import { reactive } from "vue";
import { notificationsService } from "@/services/notifications.service";
import { isMissingEndpoint, shouldFallBack, unwrapPage } from "@/services/pagedList";

export const notificationStore = reactive({
  notifications: [],
  unreadCount: 0,
  loading: false,
  /** Older notifications are still on the server (IVA-12.4). */
  hasMore: false,
  loadingMore: false,
});

/** A panel's worth; the rest comes with "show more". */
export const NOTIFICATIONS_PAGE_SIZE = 20;

let pollTimer = null;
let currentEventId = null;
/** The page after the last one loaded, and the event it belongs to. */
let nextPage = 0;
let listedEventId = null;
/** The server has no `/notifications/page` yet: the whole list, as before. */
let wholeListOnly = false;

/**
 * One page of the bell's list. A server without the paged endpoint gives the
 * whole list, which then has nothing more to load.
 */
async function loadPage(eventId, page) {
  if (!wholeListOnly) {
    try {
      const found = unwrapPage(await notificationsService.page(eventId, page, NOTIFICATIONS_PAGE_SIZE));
      if (found) return { rows: found.content, hasMore: found.page + 1 < found.totalPages };
      wholeListOnly = true;
    } catch (e) {
      if (!shouldFallBack(e)) throw e;
      wholeListOnly = isMissingEndpoint(e);
    }
  }
  const data = await notificationsService.list(eventId);
  return { rows: Array.isArray(data) ? data : [], hasMore: false };
}

export async function fetchNotifications(eventId) {
  if (!eventId) return;
  notificationStore.loading = true;
  try {
    const { rows, hasMore } = await loadPage(eventId, 0);
    notificationStore.notifications = rows;
    notificationStore.hasMore = hasMore;
    nextPage = 1;
    listedEventId = eventId;
  } catch (e) {
    console.warn("[notification.store] failed to fetch notifications", e);
  } finally {
    notificationStore.loading = false;
  }
}

/** The next page, added under what is already shown. */
export async function fetchMoreNotifications(eventId) {
  if (!eventId || !notificationStore.hasMore || notificationStore.loadingMore) return;
  if (listedEventId !== eventId) return fetchNotifications(eventId);
  notificationStore.loadingMore = true;
  try {
    const { rows, hasMore } = await loadPage(eventId, nextPage);
    // A notification that arrived meanwhile pushes one row onto the next page.
    const shown = new Set(notificationStore.notifications.map((n) => n.id));
    notificationStore.notifications.push(...rows.filter((n) => !shown.has(n.id)));
    notificationStore.hasMore = hasMore;
    nextPage += 1;
  } catch (e) {
    console.warn("[notification.store] failed to fetch more notifications", e);
  } finally {
    notificationStore.loadingMore = false;
  }
}

export async function fetchUnreadCount(eventId) {
  if (!eventId) return;
  try {
    const data = await notificationsService.getUnreadCount(eventId);
    notificationStore.unreadCount = data?.count ?? 0;
  } catch (e) {
    console.warn("[notification.store] failed to fetch unread count", e);
  }
}

export async function markAsRead(notificationId) {
  try {
    await notificationsService.markAsRead(notificationId);
    const n = notificationStore.notifications.find((n) => n.id === notificationId);
    if (n && !n.isRead) {
      n.isRead = true;
      notificationStore.unreadCount = Math.max(0, notificationStore.unreadCount - 1);
    }
  } catch (e) {
    console.warn("[notification.store] failed to mark as read", e);
  }
}

export async function markAllAsRead(eventId) {
  if (!eventId) return;
  try {
    await notificationsService.markAllAsRead(eventId);
    notificationStore.notifications.forEach((n) => (n.isRead = true));
    notificationStore.unreadCount = 0;
  } catch (e) {
    console.warn("[notification.store] failed to mark all as read", e);
  }
}

export function startPolling(eventId, intervalMs = 30000) {
  stopPolling();
  currentEventId = eventId;
  if (!eventId) return;

  // Initial fetch
  fetchUnreadCount(eventId);

  pollTimer = setInterval(() => {
    fetchUnreadCount(currentEventId);
  }, intervalMs);
}

export function stopPolling() {
  if (pollTimer) {
    clearInterval(pollTimer);
    pollTimer = null;
  }
  currentEventId = null;
}
