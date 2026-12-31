/**
 * What a guest typed in the reply form, over a change of the page's language
 * (US-13): that is a new page load. Only the tap on a language carries it, in
 * this tab, to the next load of the same invitation, once.
 */
const KEY = 'ivy.reply'
let typed = null

/** The form says what is in it after every change; `null` once it was sent. */
export function typedReply(key, reply) {
  if (key) typed = reply && { key, reply }
}

/** Called by the language links, before the page goes. */
export function carryReply() {
  if (!typed) return
  try { sessionStorage.setItem(KEY, JSON.stringify(typed)) } catch { /* no storage: the form starts empty */ }
}

/** What was carried to this invitation, or null. It is gone from the tab after this. */
export function carriedReply(key) {
  if (!key) return null
  try {
    const kept = JSON.parse(sessionStorage.getItem(KEY))
    sessionStorage.removeItem(KEY)
    return kept?.key === key ? kept.reply : null
  } catch {
    return null
  }
}
