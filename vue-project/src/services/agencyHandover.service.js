import { api } from "@/services/api";

const AT = "/crm/agency";
const CLOSINGS = "/admin/agency-closings";
const unwrap = (response) => {
  const body = response?.data ?? response;
  return body && typeof body === "object" && "success" in body ? body.data ?? null : body ?? null;
};

/** The agency to another owner, or closed: two separate things (AG-124). */
export const agencyHandoverService = {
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
};
