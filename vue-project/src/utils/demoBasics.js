import { DESIGN_PRESETS } from "@/config/designPresets/index.js";
import { getFutureWeddingDate, toLocalISO } from "@/utils/date";

/**
 * FD-06a §3: which of the names, date and place are still a design's example.
 *
 * "Edit this invitation" opens the editor without the basics step, so the
 * example couple can reach "Done" untouched, or half replaced (typing one name
 * leaves the other). Judged by value, so it also holds after a reload, in
 * another design and once the draft is an event.
 *
 * @param {object} config the invitation's config (names, start, venue)
 * @returns {string[]} the Info panel's fields, in its order
 */
export function demoBasicsLeft(config = {}) {
  const demos = Object.values(DESIGN_PRESETS).map((p) => p.defaultConfig || {});
  const isDemo = (key) => !!config[key] && demos.some((d) => d[key] === config[key]);
  const left = [];
  // Either name: a real couple may share one with the example, which is why
  // the editor only points at it once and never blocks.
  if (isDemo("brideName") || isDemo("groomName")) left.push("brideName");
  if (config.weddingDateTime === toLocalISO(getFutureWeddingDate(), "16:00:00")) left.push("date");
  if (isDemo("venue")) left.push("location");
  return left;
}
