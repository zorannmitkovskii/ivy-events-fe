import { api } from "@/services/api";

export const notificationsService = {
  list(eventId) {
    return api.get("/notifications", { params: { eventId } });
  },

  /**
   * The same list a page at a time, newest first (IVA-12.4): `content`,
   * `page`, `size`, `totalElements`, `totalPages`.
   */
  page(eventId, page = 0, size = 20) {
    return api.get("/notifications/page", { params: { eventId, page, size } });
  },

  getUnreadCount(eventId) {
    return api.get("/notifications/unread-count", { params: { eventId } });
  },

  markAsRead(notificationId) {
    return api.put(`/notifications/${encodeURIComponent(notificationId)}/read`);
  },

  markAllAsRead(eventId) {
    return api.put("/notifications/read-all", null, { params: { eventId } });
  }
};
