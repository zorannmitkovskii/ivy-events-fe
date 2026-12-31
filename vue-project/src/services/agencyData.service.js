import { api } from "@/services/api";

const AT = "/crm/agency/data";
const unwrap = (response) => response?.data?.data ?? response?.data ?? null;

/** How long the agency keeps its records, and its data to take away (AG-123). Owner only. */
export const agencyDataService = {
  terms: async () => unwrap(await api.get(`${AT}/retention`)),
  /** @param months null takes the term back */
  confirm: async (kind, months) => unwrap(await api.put(`${AT}/retention/${kind}`, { months })),
  /** Changes nothing: what is past the term, and what stays all the same. */
  preview: async (kind, months) => unwrap(await api.get(`${AT}/retention/${kind}/preview`, { params: { months } })),
  clean: async (kind, ids) => unwrap(await api.post(`${AT}/retention/${kind}/clean`, { ids })),
  exports: async () => unwrap(await api.get(`${AT}/exports`)),
  approve: async (sections) => unwrap(await api.post(`${AT}/exports`, { sections })),
  file: (id) => api.get(`${AT}/exports/${encodeURIComponent(id)}/file`, { responseType: "blob" }),
};
