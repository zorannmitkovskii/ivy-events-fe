/** Which birthday a birthday invitation is for ("turning 5"). The children's pages have room for two digits (the server allows 120). */
export const AGE_MAX = 99;

/** The age as a whole number from 1 to AGE_MAX, or '' when there is none. */
export function ageOf(value) {
  const text = String(value ?? '').trim();
  const age = /^\d{1,3}$/.test(text) ? Number(text) : 0;
  return age >= 1 && age <= AGE_MAX ? age : '';
}
