import { computed, onScopeDispose, ref, watch } from "vue";
import { guestsService, guestCreateBody, guestUpdateBody } from "@/services/guests.service";
import { householdsService } from "@/services/households.service";
import { guestsSource } from "@/services/pagedSources";
import { tablesService } from "@/services/tables.service";
import { onboardingStore } from "@/store/onboarding.store";
import { checkDraftLimit } from "@/utils/draftLimits";
import { partySize } from "@/utils/partySize";
import { NO_TABLE } from "@/utils/guestPages";
import { getErrorMessage } from "@/services/apiError";
import i18n from "@/i18n";

/**
 * Maps a BE guest DTO to the UI model used by GuestsTable / GuestsTableRow.
 *
 * BE DTO shape:
 *   id, eventId, name, note, tableNumber, dietaryPreferences (string|null),
 *   contactId, notificationType, inviteStatus, rsvpDate, isVip, checkInStatus, createdAt, updatedAt
 */
function mapGuest(dto) {
  return {
    id: dto.id,
    name: dto.name,
    email: dto.email ?? null,
    status: replyStatus(dto.inviteStatus),
    householdKey: dto.householdKey ?? null,
    householdName: dto.householdName ?? null,
    householdPrimary: dto.householdPrimary ?? false,
    householdAllowance: dto.householdAllowance ?? null,
    people: partySize(dto),
    plus: Math.max(0, partySize(dto) - 1),
    /** Who wrote the answer: MANUAL, IMPORT or ONLINE; null for the older ones. */
    replySource: dto.replySource ?? null,
    tableId: dto.tableNumber ?? null,
    dietary: formatDietary(dto.dietaryPreferences),
    phone: dto.phoneNumber ?? null,
    note: dto.note ?? "",
    answers: dto.answers ?? [],
    isChild: dto.isChild ?? false,
    isVip: dto.isVip ?? false,
    notificationType: dto.notificationType ?? null,
    _raw: dto
  };
}

/** INVITED is "asked, not answered yet" — pending, to the couple reading the list. */
function replyStatus(inviteStatus) {
  const status = (inviteStatus || "PENDING").toLowerCase();
  return status === "invited" ? "pending" : status;
}

/**
 * The dietary choice as a code the row can translate, plus the guest's own
 * words for "other". The server answers `{ name, description }`; an RSVP
 * reply stores the code in lower case ("gluten_free").
 */
function formatDietary(dp) {
  if (!dp) return null;
  const code = String(typeof dp === "string" ? dp : dp.name || dp.value || "").toUpperCase();
  if (!code || code === "NO_RESTRICTIONS") return null;
  return { code, description: typeof dp === "string" ? null : dp.description || null };
}

function distinct(guests) {
  const seen = new Set();
  return guests.filter((guest) => !seen.has(guest.id) && seen.add(guest.id));
}

/** Households and single guests on a page; the rest comes with "show more" (IVA-12.4). */
const PAGE_SIZE = 50;
const SEARCH_DEBOUNCE_MS = 250;
const NO_TOTALS = { total: 0, confirmed: 0, pending: 0, declined: 0 };

export const GUEST_FILTERS = { q: "", rsvp: "all", table: "all" };
/** What the server calls the choices of the RSVP filter. */
const RSVP = { confirmed: "CONFIRMED", pending: "PENDING,INVITED", declined: "DECLINED" };

/**
 * One event's guests, a page at a time with households whole.
 *
 * <p>The filters work on the server: the page on screen is not the list. The
 * totals are the whole event's, whatever the filters say.
 *
 * @param initialFilters  what the address asked for
 * @param onFilters       (filters) => called when they change, to keep them in the address
 */
export function useGuests({ initialFilters = {}, onFilters } = {}) {
  const eventId = computed(() => onboardingStore.eventId);
  const source = guestsSource();

  const filters = ref({ ...GUEST_FILTERS, ...initialFilters });
  const filtered = computed(() =>
    Boolean(filters.value.q.trim()) || filters.value.rsvp !== "all" || filters.value.table !== "all"
  );

  const items = ref([]);
  const tables = ref([]);
  const totals = ref(NO_TOTALS);
  /** Guests the filters keep, families whole, on all the pages; and those the filters themselves let through. */
  const listed = ref(0);
  const matches = ref(0);
  const loadedPages = ref(0);
  const totalPages = ref(0);
  const hasMore = computed(() => loadedPages.value < totalPages.value);

  /** Nothing to show yet. A filter or a save reads the list again under what is on screen. */
  const loading = ref(false);
  const refreshing = ref(false);
  const loadingMore = ref(false);
  const error = ref(null);
  const moreError = ref(null);

  /** No event chosen: nothing to list and nothing to import into. */
  const isDemo = computed(() => !eventId.value);

  const pageQuery = (page) => ({
    eventId: eventId.value,
    q: filters.value.q.trim(),
    status: RSVP[filters.value.rsvp],
    tableId: { all: "", unassigned: NO_TABLE }[filters.value.table] ?? filters.value.table,
    page,
    size: PAGE_SIZE
  });

  /** Only the newest answer counts: a slow search must not overwrite the one typed after it. */
  let asked = 0;

  function clear() {
    items.value = [];
    tables.value = [];
    totals.value = NO_TOTALS;
    listed.value = 0;
    matches.value = 0;
    loadedPages.value = 0;
    totalPages.value = 0;
  }

  function take(found, rows, pages) {
    items.value = distinct(rows);
    totals.value = found.totals ?? NO_TOTALS;
    listed.value = found.totalElements;
    matches.value = found.matches ?? found.totalElements;
    totalPages.value = found.totalPages;
    loadedPages.value = pages;
  }

  /** The first `wanted` pages, or as many as there still are. */
  async function readPages(wanted) {
    const rows = [];
    let found = null;
    let read = 0;
    do {
      found = await source.load(pageQuery(read));
      rows.push(...found.content.map(mapGuest));
      read += 1;
    } while (read < wanted && read < found.totalPages);
    return { found, rows, read };
  }

  /**
   * The list again. After a save the pages already on screen are read again,
   * so it does not jump back to its start under the couple's hand; after a
   * filter it starts over.
   */
  async function load({ fromStart = false } = {}) {
    const turn = ++asked;
    error.value = null;
    moreError.value = null;
    if (isDemo.value) {
      clear();
      loading.value = false;
      refreshing.value = false;
      return;
    }
    loading.value = loadedPages.value === 0;
    refreshing.value = true;
    try {
      source.invalidate();
      const [{ found, rows, read }, tableList] = await Promise.all([
        readPages(fromStart ? 1 : Math.max(1, loadedPages.value)),
        tablesService.getTables(eventId.value)
      ]);
      if (turn !== asked) return;
      take(found, rows, read);
      tables.value = (tableList || []).map(t => ({
        id: t.id,
        name: t.title,
        capacity: t.maxGuest ?? 0,
        assigned: t.assignedGuests ?? 0,
        reserved: t.reservedSeats ?? 0,
      }));
      forgetUnknownTable();
    } catch (e) {
      if (turn !== asked) return;
      // Never invented guests: a couple would take them for their own list.
      clear();
      error.value = getErrorMessage(e);
    } finally {
      if (turn === asked) {
        loading.value = false;
        refreshing.value = false;
      }
    }
  }

  const run = () => load();

  /** An old address may name a table that is gone, or another event's: no guest would ever match it. */
  function forgetUnknownTable() {
    const { table } = filters.value;
    if (table === "all" || table === "unassigned" || tables.value.some((one) => one.id === table)) return;
    filters.value = { ...filters.value, table: "all" };
  }

  async function loadMore() {
    if (loadingMore.value || refreshing.value || !hasMore.value) return;
    const turn = asked;
    loadingMore.value = true;
    moreError.value = null;
    try {
      const found = await source.load(pageQuery(loadedPages.value));
      // The list was read again while this page was on its way: it belongs to the old one.
      if (turn !== asked) return;
      take(found, [...items.value, ...found.content.map(mapGuest)], loadedPages.value + 1);
    } catch (e) {
      if (turn === asked) moreError.value = getErrorMessage(e);
    } finally {
      loadingMore.value = false;
    }
  }

  /** Everybody on the list, whatever is on screen: for what is done to all of them at once. */
  async function loadEverybody() {
    if (isDemo.value) return [];
    if (!filtered.value && !hasMore.value && !refreshing.value) return items.value;
    const answer = await guestsService.list(eventId.value, "all");
    const list = Array.isArray(answer) ? answer : answer?.items ?? answer?.content ?? [];
    return list.map(mapGuest);
  }

  watch(eventId, () => {
    clear();
    load({ fromStart: true });
  }, { immediate: true });

  let searchTimer;
  watch(filters, (now, before) => {
    clearTimeout(searchTimer);
    const apply = () => {
      onFilters?.(filters.value);
      return load({ fromStart: true });
    };
    if (now.q !== before.q) searchTimer = setTimeout(apply, SEARCH_DEBOUNCE_MS);
    else apply();
  });
  onScopeDispose(() => clearTimeout(searchTimer));

  // Mutations
  const updateTable = async (guestId, tableNumber) => {
    await guestsService.updateTableNumber(guestId, { tableNumber: tableNumber || null });
    await run();
  };

  /** Room for this many more people; a household counts each of its members. */
  const requireRoomFor = (newcomers) => {
    if (!eventId.value) throw new Error(i18n.global.t("errors.noEvent"));
    if (!newcomers) return;
    const limitHit = checkDraftLimit("guests", totals.value.total + newcomers - 1);
    if (limitHit) {
      // Thrown, so the form stays open and says why; the list stays on the page.
      throw new Error(i18n.global.t("errors.draftLimit.guests", { n: limitHit.limit }));
    }
  };

  const addGuest = async (payload) => {
    requireRoomFor(1);
    await guestsService.create(guestCreateBody(payload, eventId.value));
    await run();
  };

  const updateGuest = async (guestId, payload) => {
    await guestsService.update(guestId, guestUpdateBody(payload));
    await run();
  };

  const removeGuest = async (guestId) => {
    await guestsService.remove(guestId);
    await run();
  };

  /** @param key the household being edited, or null for a new one */
  const saveHousehold = async (key, body) => {
    requireRoomFor(body.members.filter((m) => !m.id).length);
    if (key) await householdsService.update(eventId.value, key, body);
    else await householdsService.create(eventId.value, body);
    await run();
  };

  const removeHousehold = async (key, withMembers) => {
    await householdsService.remove(eventId.value, key, withMembers);
    await run();
  };

  return {
    items,
    tables,
    totals,
    listed,
    matches,
    filters,
    filtered,
    loading,
    refreshing,
    loadingMore,
    hasMore,
    error,
    moreError,
    run,
    loadMore,
    loadEverybody,
    addGuest,
    updateGuest,
    updateTable,
    removeGuest,
    saveHousehold,
    removeHousehold,
    isDemo
  };
}
