import { computed, ref, watch } from "vue";
import { tablesService } from "@/services/tables.service";
import { guestsService, guestCreateBody, guestUpdateBody } from "@/services/guests.service";
import { onboardingStore } from "@/store/onboarding.store";
import { partySize } from "@/utils/partySize";
import { getErrorMessage } from "@/services/apiError";

function mapTable(dto) {
  return {
    id: dto.id,
    name: dto.title,
    capacity: dto.maxGuest,
    assigned: dto.assignedGuests || 0,
    reserved: dto.reservedSeats || 0,
    // Said they will not come, but still hold a place.
    declined: dto.declinedGuests || 0,
  };
}

function recomputeAssignedCounts(tables, guests) {
  const map = new Map(tables.map(t => [t.id, 0]));
  guests.forEach(g => {
    if (g.tableId && map.has(g.tableId)) map.set(g.tableId, map.get(g.tableId) + (g.people ?? 1));
  });
  return tables.map(t => ({ ...t, assigned: map.get(t.id) || 0 }));
}

export function useTablesSeating() {
  const eventId = computed(() => onboardingStore.eventId || "");
  const isDemo = computed(() => !eventId.value);

  const loading = ref(false);
  const error = ref(null);

  const tables = ref([]);
  const guests = ref([]);
  /** People still to be seated; kept while another table's guests are listed. */
  const unassignedPeople = ref(0);
  const selectedTableId = ref(null);

  async function load() {
    loading.value = true;
    error.value = null;

    try {
      if (isDemo.value) {
        tables.value = [];
        guests.value = [];
        selectedTableId.value = null;
        return;
      }

      const raw = (await tablesService.getTables(eventId.value)) || [];
      tables.value = raw.map(mapTable);
      selectedTableId.value = "unassigned";
      await loadGuests();

    } catch (e) {
      error.value = getErrorMessage(e);
    } finally {
      loading.value = false;
    }
  }

  async function loadGuests() {
    const tableId = selectedTableId.value === "unassigned" ? null : selectedTableId.value;
    const data = await guestsService.listPerTable(eventId.value, tableId);
    const list = Array.isArray(data) ? data : data?.items ?? data?.content ?? [];
    guests.value = list.map(dto => ({
      id: dto.id,
      name: dto.name,
      phone: dto.phoneNumber ?? null,
      email: dto.email ?? null,
      tableId: dto.tableNumber ?? null,
      status: (dto.inviteStatus || "PENDING").toLowerCase(),
      people: partySize(dto),
      isChild: dto.isChild ?? false,
      note: dto.note ?? "",
      dietaryPreferences: dto.dietaryPreferences ?? null,
      _raw: dto,
    }));
    if (tableId) return;
    // Who declined needs no table: nothing is left to do for them here.
    guests.value = guests.value.filter(g => g.status !== "declined");
    unassignedPeople.value = guests.value.reduce((sum, g) => sum + g.people, 0);
  }

  // Reload guests when selected table changes
  watch(selectedTableId, async (newVal, oldVal) => {
    if (!eventId.value || isDemo.value || oldVal === null) return;
    try {
      await loadGuests();
    } catch (e) {
      error.value = getErrorMessage(e);
    }
  });

  async function addTable(payload) {
    if (isDemo.value) {
      const id = `t-${Date.now()}`;
      tables.value = [...tables.value, { id, name: payload.name, capacity: payload.capacity, assigned: 0 }];
      selectedTableId.value = id;
      return;
    }
    await tablesService.createTable({
      eventId: eventId.value,
      title: payload.name,
      maxGuest: payload.capacity,
    });
    await load();
  }

  async function addGuest(payload) {
    if (isDemo.value) {
      const id = `demo-${Date.now()}`;
      guests.value = [{ id, name: payload.name, tableId: null, status: payload.status }, ...guests.value];
      tables.value = recomputeAssignedCounts(tables.value, guests.value);
      return;
    }
    await guestsService.create(guestCreateBody(payload, eventId.value));
    await load();
  }

  async function changeTable({ guestId, tableId }) {
    if (isDemo.value) {
      guests.value = guests.value.map(g => g.id === guestId ? { ...g, tableId } : g);
      tables.value = recomputeAssignedCounts(tables.value, guests.value);
      return;
    }
    await guestsService.updateTableNumber(guestId, { tableNumber: tableId });
    await load();
  }

  async function updateGuest(guestId, payload) {
    if (isDemo.value) {
      const g = guests.value.find(x => x.id === guestId);
      if (g) Object.assign(g, { name: payload.name, email: payload.email, note: payload.note });
      return;
    }
    await guestsService.update(guestId, guestUpdateBody(payload));
    await load();
  }

  async function removeGuest(guestId) {
    if (isDemo.value) {
      guests.value = guests.value.filter(g => g.id !== guestId);
      tables.value = recomputeAssignedCounts(tables.value, guests.value);
      return;
    }
    await tablesService.removeGuest(guestId);
    await load();
  }

  return {
    eventId,
    isDemo,
    loading,
    error,
    tables,
    guests,
    unassignedPeople,
    selectedTableId,
    load,
    addTable,
    addGuest,
    updateGuest,
    changeTable,
    removeGuest
  };
}
