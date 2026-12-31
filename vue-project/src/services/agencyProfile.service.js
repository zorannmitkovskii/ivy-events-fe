import { api } from "@/services/api";

const PROFILE = "/crm/agency/profile";
const unwrap = (response) => response?.data ?? null;

/** The agency's business profile: what its public page shows, and the billing only it and Ivy see (AG-47). */
export const agencyProfileService = {
  /** `{ shown, published, billing, billingSaved }` */
  async get() {
    return unwrap(await api.get(PROFILE));
  },

  /** Both halves are saved or neither. A half left out stays as it was. */
  async save({ shown, billing }) {
    return unwrap(await api.put(PROFILE, { shown, billing }));
  },

  /** Who an order for this event is made out to: `{ buyer, mayEdit }`, or null when the caller buys for themselves. */
  async orderBuyer(eventId) {
    return unwrap(await api.get(`/events/${encodeURIComponent(eventId)}/order-buyer`));
  },
};
