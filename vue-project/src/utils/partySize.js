import { confirmDialog } from "@/composables/useConfirm";

/** How many people a guest stands for, themselves included. The server counts the same way. */
export function partySize(guest) {
  if (guest.adultCount != null || guest.childCount != null) {
    return (guest.adultCount || 0) + (guest.childCount || 0);
  }
  return guest.numOfGuests ?? 1;
}

/**
 * Asks before a table gets more people than it has places. An extra chair is
 * the organizer's decision; doing it without noticing is not.
 *
 * @param {{name: string, capacity?: number, assigned?: number}|undefined} table none when the seat is taken away
 * @returns {Promise<boolean>} whether to go on
 */
export async function mayFillTable(table, people, t) {
  // Seats kept free are not on offer either (AG-100).
  const taken = (table?.assigned || 0) + (table?.reserved || 0);
  if (!table?.capacity || taken + people <= table.capacity) return true;
  return confirmDialog(
    t("guests.tableFull", { table: table.name, capacity: table.capacity, assigned: taken, people }),
    { confirmLabel: t("guests.tableFullConfirm") }
  );
}
