import { api } from "@/services/api";

/** Watching planning without an invitation, and stopping it for one agency (AG-129). */
export const flowService = {
  overview() {
    return api.get("/admin/flow");
  },

  agency(orgId) {
    return api.get(`/admin/flow/agencies/${encodeURIComponent(orgId)}`);
  },

  setAgency(orgId, on) {
    return api.put(`/admin/flow/agencies/${encodeURIComponent(orgId)}`, { on });
  },

  /** Whether the caller's own agency may start something new without an invitation. */
  own() {
    return api.get("/crm/agency/planning-flow");
  },

  signInProblem(code) {
    return api.post("/flow/sign-in-problem", { code });
  },
};
