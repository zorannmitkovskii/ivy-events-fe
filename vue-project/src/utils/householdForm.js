/**
 * The household part of the guest form, apart from how it is drawn.
 *
 * Every member carries their own contact, although only the primary's is shown
 * and sent: handing the role over must not overwrite somebody's own number.
 */

export const MAX_MEMBERS = 50;
export const DIETARY_CODES = ["VEGETARIAN", "VEGAN", "GLUTEN_FREE", "FISH", "CHICKEN", "OTHER"];
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

let nextUid = 1;

export function newMember(fields = {}) {
  return {
    uid: nextUid++,
    id: null,
    name: "",
    child: false,
    dietary: "",
    dietaryNote: "",
    email: "",
    phone: "",
    note: "",
    primary: false,
    ...fields,
  };
}

export function emptyHousehold() {
  return { name: "", allowance: "", members: [newMember({ primary: true })] };
}

/** Guests as the list holds them, the primary first. */
export function householdFrom(guests) {
  const members = guests.map((guest) => {
    const code = String(guest.dietary?.code || "");
    return newMember({
      id: guest.id,
      name: guest.name || "",
      child: !!guest.isChild,
      dietary: DIETARY_CODES.includes(code) ? code : "",
      dietaryNote: guest.dietary?.description || "",
      email: guest.email || "",
      phone: guest.phone || "",
      note: guest.note || "",
      primary: !!guest.householdPrimary,
    });
  });
  if (!members.some((m) => m.primary)) members[0].primary = true;
  members.sort((a, b) => Number(b.primary) - Number(a.primary));
  return { name: guests[0].householdName || "", allowance: guests[0].householdAllowance ?? "", members };
}

export function primaryOf(household) {
  return household.members.find((m) => m.primary);
}

/** The new primary keeps their own contact; without one, takes over the old one's. */
export function makePrimary(household, uid) {
  const before = primaryOf(household);
  const next = household.members.find((m) => m.uid === uid);
  if (!next || next === before) return;
  if (!next.email && !next.phone) {
    next.email = before.email;
    next.phone = before.phone;
  }
  before.primary = false;
  next.primary = true;
}

export function removeMember(household, uid) {
  const gone = household.members.find((m) => m.uid === uid);
  if (!gone || household.members.length === 1) return;
  household.members = household.members.filter((m) => m !== gone);
  if (gone.primary) household.members[0].primary = true;
}

/** What is missing, as message keys: `{ name, allowance, email, members: { uid: key } }`. */
export function householdErrors(household) {
  const errors = {};
  if (!household.name.trim()) errors.name = "households.errors.name";
  const allowance = household.allowance;
  if (allowance !== "" && allowance !== null
    && !(Number.isInteger(Number(allowance)) && allowance >= 1 && allowance <= MAX_MEMBERS)) {
    errors.allowance = "households.errors.allowance";
  }
  const email = primaryOf(household).email.trim();
  if (email && !EMAIL.test(email)) errors.email = "guests.emailInvalid";
  const nameless = household.members.filter((m) => !m.name.trim());
  if (nameless.length) errors.members = Object.fromEntries(nameless.map((m) => [m.uid, "tables.errors.nameRequired"]));
  return errors;
}

export function householdBody(household) {
  const primary = primaryOf(household);
  return {
    name: household.name.trim(),
    allowance: household.allowance === "" || household.allowance === null ? null : Number(household.allowance),
    email: primary.email.trim() || null,
    phone: primary.phone.trim() || null,
    note: primary.note.trim() || null,
    members: household.members.map((m) => ({
      id: m.id,
      name: m.name.trim(),
      child: m.child,
      dietary: m.dietary || null,
      dietaryNote: m.dietary === "OTHER" ? m.dietaryNote.trim() || null : null,
      primary: m.primary,
    })),
  };
}
