import { api } from "@/services/api";

const unwrap = (response) => {
  const body = response?.data ?? response;
  return body && typeof body === "object" && "success" in body ? body.data ?? null : body ?? null;
};

/** A business to another owner, or closed: two separate things (AG-124, VD-77). */
const handoverAt = (AT, CLOSINGS) => ({
  transfer: async () => unwrap(await api.get(`${AT}/transfer`)),
  offer: async (to) => unwrap(await api.post(`${AT}/transfer`, { to })),
  withdraw: async () => unwrap(await api.post(`${AT}/transfer/withdraw`)),
  accept: () => api.post(`${AT}/transfer/accept`),
  decline: () => api.post(`${AT}/transfer/decline`),
  closing: async () => unwrap(await api.get(`${AT}/closing`)),
  askClosing: async (reason) => unwrap(await api.post(`${AT}/closing`, { reason })),
  withdrawClosing: async () => unwrap(await api.post(`${AT}/closing/withdraw`)),
  waiting: async () => unwrap(await api.get(CLOSINGS)),
  close: async (id, decision) => unwrap(await api.post(`${CLOSINGS}/${encodeURIComponent(id)}/close`, decision)),
  refuse: async (id, decision) => unwrap(await api.post(`${CLOSINGS}/${encodeURIComponent(id)}/refuse`, decision)),
});

export const agencyHandoverService = handoverAt("/crm/agency", "/admin/agency-closings");
export const vendorHandoverService = handoverAt("/vendor-portal", "/admin/vendor-closings");
