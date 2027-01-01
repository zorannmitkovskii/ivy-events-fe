import { api } from "@/services/api";
import { withVerifiedEmail } from "@/composables/useEmailVerification";
import { savePdf } from "@/utils/savePdf";

const unwrap = (res) => (res && typeof res === "object" && "data" in res ? res.data : res);

/** An agency's own plan: a month or a year, by card or by invoice (AG-20). */
export const agencyPlanService = {
  async billing() {
    return unwrap(await api.get("/crm/agency/billing"));
  },

  /** `{ period: MONTH|YEAR, method: CARD|INVOICE, amount, lang }`; the amount is the one shown, and the server compares it. */
  async checkout(request) {
    return unwrap(await withVerifiedEmail(() => api.post("/crm/agency/billing/checkout", request)));
  },

  download(paymentId, kind = "invoice") {
    return savePdf(`/crm/agency/billing/documents/${encodeURIComponent(paymentId)}`, `${kind}-${String(paymentId).slice(0, 8)}.pdf`, { kind });
  },
};

/** An event's package on an invoice, for the agency that runs the event (AG-18). */
export const eventInvoiceService = {
  /** `{ offered, waiting }` */
  async state(eventId) {
    return unwrap(await api.get(`/events/${encodeURIComponent(eventId)}/payments/invoice`));
  },

  async start(eventId, order) {
    return unwrap(await withVerifiedEmail(() => api.post(`/events/${encodeURIComponent(eventId)}/payments/invoice`, order)));
  },

  cancel(eventId) {
    return api.del(`/events/${encodeURIComponent(eventId)}/payments/invoice`);
  },
};

/** The administrator's side: Ivy's own bank account and the price of the agencies' plan. */
export const adminBillingService = {
  async account() {
    return unwrap(await api.get("/admin/billing-account"));
  },

  async saveAccount(account) {
    return unwrap(await api.put("/admin/billing-account", account));
  },

  async agencyPrice() {
    return unwrap(await api.get("/admin/agency-plan-price"));
  },

  async agencyDiscount() {
    return unwrap(await api.get("/admin/agency-discount"));
  },

  async saveAgencyDiscount({ percent, active }) {
    return unwrap(await api.put("/admin/agency-discount", { percent, active }));
  },

  async saveAgencyPrice({ month, active }) {
    return unwrap(await api.put("/admin/agency-plan-price", { month, active }));
  },
};
