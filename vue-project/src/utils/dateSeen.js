/**
 * A guest who already scratched the date off (TD-18 §7) sees it at once the
 * next time. Kept per event on this device; storage that is refused only means
 * it is scratched again.
 */
const key = (eventId) => `ivy_date_seen_${eventId}`;

export function dateSeen(eventId) {
  if (!eventId) return false;
  try { return localStorage.getItem(key(eventId)) === '1'; } catch { return false; }
}

export function rememberDateSeen(eventId) {
  if (!eventId) return;
  try { localStorage.setItem(key(eventId), '1'); } catch { /* it is scratched again */ }
}
