/**
 * IVA-10.4 — what "Check my payment" may say, from the one word the server
 * answers at `GET /api/payments/{reference}/status`.
 *
 * - `paid` — SUCCESS
 * - `pending` — PENDING: the bank has not answered yet
 * - `activating` — ACTIVATING: the bank confirmed it and the server is still switching it on (AG-19)
 * - `failed` — FAILED / CANCELED / EXPIRED
 * - `unknown` — anything else (a word this client does not know is never
 *   turned into "paid" or "failed")
 */
const FAILED = new Set(['FAILED', 'CANCELED', 'CANCELLED', 'EXPIRED'])

export function paymentCheckOutcome(answer) {
  const word = String(answer ?? '').replace(/["\s]/g, '').toUpperCase()
  if (word === 'SUCCESS') return 'paid'
  if (word === 'PENDING') return 'pending'
  if (word === 'ACTIVATING') return 'activating'
  if (FAILED.has(word)) return 'failed'
  return 'unknown'
}

/** Where the checkout keeps the reference of the payment it just started (this tab only). */
export const LAST_ORDER_REF_KEY = 'cpay:lastOrderRef'

/** The reference of the payment started from this tab, or ''. */
export function lastOrderRef() {
  try {
    const value = sessionStorage.getItem(LAST_ORDER_REF_KEY) || ''
    return /^[A-Za-z0-9_-]{1,64}$/.test(value) ? value : ''
  } catch {
    return ''
  }
}

export function forgetLastOrderRef() {
  try {
    sessionStorage.removeItem(LAST_ORDER_REF_KEY)
  } catch {
    /* no storage */
  }
}
