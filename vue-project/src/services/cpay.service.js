import publicApi from "@/services/backendApi";
import { api } from "@/services/api";
import { baseUrl } from "@/services/baseUrl";
import { withVerifiedEmail } from "@/composables/useEmailVerification";

export const cpayService = {
  /**
   * Starts a payment. Sent with the organizer's token (the token-aware client,
   * at the API root rather than /v1/api): since INV-603 the server refuses to
   * start paying for an event the caller does not manage, and an anonymous
   * request is exactly that — without the token every event checkout was a 403.
   * Resolves to the body `{ paymentUrl, fields }`.
   *
   * Publishing and paying both start here, and both need a confirmed e-mail
   * (the server answers 403 EMAIL_NOT_VERIFIED otherwise): an account that has
   * not entered its code yet gets the code dialog first, and after a correct
   * code the same request goes ahead. Closing the dialog rejects with
   * errorCode EMAIL_NOT_VERIFIED.
   */
  async initPayment(payload) {
    return withVerifiedEmail(() => api.post("/api/cpay/init", payload, { baseURL: baseUrl }));
  },

  /**
   * The payment's state as a bare word (public). The server serves it at
   * `/api/payments/{ref}/status`; the old `/api/cpay/payments/…` path did not exist.
   */
  async getPaymentStatus(orderRef) {
    return publicApi.get(`/api/payments/${encodeURIComponent(orderRef)}/status`);
  },

  /**
   * A payment for this event that still waits for the bank, started on any
   * device: `{ reference, startedAt }`, or null when there is none. A server
   * from before the endpoint answers 404, which also means none.
   */
  async getPendingPayment(eventId) {
    try {
      const res = await api.get(`/events/${encodeURIComponent(eventId)}/payments/pending`);
      const pending = res && typeof res === "object" && "data" in res ? res.data : res;
      return pending && typeof pending.reference === "string" && pending.reference ? pending : null;
    } catch (e) {
      if ((e?.status ?? e?.response?.status) === 404) return null;
      throw e;
    }
  },

  /**
   * INV-701 — the payment and the invitation it publishes, as the server has
   * confirmed them: `{ paymentStatus, eventId, eventStatus, published,
   * publicUrl, design }`. Signed in; only for whoever manages the event.
   */
  async getPublication(orderRef) {
    return api.get(`/payments/${encodeURIComponent(orderRef)}/publication`);
  },
};
