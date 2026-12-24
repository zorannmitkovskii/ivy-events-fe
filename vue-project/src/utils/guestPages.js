import { pageOfList } from "@/services/pagedList";

/**
 * The guest list paged by household, for a server that cannot do it yet
 * (IVA-12.4). The same rules as its `/guests/page/households`: a household is
 * one entry and never split, and one member who matches brings the rest.
 *
 * <p>Rows are the server's own guests, as `/guests` lists them.
 */

/** The address of the "no table" filter, on the server and here. */
export const NO_TABLE = "none";

const entryOf = (guest) => guest.householdKey?.trim() || guest.id;
const statusOf = (guest) => guest.inviteStatus || "PENDING";
const includes = (value, text) => String(value || "").toLowerCase().includes(text);

/** @param {{status?: string, tableId?: string, q?: string}} filters as the server takes them */
function matcher({ status, tableId, q }) {
  const statuses = status ? status.split(",") : null;
  const text = String(q || "").trim().toLowerCase();
  return (guest) =>
    (!statuses || statuses.includes(statusOf(guest)))
    && (!tableId || (tableId === NO_TABLE ? !guest.tableNumber : guest.tableNumber === tableId))
    && (!text || [guest.name, guest.email, guest.householdName].some((value) => includes(value, text)));
}

export function matchingHouseholds(guests, filters) {
  const kept = new Set(guests.filter(matcher(filters)).map(entryOf));
  return guests.filter((guest) => kept.has(entryOf(guest)));
}

export function pageOfHouseholds(guests, params) {
  const entries = new Map();
  for (const guest of guests) {
    const key = entryOf(guest);
    if (!entries.has(key)) entries.set(key, []);
    entries.get(key).push(guest);
  }
  const page = pageOfList([...entries.values()], params.page, params.size);
  return {
    ...page,
    content: page.content.flat(),
    totalEntries: page.totalElements,
    totalElements: guests.length,
    matches: guests.filter(matcher(params)).length,
  };
}

export function guestTotals(guests) {
  const count = (status) => guests.filter((guest) => statusOf(guest) === status).length;
  const confirmed = count("CONFIRMED");
  const declined = count("DECLINED");
  return { total: guests.length, confirmed, pending: guests.length - confirmed - declined, declined };
}
