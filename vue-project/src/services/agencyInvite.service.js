import { api } from "@/services/api";
import { unwrap } from "@/services/agencyRegistry.service";

/**
 * An agency's invitations by email — a colleague onto the team (TEAM), or a
 * couple connecting their own wedding (CLIENT) — and a couple's link to the
 * agency planning it.
 */

/** The invitation being answered, kept across sign-up and sign-in. */
export const PENDING_INVITE_KEY = "ivy_pending_agency_invite";
const KEEP_MS = 7 * 24 * 60 * 60 * 1000;

export const agencyInviteService = {
  async list(kind) {
    return unwrap(await api.get("/agency/invites", { params: { kind } })) || [];
  },

  /** @returns {Promise<{invite: object, token: string, emailSent: boolean}>} */
  async create(kind, email) {
    return unwrap(await api.post("/agency/invites", { kind, email }));
  },

  revoke(id) {
    return api.del(`/agency/invites/${encodeURIComponent(id)}`);
  },

  async preview(token) {
    return unwrap(await api.get(`/public/agency-invites/${encodeURIComponent(token)}`));
  },

  async accept(token, eventId = null) {
    return unwrap(await api.post("/agency-invites/accept", { token, eventId }));
  },

  async myEvents() {
    return unwrap(await api.get("/agency-invites/my-events")) || [];
  },

  /** The agency planning this event for its owners; null when there is none. */
  async eventAgency(eventId) {
    return unwrap(await api.get(`/events/${encodeURIComponent(eventId)}/agency-link`));
  },

  disconnect(eventId) {
    return api.del(`/events/${encodeURIComponent(eventId)}/agency-link`);
  },
};

export function inviteLink(token, lang = "mk") {
  return `${window.location.origin}/${lang}/agency-invite?token=${encodeURIComponent(token)}`;
}

/** @param {string} [page] whose invitation it is; a vendor's opens on its own page (VD-50) */
export function rememberInvite(token, page = "agency-invite") {
  try {
    localStorage.setItem(PENDING_INVITE_KEY, JSON.stringify({ token, page, at: Date.now() }));
  } catch {
    /* blocked storage: the link in the email still works */
  }
}

export function forgetInvite() {
  try {
    localStorage.removeItem(PENDING_INVITE_KEY);
  } catch {
    /* nothing stored */
  }
}

/** Where to take somebody who opened an invitation and then signed in; null when nobody did. */
export function pendingInvitePath(lang = "mk") {
  try {
    const { token, page, at } = JSON.parse(localStorage.getItem(PENDING_INVITE_KEY)) || {};
    if (!token || !(Date.now() - at < KEEP_MS)) return null;
    return `/${lang}/${page === "vendor-invite" ? page : "agency-invite"}?token=${encodeURIComponent(token)}`;
  } catch {
    return null;
  }
}
