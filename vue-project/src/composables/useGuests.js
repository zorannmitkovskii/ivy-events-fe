import { ref, computed, watchEffect } from "vue";
import { guestsService, guestCreateBody, guestUpdateBody } from "@/services/guests.service";
import { householdsService } from "@/services/households.service";
import { tablesService } from "@/services/tables.service";
import { onboardingStore } from "@/store/onboarding.store";
import { checkDraftLimit } from "@/utils/draftLimits";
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
    plus: dto.plus ?? 0,
    tableId: dto.tableNumber ?? null,
    dietary: formatDietary(dto.dietaryPreferences),
    phone: dto.phoneNumber ?? null,
    note: dto.note ?? "",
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

export function useGuests() {
  const eventId = computed(() => onboardingStore.eventId);

  const filters = ref({
    q: "",
    rsvp: "all",
    table: "all"
  });

  const rawList = ref([]);
  const tables = ref([]);
  const loading = ref(false);
  const error = ref(null);

  /** No event chosen: nothing to list and nothing to import into. */
  const isDemo = computed(() => !eventId.value);

  const run = async () => {
    loading.value = true;
    error.value = null;

    try {
      if (isDemo.value) {
        rawList.value = [];
        tables.value = [];
        return;
      }

      const [data, tRes] = await Promise.all([
        guestsService.list(eventId.value, "all"),
        tablesService.getTables(eventId.value)
      ]);
      const list = Array.isArray(data) ? data : data?.items ?? data?.content ?? [];
      rawList.value = list.map(mapGuest);
      tables.value = (tRes || []).map(t => ({
        id: t.id,
        name: t.title,
        capacity: t.maxGuest ?? 0,
        assigned: t.assignedGuests ?? 0,
      }));
    } catch (e) {
      // Never invented guests: a couple would take them for their own list.
      rawList.value = [];
      tables.value = [];
      error.value = getErrorMessage(e);
    } finally {
      loading.value = false;
    }
  };

  // (re)load when eventId changes
  watchEffect(() => {
    if (eventId.value) run();
  });

  // Client-side filtering
  const items = computed(() => {
    let list = rawList.value;

    const q = (filters.value.q || "").trim().toLowerCase();
    if (q) {
      list = list.filter(
        (g) => g.name.toLowerCase().includes(q) || (g.email && g.email.toLowerCase().includes(q))
      );
    }

    if (filters.value.rsvp !== "all") {
      list = list.filter((g) => g.status === filters.value.rsvp);
    }

    if (filters.value.table !== "all") {
      if (filters.value.table === "unassigned") {
        list = list.filter((g) => !g.tableId);
      } else {
        list = list.filter((g) => g.tableId === filters.value.table);
      }
    }

    return list;
  });

  const totals = computed(() => {
    const all = rawList.value;
    return {
      total: all.length,
      confirmed: all.filter((g) => g.status === "confirmed").length,
      pending: all.filter((g) => g.status === "pending").length,
      declined: all.filter((g) => g.status === "declined").length
    };
  });

  const applyFilters = () => {}; // filtering is reactive now

  // Mutations
  const updateTable = async (guestId, tableNumber) => {
    await guestsService.updateTableNumber(guestId, { tableNumber: tableNumber || null });
    await run();
  };

  /** Room for this many more people; a household counts each of its members. */
  const requireRoomFor = (newcomers) => {
    if (!eventId.value) throw new Error(i18n.global.t("errors.noEvent"));
    if (!newcomers) return;
    const limitHit = checkDraftLimit("guests", rawList.value.length + newcomers - 1);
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
    /** Everybody, whatever the filters show. */
    allGuests: rawList,
    tables,
    totals,
    filters,
    loading,
    error,
    run,
    applyFilters,
    addGuest,
    updateGuest,
    updateTable,
    removeGuest,
    saveHousehold,
    removeHousehold,
    isDemo
  };
}
