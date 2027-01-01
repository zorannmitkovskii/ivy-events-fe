import { api } from "@/services/api";
import { withPlanningActivation } from "@/services/planning.agency";

const unwrap = (response) => response?.data ?? response ?? null;

const url = (eventId, step) => `/events/${encodeURIComponent(eventId)}/guests/import/${step}`;

/** Which field each column the server did not recognise holds: {3: "PHONE"} as "3:PHONE". */
function chosen(columns) {
  const pairs = Object.entries(columns ?? {}).map(([index, field]) => `${index}:${field}`);
  return pairs.length ? { column: pairs.join(",") } : {};
}

/** The client's own Content-Type is JSON, and axios would turn the form — file
 *  and all — into JSON to match it. Undefined lets the browser set the right one. */
function send(eventId, step, file, lang, columns, { params, fields = {}, ...config } = {}) {
  const form = new FormData();
  form.append("file", file);
  for (const [name, value] of Object.entries(fields)) if (value) form.append(name, value);
  return api.post(url(eventId, step), form, {
    params: { lang, ...chosen(columns), ...params },
    headers: { "Content-Type": undefined },
    ...config,
  });
}

/** Uploading a guest list (TD-01): the same file goes to each step, the server keeps nothing between them. */
export const guestImportService = {
  /** What the import would do. Writes nothing. */
  preview(eventId, file, lang, columns) {
    return send(eventId, "preview", file, lang, columns).then(unwrap);
  },

  /**
   * @param {object} decisions what to do with each possible duplicate: {12: "LINK"}
   * @param {string} importId the same for every try of one confirmation, so that it is written once
   * @param {string} context whose preview it was, as the server named it (AST-01)
   */
  confirm(eventId, file, lang, columns, decisions, importId, context) {
    const fields = { importId, context, decision: Object.entries(decisions ?? {}).map(([row, choice]) => `${row}:${choice}`).join(",") };
    return withPlanningActivation((params) => send(eventId, "confirm", file, lang, columns, { params, fields })).then(unwrap);
  },

  /** The refused rows as a spreadsheet (Blob). */
  errors(eventId, file, lang, columns) {
    return send(eventId, "errors.xlsx", file, lang, columns, { responseType: "blob" });
  },

  /** The sample spreadsheet (Blob). */
  template(eventId, lang) {
    return api.get(url(eventId, "template.xlsx"), { params: { lang }, responseType: "blob" });
  },
};
