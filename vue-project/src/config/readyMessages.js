const ALWAYS = ['client', 'service', 'date', 'vendor']

/** What a ready message is about, what it may name and the right it asks for; the server checks all three. */
export const READY_KINDS = {
  ANSWER: { right: 'vendor:inquiries', places: ALWAYS },
  OFFER_EXPIRING: { right: 'vendor:quotes', places: [...ALWAYS, 'offer', 'total', 'valid_until'] },
  ADVANCE_DUE: { right: 'vendor:bookings', places: [...ALWAYS, 'payment', 'amount', 'due_date'] },
  DELIVERY: { right: 'vendor:bookings', places: [...ALWAYS, 'link'] },
}

/** The names written as {client}, each once. */
export const placesIn = (text) => [...new Set([...String(text ?? '').matchAll(/\{([a-z_]{1,40})\}/g)].map((one) => one[1]))]
