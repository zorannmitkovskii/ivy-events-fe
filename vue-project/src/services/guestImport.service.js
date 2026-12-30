import { api } from "@/services/api";
import { withPlanningActivation } from "@/services/planning.agency";

const unwrap = (response) => response?.data ?? response ?? null;

const url = (eventId, step) => `/events/${encodeURIComponent(eventId)}/guests/import/${step}`;

/** The client's own Content-Type is JSON, and axios would turn the form — file
 *  and all — into JSON to match it. Undefined lets the browser set the right one. */
function send(eventId, step, file, lang, { params, ...config } = {}) {
  const form = new FormData();
  form.append("file", file);
  return api.post(url(eventId, step), form, {
    params: { lang, ...params },
    headers: { "Content-Type": undefined },
    ...config,
  });
}

/** Uploading a guest list (TD-01): the same file goes to each step, the server keeps nothing between them. */
export const guestImportService = {
  /** What the import would do. Writes nothing. */
  preview(eventId, file, lang) {
    return send(eventId, "preview", file, lang).then(unwrap);
  },

  confirm(eventId, file, lang) {
    return withPlanningActivation((params) => send(eventId, "confirm", file, lang, { params })).then(unwrap);
  },

  /** The refused rows as a spreadsheet (Blob). */
  errors(eventId, file, lang) {
    return send(eventId, "errors.xlsx", file, lang, { responseType: "blob" });
  },

  /** The sample spreadsheet (Blob). */
  template(eventId, lang) {
    return api.get(url(eventId, "template.xlsx"), { params: { lang }, responseType: "blob" });
  },
};
