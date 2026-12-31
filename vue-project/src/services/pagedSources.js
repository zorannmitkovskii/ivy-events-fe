import { eventsService } from "@/services/events.service";
import { guestsService } from "@/services/guests.service";
import { agencyRegistryService, unwrap as unwrapRegistry } from "@/services/agencyRegistry.service";
import { vendorWorkspaceService, unwrap as unwrapVendor } from "@/services/vendorWorkspace.service";
import { createPagedSource } from "@/services/pagedList";
import { guestTotals, matchingHouseholds, pageOfHouseholds } from "@/utils/guestPages";

/**
 * The long lists as their screens read them (IVA-12.4): paged by the server,
 * or by this browser over the old whole list while the server that answers
 * has no `…/page` endpoint yet. One source per screen instance, because it
 * remembers which of the two the server turned out to be.
 */

const includes = (value, text) => String(value || "").toLowerCase().includes(text);

/** Every event on the platform, for the administrator. */
export function adminEventsSource() {
  return createPagedSource({
    fetchPage: (params) => eventsService.adminPage(params),
    fetchAll: () => eventsService.getAll(),
    toList: (answer) => (Array.isArray(answer) ? answer : Array.isArray(answer?.data) ? answer.data : []),
    narrow(rows, { q, status, categoryType }) {
      const text = String(q || "").trim().toLowerCase();
      return rows.filter((event) =>
        (!text || includes(event.name, text))
        && (!status || event.status === status)
        && (!categoryType || event.categoryType === categoryType));
    },
  });
}

/** The agency registry with its per-status counts. The old list is asked per status. */
export function agencyRegistrySource() {
  return createPagedSource({
    fetchPage: (params) => agencyRegistryService.page(params),
    fetchAll: ({ status }) => agencyRegistryService.list(status || null),
    keyOf: ({ status }) => status || "",
    toList: (answer) => unwrapRegistry(answer)?.items || [],
    extras: (answer) => ({ counts: unwrapRegistry(answer)?.counts || null }),
    narrow(rows, { q }) {
      const text = String(q || "").trim().toLowerCase();
      if (!text) return rows;
      return rows.filter((row) =>
        [row.name, row.city, row.ownerName, row.ownerEmail, row.phone].some((value) => includes(value, text)));
    },
  });
}

/** A vendor's inbox. The old list already filters on the server, so it is asked again per filter. */
export function vendorInboxSource() {
  return createPagedSource({
    fetchPage: (params) => vendorWorkspaceService.inboxPage(params),
    fetchAll: ({ page: _page, size: _size, ...filters }) => vendorWorkspaceService.inbox(filters),
    keyOf: ({ workflow, source, q, service, eventFrom, eventTo }) =>
      [workflow, source, q, service, eventFrom, eventTo].map((value) => value || "").join("|"),
    toList: (answer) => {
      const rows = unwrapVendor(answer);
      return Array.isArray(rows) ? rows : [];
    },
  });
}

/** One event's guests, a page of households and single guests at a time. */
export function guestsSource() {
  return createPagedSource({
    fetchPage: ({ eventId, ...params }) => guestsService.householdPage(eventId, params),
    fetchAll: ({ eventId }) => guestsService.list(eventId, "all"),
    keyOf: ({ eventId }) => eventId,
    toList: (answer) => (Array.isArray(answer) ? answer : answer?.items ?? answer?.content ?? []),
    extras: (_answer, rows) => ({ totals: guestTotals(rows) }),
    narrow: matchingHouseholds,
    paginate: pageOfHouseholds,
  });
}
