/** What the administrator's payment list and its details agree on. */

const TONES = { SUCCESS: 'ok', PENDING: 'warn' }
/** A StatusPill tone: green for paid, amber for waiting, red for the rest. */
export const paymentTone = (status) => TONES[status || 'PENDING'] ?? 'error'

/** Money that came in by a provider can be recorded as given back; a used gift brought none. */
export const canRefund = (payment) => payment.status === 'SUCCESS' && payment.provider !== 'GIFT'
