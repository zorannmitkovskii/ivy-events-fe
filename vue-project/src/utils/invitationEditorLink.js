/**
 * Links into the invitation editor (TD-06 §6).
 *
 * Every link carries the event's id, so the editor never falls back to
 * whichever event the onboarding store remembers, and may name the section to
 * open (`?section=<key>`, see EDITOR_SECTION_LINKS).
 */

/**
 * The design's route segment from what the server keeps as the invitation's
 * name: "invitations/coastal-breeze", "/invitations/coastal-breeze" or
 * "coastal-breeze" → "coastal-breeze". Empty when there is none.
 */
export function designOfInvitation(name) {
  const raw = typeof name === 'string' ? name.trim() : '';
  if (!raw) return '';
  return raw.replace(/^\/?invitations\//, '').split(/[/?#]/)[0] || '';
}

/**
 * The design of an event's invitation: its saved name, or else the design in
 * its invitation address (…/invitations/<design>?…). Empty when the event has
 * no invitation yet.
 */
export function designOfEvent(event) {
  const inv = event?.invitation || {};
  const byName = designOfInvitation(inv.invitationName || event?.invitationName || '');
  if (byName) return byName;
  const url = inv.invitationUrl || event?.invitationUrl || '';
  const match = /\/invitations\/([^/?#]+)/.exec(String(url));
  return match ? decodeURIComponent(match[1]) : '';
}

/**
 * The editor of an event's invitation, in the screen's language.
 *
 * @param {object} p
 * @param {string} p.lang     the screen's language
 * @param {string} p.design   the design's route segment
 * @param {string} p.eventId  the event
 * @param {string} [p.section] the section to open (info, agendaList, story, …)
 */
export function invitationEditorRoute({ lang, design, eventId, section }) {
  const query = { edit: 'true' };
  if (eventId) query.eventId = String(eventId);
  if (section) query.section = section;
  return { path: `/${lang || 'mk'}/invitations/${design}`, query };
}
