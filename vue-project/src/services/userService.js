import { api } from "@/services/api";

export function getUsers() {
  return api.get("/users");
}

export function getUser(id) {
  return api.get(`/users/${encodeURIComponent(id)}`);
}

export function createUser(data) {
  return api.post("/users", data);
}

export function deleteUser(id) {
  return api.del(`/admin/users/${encodeURIComponent(id)}`);
}

// Admin user endpoints
export function getAdminUsers(params = {}) {
  return api.get("/admin/users", { params });
}

/** Keycloak rows per request; the server caps it at the same number. */
const USERS_PAGE = 100;
/** A ceiling on requests, so a runaway answer cannot loop forever. */
const MAX_USER_PAGES = 50;

/**
 * The next users the caller may see, starting at `first`.
 *
 * <p>The filters (`search`, `role`, `packageType`) are the server's. Some of
 * them run after Keycloak has paged, so a page can come back short or empty
 * with matches still ahead: `hasMore` says whether to go on, never the length.
 * An empty page is therefore walked past here, so whoever asks for more gets
 * users or the end of the list.
 *
 * @returns {Promise<{items: object[], nextFirst: number, hasMore: boolean}>}
 */
export async function getAdminUsersPage(params = {}, first = 0) {
  let page = null;
  for (let request = 0; request < MAX_USER_PAGES; request++) {
    page = await api.get("/admin/users/page", { params: { ...params, first, max: USERS_PAGE } });
    if (page?.items?.length || !page?.hasMore) break;
    first = page.nextFirst;
  }
  return { items: page?.items ?? [], nextFirst: page?.nextFirst ?? 0, hasMore: !!page?.hasMore };
}

export function getAdminUser(id) {
  return api.get(`/admin/users/${encodeURIComponent(id)}`);
}

export function createAdminUser(data) {
  return api.post("/admin/users", data);
}

export function updateAdminUser(id, data) {
  return api.put(`/admin/users/${encodeURIComponent(id)}`, data);
}

/** Every agency, for placing a user in one: `{ id, name, ownerEmail }`. Platform admin only. */
export async function getAllAgencies() {
  const res = await api.get("/admin/agencies");
  return res?.data ?? res ?? [];
}