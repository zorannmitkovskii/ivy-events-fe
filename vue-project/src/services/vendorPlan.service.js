import apiClient, { api } from "@/services/api";
import { withVerifiedEmail } from "@/composables/useEmailVerification";

/** Unwraps the server's `{ data }` envelope. */
export const unwrapPlan = (res) => (res && typeof res === "object" && "data" in res ? res.data : res);

/**
 * TD-12: the vendor's plan and paying for it. No vendor id anywhere: the
 * server takes the vendor from the token, so a vendor only ever pays for itself.
 */
export const vendorPlanService = {
  plan() {
    return api.get("/vendor-portal/plan");
  },

  /** `[{ what, used, limit }]`; null is "not known" for used and "none" for limit (VD-73). */
  rights() {
    return api.get("/vendor-portal/plan/rights");
  },

  saveBilling(billing) {
    return api.put("/vendor-portal/plan/billing", billing);
  },

  /**
   * `{ plan, period, method: CARD|BANK, amount }`. The amount is the one the
   * page showed; the server compares it (409 CONFLICT_PRICE_CHANGED). Paying
   * needs a confirmed e-mail, so the code dialog comes first when it is not.
   */
  checkout(request) {
    return withVerifiedEmail(() => api.post("/vendor-portal/plan/checkout", request));
  },

  /** TD-13: free places, the vendor's own place or turn on the list, and the prices. */
  featured() {
    return api.get("/vendor-portal/plan/featured");
  },

  joinFeatured() {
    return api.post("/vendor-portal/plan/featured/waitlist");
  },

  leaveFeatured() {
    return api.del("/vendor-portal/plan/featured/waitlist");
  },

  /** Downloads an invoice or pro-forma PDF (signed in, so not a plain link). */
  async download(paymentId, kind = "invoice") {
    const res = await apiClient.get(`/vendor-portal/plan/documents/${encodeURIComponent(paymentId)}`, {
      params: { kind },
      responseType: "blob",
    });
    const url = URL.createObjectURL(res.data);
    const link = document.createElement("a");
    link.href = url;
    link.download = `${kind}-${String(paymentId).slice(0, 8)}.pdf`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  },
};

/** The admin's side: every vendor's plan and the prices. */
export const adminVendorPlanService = {
  list({ status, expiresInDays, founder } = {}) {
    return api.get("/admin/vendor-plans", { params: { status, expiresInDays, founder } });
  },

  extend(vendorId, { until, note }) {
    return api.post(`/admin/vendor-plans/${encodeURIComponent(vendorId)}/extend`, { until, note });
  },

  exempt(vendorId, { on, note }) {
    return api.post(`/admin/vendor-plans/${encodeURIComponent(vendorId)}/exempt`, { on, note });
  },

  founder(vendorId, { on, note }) {
    return api.post(`/admin/vendor-plans/${encodeURIComponent(vendorId)}/founder`, { on, note });
  },

  /** TD-13: the featured places and lists, by trade and city. */
  featured({ type, city } = {}) {
    return api.get("/admin/vendor-featured", { params: { type, city } });
  },

  grantFeatured(vendorId, { until, note }) {
    return api.post(`/admin/vendor-featured/${encodeURIComponent(vendorId)}/grant`, { until, note });
  },

  releaseFeatured(vendorId, { note }) {
    return api.post(`/admin/vendor-featured/${encodeURIComponent(vendorId)}/release`, { note });
  },

  removeFromFeaturedList(id) {
    return api.del(`/admin/vendor-featured/waitlist/${encodeURIComponent(id)}`);
  },

  prices() {
    return api.get("/admin/vendor-plan-prices");
  },

  savePrices(rows) {
    return api.put("/admin/vendor-plan-prices", rows);
  },
};
