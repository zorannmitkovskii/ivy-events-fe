import { api } from "@/services/api";

const unwrap = (response) => response?.data?.data ?? response?.data ?? response;

/** Whether vendors can be searched and new ones may sign up (VD-31). */
export const vendorSurfacesService = {
  state: async () => unwrap(await api.get("/public/vendor-surfaces")),
  set: async (surface, open) => unwrap(await api.put(`/admin/vendor-surfaces/${surface}`, { open })),
};
