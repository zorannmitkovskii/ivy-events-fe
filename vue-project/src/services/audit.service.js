import { api } from "@/services/api";

/**
 * The audit log, for the platform's administrators (IVA-8.3): who did what,
 * to which record and when. Read only; the server returns the newest first
 * and deletes rows itself once they pass the retention period.
 */
export const auditService = {
  /**
   * Every filter is optional and they narrow together (AND). An empty one is
   * left out rather than sent blank: a blank uuid or date reaches Spring as a
   * 400, so clearing a filter would look like a server error.
   *
   * @param from inclusive, `to` exclusive: ISO-8601 instants with an offset.
   * @param size at most 200 on the server.
   */
  list({ eventId, actorId, action, entityType, entityId, from, to, page = 0, size = 50 } = {}) {
    const params = { page, size };
    const filters = { eventId, actorId, action, entityType, entityId, from, to };
    for (const [key, value] of Object.entries(filters)) {
      const text = typeof value === "string" ? value.trim() : value;
      if (text) params[key] = text;
    }
    return api.get("/admin/audit", { params });
  },

  /** The same trail for an agency's owner: only its own, only what may be shown (AG-56). `to` is exclusive. */
  async ofAgency({ eventId, kind, from, to, page = 0 } = {}) {
    const params = { page, size: 30 };
    for (const [key, value] of Object.entries({ eventId, kind, from, to })) if (value) params[key] = value;
    const response = await api.get("/crm/agency/history", { params });
    return response?.data ?? null;
  },
};
