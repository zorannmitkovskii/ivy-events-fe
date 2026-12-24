import { api } from "@/services/api";
import { compactParams } from "@/services/pagedList";

/**
 * Agencies as a business: signup, the owner's own status, and the
 * administrator's registry.
 *
 * <p>Signing up as an agency creates an ordinary account (zm-iam-service does
 * not make agencies) plus an application here. The administrator's approval is
 * what gives the owner the agency role.
 */

/** Kept when the application could not be sent at signup, and sent again after sign-in. */
export const PENDING_APPLICATION_KEY = "ivy_pending_agency_application";

export const agencyRegistryService = {
  apply(application) {
    return api.post("/public/agency-applications", application);
  },

  mine() {
    return api.get("/agency-applications/mine");
  },

  myAgency() {
    return api.get("/agency/me");
  },

  list(status) {
    const params = {};
    if (status) params.status = status;
    return api.get("/admin/agencies/registry", { params });
  },

  /**
   * The registry a page at a time, with the per-status counts beside it
   * (IVA-12.4). `q` is part of the name, city, phone, or the owner's name or
   * e-mail; `sort` is createdAt, name, city or status, with `,asc` or `,desc`.
   */
  page({ status, q, page = 0, size = 50, sort } = {}) {
    return api.get("/admin/agencies/registry/page", { params: compactParams({ status, q, page, size, sort }) });
  },

  approve(id) {
    return api.post(`/admin/agencies/${encodeURIComponent(id)}/approve`);
  },

  reject(id, reason) {
    return api.post(`/admin/agencies/${encodeURIComponent(id)}/reject`, { reason });
  },

  suspend(id, reason) {
    return api.post(`/admin/agencies/${encodeURIComponent(id)}/suspend`, { reason });
  },

  reactivate(id) {
    return api.post(`/admin/agencies/${encodeURIComponent(id)}/reactivate`);
  },

  update(id, details) {
    return api.put(`/admin/agencies/${encodeURIComponent(id)}`, details);
  },
};

/** Stores an application that could not be sent, so it is not lost. */
export function stashApplication(application) {
  try {
    localStorage.setItem(PENDING_APPLICATION_KEY, JSON.stringify(application));
  } catch {
    /* storage full or blocked: nothing more can be done here */
  }
}

/**
 * Sends a stashed application, if there is one. Called once the person is
 * signed in; a failure keeps it for the next time.
 */
export async function sendStashedApplication() {
  let raw = null;
  try {
    raw = localStorage.getItem(PENDING_APPLICATION_KEY);
  } catch {
    return null;
  }
  if (!raw) return null;
  try {
    const sent = await agencyRegistryService.apply(JSON.parse(raw));
    localStorage.removeItem(PENDING_APPLICATION_KEY);
    return sent;
  } catch {
    return null;
  }
}

/** The data part of an ApiResponse, whichever way the api helper returns it. */
export function unwrap(response) {
  if (response && typeof response === "object" && "success" in response) {
    return response.data ?? null;
  }
  return response ?? null;
}
