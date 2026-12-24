/**
 * A guest who already opened an invitation goes straight in the next time
 * (TD-07 §7.2). Kept per event on this device; storage that is refused only
 * means the opening plays again.
 */
const key = (eventId) => `ivy_entry_seen_${eventId}`;

export function entrySeen(eventId) {
  if (!eventId) return false;
  try { return localStorage.getItem(key(eventId)) === '1'; } catch { return false; }
}

export function rememberEntrySeen(eventId) {
  if (!eventId) return;
  try { localStorage.setItem(key(eventId), '1'); } catch { /* it plays again */ }
}
