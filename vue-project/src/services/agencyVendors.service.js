import { api } from "@/services/api";
import { unwrap } from "@/services/agencyRegistry.service";

const at = (id) => `/agency/vendors/${encodeURIComponent(id)}`;

/** The agency's own vendors, private to it. The public directory is `vendorDirectory.service` (AG-83). */
export const agencyVendorsService = {
  /** Archived ones included, marked `archived`. */
  async list() {
    return unwrap(await api.get("/agency/vendors")) || [];
  },
  async save(id, details) {
    return unwrap(id ? await api.put(at(id), details) : await api.post("/agency/vendors", details));
  },
  async favourite(id, on) {
    return unwrap(await api.put(`${at(id)}/favourite`, { on }));
  },
  async archive(id, on) {
    return unwrap(await api.put(`${at(id)}/archived`, { on }));
  },
};
