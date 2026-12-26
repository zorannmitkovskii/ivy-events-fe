/**
 * What a prom invitation says besides the person's name: the school, the class
 * and the generation. The same shape and limits as the server's SchoolInfo.
 */
export const SCHOOL_LIMITS = Object.freeze({ school: 120, klas: 40, generation: 60 });
export const SCHOOL_FIELDS = Object.freeze(Object.keys(SCHOOL_LIMITS));

/** Every field present, whatever was stored; as typed (spaces stay). */
export function schoolInfoOf(info) {
  return Object.fromEntries(SCHOOL_FIELDS.map((f) => [f, String(info?.[f] ?? '').slice(0, SCHOOL_LIMITS[f])]));
}

/** What guests see and what is saved: trimmed. */
export function enteredSchoolInfo(info) {
  return Object.fromEntries(Object.entries(schoolInfoOf(info)).map(([f, value]) => [f, value.trim()]));
}

export function hasSchoolInfo(info) {
  return Object.values(enteredSchoolInfo(info)).some(Boolean);
}
