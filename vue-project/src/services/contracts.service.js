import { api } from "@/services/api";

const one = (id) => `/crm/contracts/${encodeURIComponent(id)}`;
const withFile = (file, more = {}) => {
  const form = new FormData();
  form.append("file", file);
  Object.entries(more).forEach(([key, value]) => form.append(key, value));
  return form;
};

/** The agency's contracts with a client (AG-72). Every change answers with all of the client's papers. */
export const contractsService = {
  of: (clientId) => api.get(`/crm/clients/${encodeURIComponent(clientId)}/contracts`),
  create: (clientId, details) => api.post(`/crm/clients/${encodeURIComponent(clientId)}/contracts`, details),
  change: (id, details) => api.put(one(id), details),
  attach: (id, file) => api.post(`${one(id)}/file`, withFile(file)),
  sent: (id) => api.post(`${one(id)}/sent`, {}),
  signed: (id, file, on) => api.post(`${one(id)}/signed`, withFile(file, { on })),
  ended: (id) => api.post(`${one(id)}/ended`, {}),
  remove: (id) => api.del(one(id)),
  /** Asked for with the person's own sign-in each time; there is no address to pass on. */
  download: (id, signed) => api.get(`${one(id)}/file`, { params: { signed }, responseType: "blob" }),
};
