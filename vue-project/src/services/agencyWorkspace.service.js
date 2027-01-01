import { api } from "@/services/api";

/**
 * The agency workspace: its home and its event list.
 *
 * <p>Both answer for whoever is asking. An agency owner gets the whole
 * organization, the team and the money; a member gets the events they lead or
 * assist on and the work assigned to them. The server decides which from the
 * token — nothing sent from here can widen it.
 */
const filled = (params) => Object.fromEntries(Object.entries(params).filter(([, value]) => value));

export const agencyWorkspaceService = {
  /** @param range how many days ahead "this week" looks: 7 or 14 on the screen */
  home(range = 7) {
    return api.get("/analytics/agency/home", { params: { range } });
  },

  /** Owner only: every vendor booking on the agency's events — held, confirmed and cancelled. */
  vendors() {
    return api.get("/analytics/agency/vendors");
  },

  /**
   * Owner only: the event list as a CSV, built on the server from the same
   * rows. Returns the file as a Blob, ready to hand to a download link.
   */
  exportEvents(filters = {}) {
    const params = {};
    for (const [key, value] of Object.entries(filters)) {
      if (value !== undefined && value !== null && value !== "") params[key] = value;
    }
    return api.get("/analytics/agency/events/export", { params, responseType: "blob" });
  },

  /** Owner only: requests by source and organizer; `from` and `to` are days a request came (AG-119). */
  conversion(period) {
    return api.get("/analytics/agency/reports/conversion", { params: filled(period) });
  },

  /** Owner only: what each of the team carries between two days (AG-121). */
  teamReport(period) {
    return api.get("/analytics/agency/reports/team", { params: period });
  },

  /** Sales, costs and margin of all events (AG-120). */
  financeReport(asked) {
    return api.get("/analytics/agency/reports/finance", { params: filled(asked) });
  },

  exportFinanceReport(asked) {
    return api.get("/analytics/agency/reports/finance/export", { params: filled(asked), responseType: "blob" });
  },

  /** Owner only: vendors of one category, compared (AG-122). */
  vendorReport(asked) {
    return api.get("/analytics/agency/reports/vendors", { params: filled(asked) });
  },

  exportVendorReport(asked) {
    return api.get("/analytics/agency/reports/vendors/export", { params: filled(asked), responseType: "blob" });
  },

  /** Every task on the viewer's agency events, with who has each one, the team and the events. */
  tasks() {
    return api.get("/analytics/agency/tasks");
  },

  /** Events, deadlines and appointments on one calendar, in the agency's zone (AG-59). */
  calendar() {
    return api.get("/analytics/agency/calendar");
  },

  /** Seven days of the team from this one: terms, clashes, absences and who is free (AG-54). */
  async teamWeek(from) {
    const answer = await api.get("/analytics/agency/team-week", { params: { from } });
    return answer?.data?.data ?? answer?.data;
  },

  addAbsence({ userId, from, until, note }) {
    return api.post("/analytics/agency/team-week/absences", { userId, from, until, note: note || null });
  },

  removeAbsence(id) {
    return api.del(`/analytics/agency/team-week/absences/${encodeURIComponent(id)}`);
  },

  /** What the calendar's filters leave of a period, as an .ics file (AG-61). Payments never are in it. */
  exportCalendar({ from, to }, { kind, eventId, person, due, drafts } = {}) {
    const params = { from, to, drafts: drafts !== false };
    for (const [key, value] of Object.entries({ kind, eventId, person, due: due?.toUpperCase() })) if (value) params[key] = value;
    return api.get("/analytics/agency/calendar/export", { params, responseType: "blob" });
  },

  /**
   * @param filters q, status, withinDays, and leadId (owner) or myRole (member).
   *     Empty values are left out: a blank enum reaches Spring as a 400.
   */
  events(filters = {}) {
    const params = {};
    for (const [key, value] of Object.entries(filters)) {
      if (value !== undefined && value !== null && value !== "") params[key] = value;
    }
    return api.get("/analytics/agency/events", { params });
  },
};
