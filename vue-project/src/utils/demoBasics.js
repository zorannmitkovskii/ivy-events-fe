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
 * @param {string} [design] the design it is open in
 * @returns {string[]} the Info panel's fields, in its order
 */
export function demoBasicsLeft(config = {}, design = '') {
  const demos = Object.values(DESIGN_PRESETS).map((p) => p.defaultConfig || {});
  const isDemo = (key) => !!config[key] && demos.some((d) => d[key] === config[key]);
  const left = [];
  // Every design has example names of its own, so between them they hold most
  // first names: only a whole example (both names), or one name of the design
  // it is open in. A real couple may still share that one, which is why the
  // editor only points at it once and never blocks.
  const same = (d, key) => !!d[key] && d[key] === config[key];
  const own = DESIGN_PRESETS[design]?.defaultConfig || {};
  const whole = demos.some((d) => same(d, "brideName") && (d.groomName
    ? same(d, "groomName")
    // One name alone says nothing; a name and surname, or an event's title, does.
    : !config.groomName && d.brideName.includes(" ")));
  if (whole || same(own, "brideName") || same(own, "groomName")) left.push("brideName");
  if (config.weddingDateTime === toLocalISO(getFutureWeddingDate(), "16:00:00")) left.push("date");
  if (isDemo("venue")) left.push("location");
  return left;
}
