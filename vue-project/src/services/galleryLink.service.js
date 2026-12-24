import { api } from "@/services/api";
import { decodeJwtPayload } from "@/services/jwt";

/**
 * IVA-4.4 — the gallery link's token (TD-10).
 *
 * Every `/public/media` call must carry the token of the event's gallery
 * link. A guest has it in the address they opened (`?eventId=..&t=..`); the
 * couple's screens ask `GET /events/{id}/gallery-link`. An event from before
 * the token (`legacy`) and a server from before it (404) both mean "no token":
 * the calls go out with the event id alone, as they always did.
 */

/** eventId -> { token, source: 'url' | 'lookup' } */
const known = new Map();
const pending = new Map();

function unwrap(response) {
  return response && typeof response === "object" && "data" in response ? response.data : response;
}

function remember(eventId, token, source) {
  known.set(String(eventId), { token: token || "", source });
  return token || "";
}

/** The token in the address of the page, when that address is about this event. */
export function tokenFromLocation(eventId) {
  if (typeof window === "undefined" || !eventId) return "";
  try {
    const query = new URLSearchParams(window.location.search);
    const token = query.get("t") || "";
    const urlEvent = query.get("eventId") || query.get("event") || "";
    if (!token || String(urlEvent) !== String(eventId)) return "";
    return /^[A-Za-z0-9_-]{8,128}$/.test(token) ? token : "";
  } catch {
    return "";
  }
}

/**
 * Whether asking the signed-in endpoint is worth it. On a guest's page a
 * stale session must not be woken up (a refused refresh sends the reader to
 * the login screen), so only a token that is still valid counts there.
 */
function canAskServer() {
  try {
    const access = localStorage.getItem("access_token");
    if (!access) return false;
    const exp = decodeJwtPayload(access)?.exp;
    if (exp && exp * 1000 > Date.now()) return true;
    return /\/(dashboard|admin|agency)(\/|$)/.test(window.location.pathname);
  } catch {
    return false;
  }
}

/** Adds (or replaces) `t` in a gallery address. */
export function withGalleryToken(url, token) {
  if (!url || !token) return url || "";
  const [base, hash = ""] = String(url).split("#");
  const cleaned = base.replace(/([?&])t=[^&]*(&|$)/, (_, lead, tail) => (tail ? lead : "")).replace(/[?&]$/, "");
  const joined = `${cleaned}${cleaned.includes("?") ? "&" : "?"}t=${encodeURIComponent(token)}`;
  return hash ? `${joined}#${hash}` : joined;
}

/** The guest gallery address for an event, with the token when there is one. */
export function galleryPageUrl(eventId, lang, token) {
  const base = `${window.location.origin}/${lang || "mk"}/gallery?eventId=${encodeURIComponent(eventId)}`;
  return withGalleryToken(base, token);
}

export const galleryLinkService = {
  /**
   * `{ galleryUrl, token, legacy }`, or null when the server does not have
   * the endpoint yet (404) — then the old link, without a token, is right.
   */
  async get(eventId) {
    try {
      const link = unwrap(await api.get(`/events/${encodeURIComponent(eventId)}/gallery-link`)) || null;
      if (link) remember(eventId, link.token, "lookup");
      return link;
    } catch (e) {
      if ((e?.status ?? e?.response?.status) === 404) {
        remember(eventId, "", "lookup");
        return null;
      }
      throw e;
    }
  },

  /** A new token: every link and printed QR code from before stops working. */
  async renew(eventId) {
    const link = unwrap(await api.post(`/events/${encodeURIComponent(eventId)}/gallery-link/renew`)) || null;
    if (link) remember(eventId, link.token, "lookup");
    return link;
  },

  /** What is already known, without asking anybody ('' = none). */
  cachedToken(eventId) {
    if (!eventId) return "";
    return known.get(String(eventId))?.token || tokenFromLocation(eventId);
  },

  /** The token for this event: from the address, else from the server for whoever is signed in. */
  async resolveToken(eventId) {
    if (!eventId) return "";
    const key = String(eventId);
    const fromUrl = tokenFromLocation(eventId);
    if (fromUrl) return remember(key, fromUrl, "url");
    if (known.has(key)) return known.get(key).token;
    if (!canAskServer()) return "";
    if (!pending.has(key)) {
      pending.set(
        key,
        this.get(eventId)
          .then((link) => link?.token || "")
          // Not theirs, offline, anything: the call goes out without a token
          // and the server decides.
          .catch(() => remember(key, "", "lookup"))
          .finally(() => pending.delete(key))
      );
    }
    return pending.get(key);
  },

  /** True when the token came from the server and may have been renewed since. */
  canRefresh(eventId) {
    return known.get(String(eventId))?.source === "lookup" && canAskServer();
  },

  forget(eventId) {
    known.delete(String(eventId));
  },

  /** For tests. */
  reset() {
    known.clear();
    pending.clear();
  },
};

export default galleryLinkService;
