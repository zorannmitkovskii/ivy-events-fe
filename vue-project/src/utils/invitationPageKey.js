/**
 * FD-06a: which "page" an invitation address is — the editor (with its
 * "preview as guest"), or the invitation being looked at (a design's demo, a
 * guest's invitation, the catalogue's small preview).
 *
 * Both are one route record, which the router would reuse. Turning one into
 * the other (a visitor's "Edit this invitation", and Back from there) makes
 * the page anew instead: the editor never starts from a demo's state, nor a
 * demo from a draft's. Staying within one of them — preview, a section, a
 * design switch — keeps the page, as before.
 *
 * Undefined for every other route: no key, the router's own reuse.
 */
const INVITATION_ROUTES = new Set(["weddingInvitation", "weddingInvitationPrivate"]);

export function invitationPageKey(route) {
  if (!route || !INVITATION_ROUTES.has(route.name)) return undefined;
  const query = route.query || {};
  const editor = query.edit === "true" || (query.preview === "1" && query.embed !== "1");
  return editor ? "invitation-editor" : "invitation-view";
}
