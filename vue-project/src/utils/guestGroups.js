/**
 * The guest list with each household together, where its first member stood.
 *
 * @param shown the guests the filters let through
 * @param all everybody, so a household's numbers do not change with a filter
 * @returns {Array<{key: string, guest?: object, household?: object}>}
 */
export function groupGuests(shown, all = shown) {
  const families = new Map();
  for (const guest of all) {
    if (!guest.householdKey) continue;
    if (!families.has(guest.householdKey)) families.set(guest.householdKey, []);
    families.get(guest.householdKey).push(guest);
  }

  const entries = [];
  const open = new Map();
  for (const guest of shown) {
    const everyone = families.get(guest.householdKey);
    if (!everyone) {
      entries.push({ key: String(guest.id), guest });
      continue;
    }
    if (!open.has(guest.householdKey)) {
      const household = {
        key: guest.householdKey,
        name: guest.householdName,
        everyone,
        members: [],
        coming: people(everyone.filter((g) => g.status === "confirmed")),
        seats: Math.max(people(everyone), guest.householdAllowance || 0),
        primary: everyone.find((g) => g.householdPrimary) || everyone[0],
      };
      open.set(guest.householdKey, household);
      entries.push({ key: `household:${guest.householdKey}`, household });
    }
    open.get(guest.householdKey).members.push(guest);
  }
  for (const household of open.values()) {
    household.members.sort((a, b) => Number(b === household.primary) - Number(a === household.primary));
  }
  return entries;
}

const people = (guests) => guests.reduce((sum, guest) => sum + (guest.people ?? 1), 0);

/** What the family as a whole still has to say: their link is one for everybody. */
export function householdStatus(household) {
  const statuses = household.everyone.map((g) => g.status);
  if (statuses.includes("confirmed")) return "confirmed";
  return statuses.includes("pending") ? "pending" : "declined";
}
