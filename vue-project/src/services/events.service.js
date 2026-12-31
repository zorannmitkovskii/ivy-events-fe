import { api } from "@/services/api";
import { compactParams } from "@/services/pagedList";

export const eventsService = {
  getAll() {
    return api.get("/events");
  },

  /**
   * Every event on the platform a page at a time, for the administrator
   * (IVA-12.4). `sort` is createdAt, name, date or status, with `,asc` or
   * `,desc`; empty filters are left out.
   */
  adminPage({ q, status, categoryType, page = 0, size = 50, sort } = {}) {
    return api.get("/events/page", { params: compactParams({ q, status, categoryType, page, size, sort }) });
  },

  /**
   * The workspace list: the caller's events, filtered, pinned first.
   * Every filter is optional; omitted ones are left off the query entirely.
   */
  workspace({ status, categoryType, from, to } = {}) {
    const params = {};
    if (status) params.status = status;
    if (categoryType) params.categoryType = categoryType;
    if (from) params.from = from;
    if (to) params.to = to;
    return api.get("/events/workspace", { params });
  },

  pin(eventId) {
    return api.put(`/events/${encodeURIComponent(eventId)}/pin`);
  },

  unpin(eventId) {
    return api.del(`/events/${encodeURIComponent(eventId)}/pin`);
  },

  getById(eventId) {
    return api.get(`/events/${encodeURIComponent(eventId)}`);
  },

  /** What is left to fill in before publishing: { problems: { field: reason } } (US-03). */
  publishProblems(eventId) {
    return api.get(`/events/${encodeURIComponent(eventId)}/publish-problems`);
  },

  /** What the signed-in user may do on this event: { canEditInvitation, scopes } (TD-06 §10). */
  myAccess(eventId) {
    return api.get(`/events/${encodeURIComponent(eventId)}/my-access`);
  },

  getOverview(eventId) {
    return api.get("/events/overview", { params: { eventId } });
  },

  getAdminDetail(eventId) {
    return api.get(`/events/${encodeURIComponent(eventId)}/admin-detail`);
  },

  create(payload) {
    return api.post("/events", payload);
  },

  /** What an event started from this one would hold, its dates moved to `date` (AG-50). */
  structure(eventId, date) {
    return api.get(`/events/${encodeURIComponent(eventId)}/structure`, date ? { params: { date } } : undefined);
  },

  createAdmin(payload) {
    return api.post("/events/admin", payload);
  },

  activateEvent(eventId, packageType) {
    return api.put(`/events/${encodeURIComponent(eventId)}/activate`, { packageType });
  },

  update(eventId, payload) {
    return api.put(`/events/${encodeURIComponent(eventId)}`, payload);
  },

  updateInvitation(eventId, payload) {
    return api.put(`/events/${encodeURIComponent(eventId)}/invitation`, payload);
  },

  remove(eventId) {
    return api.del(`/events/${encodeURIComponent(eventId)}`);
  },

  bulkDelete(ids) {
    return api.del("/events/delete", { data: ids });
  }
};
