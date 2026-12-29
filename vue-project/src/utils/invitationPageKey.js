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

/** Whether an invitation address is the editor, its "preview as guest" included. */
export function isInvitationEditor(route) {
  const query = route?.query || {};
  return query.edit === "true" || (query.preview === "1" && query.embed !== "1");
}

/** An invitation being looked at: a guest's, a design's demo, the catalogue's small preview. */
export function isInvitationView(route) {
  return !!route && INVITATION_ROUTES.has(route.name) && !isInvitationEditor(route);
}

/**
 * A page a guest passes through or stays on: an invitation being looked at, a
 * "Save the Date", or the front door of an event's own address (eva-i-pavle.ivyevents.mk).
 */
export function isGuestPage(route, { onOwnAddress = false } = {}) {
  return isInvitationView(route) || route?.name === "event.site" || route?.name === "stdGuest" || (onOwnAddress && route?.name === "home");
}

export function invitationPageKey(route) {
  if (!route || !INVITATION_ROUTES.has(route.name)) return undefined;
  const query = route.query || {};
  if (isInvitationEditor(route)) return "invitation-editor";
  // An event is seen in one design; sent on to the saved one, the page starts anew with it.
  return query.eventId ? `invitation-view:${route.params?.design}` : "invitation-view";
}
