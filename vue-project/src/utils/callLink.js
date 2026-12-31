/** A phone as it was written down, as a link that dials it. */
export const callLink = (phone) => `tel:${String(phone).replace(/[^+\d]/g, '')}`
