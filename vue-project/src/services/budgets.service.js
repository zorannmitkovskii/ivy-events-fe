import { api } from "@/services/api";

export const budgetsService = {
  list(eventId) {
    const params = {};
    if (eventId) params.eventId = eventId;
    return api.get("/budgets/summary", { params });
  },

  create(payload) {
    return api.post("/budgets", payload);
  },

  update(budgetId, payload) {
    return api.put(`/budgets/${encodeURIComponent(budgetId)}`, payload);
  },

  remove(budgetId) {
    return api.del(`/budgets/${encodeURIComponent(budgetId)}`);
  },

  // ── items: planned, agreed and paid (AG-91). Every change answers with the new sums. ──

  overview(eventId) {
    return api.get("/budget-items", { params: { eventId } });
  },

  /** @param paid what was already given for it */
  addItem(budgetId, item, paid) {
    return api.post("/budget-items", { budgetId, item, paid });
  },

  changeItem(itemId, item) {
    return api.put(`/budget-items/${encodeURIComponent(itemId)}`, item);
  },

  removeItem(itemId) {
    return api.del(`/budget-items/${encodeURIComponent(itemId)}`);
  },

  /** `payment.id` is made here, so a request sent again is not a second payment. */
  pay(itemId, payment) {
    return api.post(`/budget-items/${encodeURIComponent(itemId)}/payments`, payment);
  },

  takeBack(itemId, paymentId) {
    return api.del(`/budget-items/${encodeURIComponent(itemId)}/payments/${encodeURIComponent(paymentId)}`);
  },
};
