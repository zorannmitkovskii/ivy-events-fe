/** What a year of a plan costs, in months of it; the server counts the same. */
export const YEAR_IN_MONTHS = 10;

/** 3430 → "3.430", as Macedonian writes it. */
export function planMoney(value) {
  if (value == null || value === "") return "";
  return Math.round(Number(value)).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ".");
}
