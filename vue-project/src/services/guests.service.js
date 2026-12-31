import { api } from "@/services/api";
import { compactParams } from "@/services/pagedList";
import { withPlanningActivation } from "@/services/planning.agency";

/**
 * What the guest form holds, in the shape the server reads.
 *
 * <p>The form speaks one shape; the server two. Create takes a list of people
 * and `dietaryPreferences`; update takes `names` and `dieatary` (sic). Both
 * want `phoneNumber` and a dietary choice as `{ name, description }`. Sending
 * the form as it was lost the phone and the dietary choice on every save, and
 * a rename on every edit (QA 19.12.2026).
 *
 * @param {{name: string, phone?: string|null, email?: string|null, note?: string|null,
 *          inviteStatus?: string, isChild?: boolean, companions?: number,
 *          dietary?: {name: string, description?: string|null}|null}} form
 */
export function guestCreateBody(form, eventId) {
  return {
    eventId,
    guests: [{ name: form.name, isChild: form.isChild ?? false }],
    phoneNumber: form.phone || null,
    email: form.email || null,
    note: form.note || null,
    allergies: form.allergies || null,
    inviteStatus: form.inviteStatus,
    isChild: form.isChild ?? false,
    numOfGuests: 1 + (form.companions || 0),
    dietaryPreferences: form.dietary?.name ? form.dietary : null,
  };
}

/**
 * The same form as an edit. An emptied field goes as "" so the server clears
 * it (null would leave the old value), and "no restrictions" goes as a choice
 * with no name, which clears the dietary choice.
 */
export function guestUpdateBody(form) {
  return {
    names: [form.name],
    phoneNumber: form.phone || "",
    email: form.email || "",
    note: form.note || "",
    allergies: form.allergies || "",
    inviteStatus: form.inviteStatus,
    isChild: form.isChild ?? false,
    // Left out when it did not change: the guest's own count of adults and children stays.
    ...(form.companions != null && { numOfGuests: 1 + form.companions }),
    dieatary: form.dietary?.name ? form.dietary : { name: null, description: null },
  };
}

export const guestsService = {
  list(eventId, tableId) {
    const params = {};
    if (eventId) params.eventId = eventId;
    if (tableId) params.tableId = tableId;
    return api.get("/guests", { params });
  },

  /**
   * One page of the guest list with every household whole, and the totals of
   * the whole event. `list` stays for what needs everybody at once.
   *
   * @param {{status?: string, tableId?: string, q?: string, page?: number, size?: number}} params
   */
  householdPage(eventId, params) {
    return api.get("/guests/page/households", { params: compactParams({ eventId, ...params }) });
  },

  listPerTable(eventId, tableId) {
    const params = {};
    if (eventId) params.eventId = eventId;
    if (tableId) params.tableId = tableId;
    return api.get("/guests/perTable", { params });
  },

  getById(guestId) {
    return api.get(`/guests/${encodeURIComponent(guestId)}`);
  },

  create(payload) {
    return withPlanningActivation((params) => api.post("/guests", payload, { params }));
  },

  update(guestId, payload) {
    return api.put(`/guests/${encodeURIComponent(guestId)}`, payload);
  },

  updateTableNumber(guestId, payload) {
    return api.put(`/guests/${encodeURIComponent(guestId)}/table-number`, payload);
  },

  updateEventTable(guestId, payload) {
    return api.put(`/guests/${encodeURIComponent(guestId)}/event-table`, payload);
  },

  updateStatus(guestId, payload) {
    return api.put(`/guests/${encodeURIComponent(guestId)}/status`, payload);
  },

  remove(guestId) {
    return api.del(`/guests/${encodeURIComponent(guestId)}`);
  },

  getStatusCounts(eventId) {
    return api.get("/guests/status", { params: { eventId } });
  },

  getCount(eventId) {
    return api.get("/guests/count", { params: { eventId } });
  },

  sendNotification(eventId, lang) {
    const params = { eventId };
    if (lang) params.lang = lang;
    return api.post("/guests/notification", null, { params });
  },

  exportPdf(eventId) {
    return api.get("/guests/export", {
      params: { eventId },
      responseType: "blob"
    });
  },

  /** Every guest with their table; with the agency's paid plan (AG-28). */
  exportExcel(eventId) {
    return api.get("/guests/export.xlsx", {
      params: { eventId },
      responseType: "blob"
    });
  }
};
