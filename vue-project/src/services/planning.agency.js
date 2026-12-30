import i18n from "@/i18n";
import { api } from "@/services/api";
import { confirmDialog } from "@/composables/useConfirm";

const unwrap = (response) => response?.data ?? response ?? null;
const url = (eventId) => `/events/${encodeURIComponent(eventId)}/planning`;

/** An agency's event and its place in the agency's package (AG-05). `state` is null for any other event. */
export const agencyPlanningService = {
  get: (eventId) => api.get(url(eventId)).then(unwrap),
  activate: (eventId) => api.post(`${url(eventId)}/activate`).then(unwrap),
  archive: (eventId) => api.post(`${url(eventId)}/archive`).then(unwrap),
  restore: (eventId) => api.post(`${url(eventId)}/restore`).then(unwrap),
};

/**
 * Sends something that puts guests on a list. When the event is an agency's
 * draft the server refuses; the person is told what activating takes, and only
 * on their yes is it sent again, to activate and save in one step.
 *
 * @param {(config: object) => Promise} send called with the request's extra params
 */
export async function withPlanningActivation(send) {
  try {
    return await send({});
  } catch (refusal) {
    if (refusal?.errorCode !== "BR_AGENCY_EVENT_NOT_ACTIVATED") throw refusal;
    const { used = "0", limit = "" } = refusal.validationErrors || {};
    const t = i18n.global.t;
    if (limit && Number(used) >= Number(limit)) {
      throw Object.assign(new Error(t("agencyPlanning.full", { limit })), { errorCode: "BR_AGENCY_EVENT_LIMIT" });
    }
    const question = limit
      ? t("agencyPlanning.askLimited", { used: Number(used) + 1, limit })
      : t("agencyPlanning.ask");
    if (!(await confirmDialog(question, { confirmLabel: t("agencyPlanning.activateAndAdd") }))) {
      throw Object.assign(new Error(t("agencyPlanning.notActivated")), { errorCode: refusal.errorCode });
    }
    return send({ activatePlanning: true });
  }
}
