/** Guests still to be asked: a family once, through whoever has an email. */
export function awaitingReply(guests) {
  const pending = (guests || []).filter((g) => g.status === 'pending')
  const families = new Map()
  const alone = []
  for (const guest of pending) {
    if (!guest.householdKey) {
      alone.push(guest)
      continue
    }
    const chosen = families.get(guest.householdKey)
    if (!chosen || (!chosen.email && guest.email)) families.set(guest.householdKey, guest)
  }
  return [...alone, ...families.values()]
}

/** What the couple can send this guest now. */
export function nextMessageFor(guest, sent) {
  if (guest.status === 'declined') return null
  if (guest.status === 'confirmed') return 'ENTRY'
  return sent?.INVITE || sent?.REMINDER ? 'REMINDER' : 'INVITE'
}

/** The server's list as `{ guestId: { INVITE: message, … } }`. */
export function sentByGuest(messages) {
  const byGuest = {}
  for (const message of messages || []) {
    byGuest[message.guestId] = { ...byGuest[message.guestId], [message.kind]: message }
  }
  return byGuest
}
