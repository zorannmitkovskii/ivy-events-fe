import { baseUrl } from '@/services/baseUrl'
import { forgetVisitSource, visitSource } from '@/utils/visitSource'
import { onboardingStore } from '@/store/onboarding.store'

/**
 * Site-wide traffic: who came, what they clicked, how long they stayed
 * (IVY-906).
 *
 * <p>Three rules decide everything here.
 *
 * <p>First, consent is read, never assumed, and nothing at all leaves the
 * browser without it. The server refuses unconsented rows anyway; not sending
 * them means a visitor who declined costs neither a request nor a row.
 *
 * <p>Second, nothing personal is sent. The session id is random, belongs to no
 * account and dies with the tab, and the server cuts query strings off paths on
 * the way in — so a share link that carried a token cannot end up in a report.
 *
 * <p>Third, this never breaks a page. Every entry point swallows its own
 * errors. Analytics that can throw is analytics that will eventually take a
 * checkout down with it, and no visitor ever wanted to know that a counter
 * failed.
 */

const CONSENT_KEY = 'cookie_consent'
// The banner's text changed (version 2 names Google Analytics; the first said
// nothing went to third parties). An answer given to the old text is not an
// answer to the new one, so it is asked again. Keep index.html in step.
const CONSENT_VERSION_KEY = 'cookie_consent_version'
export const CONSENT_VERSION = '2'
const SESSION_KEY = 'ivy_site_session'

/** Send when this many pile up, so a long visit does not hold a full batch. */
const FLUSH_AT = 8

/** ...and at least this often, so a reader who never clicks is still counted. */
const FLUSH_EVERY_MS = 15000

const MAX_LABEL = 128

let queue = []
let flushTimer = null
let visibleSince = null
let accumulatedMs = 0
let started = false
let referrerUsed = false

function endpoint() {
  return baseUrl + '/v1/api/public/site-events'
}

// ── consent ────────────────────────────────────────────────────────────────

export function consentState() {
  try {
    const answer = localStorage.getItem(CONSENT_KEY)
    // Only a yes needs asking again: a no given to the older text is still a no.
    if (answer !== 'accepted') return answer
    return localStorage.getItem(CONSENT_VERSION_KEY) === CONSENT_VERSION ? answer : null
  } catch {
    // A browser that refuses storage is a browser that never consented.
    return null
  }
}

export function hasConsent() {
  return consentState() === 'accepted'
}

/**
 * Records the answer the visitor gave.
 *
 * <p>Accepting starts counting from that moment, not retroactively: nothing is
 * held back waiting for permission, so there is nothing to release.
 */
export function setConsent(accepted) {
  try {
    localStorage.setItem(CONSENT_KEY, accepted ? 'accepted' : 'rejected')
    localStorage.setItem(CONSENT_VERSION_KEY, CONSENT_VERSION)
  } catch {
    // Without storage the answer cannot be remembered and the visitor will be
    // asked again. That is the safe way round.
  }
  if (accepted) {
    beginTiming()
    trackPageView(currentPath())
    // Google Analytics waits in index.html for the same answer.
    if (typeof window !== 'undefined' && typeof window.ivyLoadAnalytics === 'function') window.ivyLoadAnalytics()
    // The design they were already looking at when they answered.
    if (openStep) trackStep(openStep)
  } else {
    queue = []
    forgetVisitSource()
    // Withdrawing stops Google Analytics too, at once, if it was already loaded.
    if (typeof window !== 'undefined' && typeof window.ivyDisableAnalytics === 'function') window.ivyDisableAnalytics()
  }
}

// ── session ────────────────────────────────────────────────────────────────

function randomId() {
  if (typeof crypto !== 'undefined' && crypto.randomUUID) return crypto.randomUUID()
  return 's-' + Math.random().toString(36).slice(2) + Date.now().toString(36)
}

function sessionId() {
  try {
    const existing = sessionStorage.getItem(SESSION_KEY)
    if (existing) return existing
    const fresh = randomId()
    sessionStorage.setItem(SESSION_KEY, fresh)
    return fresh
  } catch {
    return randomId()
  }
}

/** A gift's own page (TD-21) and a "Save the Date" (TD-19) have their key in the address: counted, but without it. */
export function withoutGiftKey(address) {
  return address == null ? address : String(address).replace(/(\/(?:gift|std|work-order|offer)\/)[^/?#]+/g, '$1{id}')
}

function currentPath() {
  try {
    return withoutGiftKey(window.location.pathname)
  } catch {
    return null
  }
}

function currentLocale() {
  try {
    return localStorage.getItem('locale') || document.documentElement.lang || null
  } catch {
    return null
  }
}

// ── queue ──────────────────────────────────────────────────────────────────

function enqueue(event) {
  if (!hasConsent()) return
  queue.push(event)
  if (queue.length >= FLUSH_AT) flush()
  else scheduleFlush()
}

function scheduleFlush() {
  if (flushTimer) return
  flushTimer = setTimeout(() => {
    flushTimer = null
    flush()
  }, FLUSH_EVERY_MS)
}

/**
 * Sends what is queued and forgets it.
 *
 * <p>Always `fetch` with `keepalive`, which outlives the page just as
 * `sendBeacon` does — a normal request started during unload is cancelled with
 * the page, and that is exactly when the most interesting event of the visit
 * is sitting in the queue.
 *
 * <p>Not `sendBeacon`: a beacon always carries credentials, and a JSON beacon
 * to another origin needs a preflight that the public endpoint rightly refuses
 * for credentialed requests. The browser then drops the event with a CORS
 * error on every page leave. The analytics need no cookie, so they send none.
 */
export function flush() {
  if (!queue.length || !hasConsent()) return

  const payload = JSON.stringify({
    sessionId: sessionId(),
    consented: true,
    source: visitSource(),
    events: queue,
  })
  queue = []

  try {
    fetch(endpoint(), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: payload,
      keepalive: true,
      credentials: 'omit',
    }).catch(() => {})
  } catch {
    // Deliberately silent.
  }
}

// ── what gets recorded ─────────────────────────────────────────────────────

export function trackPageView(path, referrer = null) {
  enqueue({
    type: 'PAGE_VIEW',
    path: path ?? currentPath(),
    referrer: referrer ?? referrerOnce(),
    locale: currentLocale(),
  })
}

export function trackClick(label, path = null) {
  if (!label) return
  enqueue({ type: 'CLICK', label, path: path ?? currentPath(), locale: currentLocale() })
}

// ── the way to buying ─────────────────────────────────────────────────────

/** Our steps, and what Google Analytics calls the same thing. */
const GOOGLE_NAMES = {
  prices_opened: 'view_item_list',
  package_chosen: 'select_item',
  design_opened: 'view_item',
  editor_opened: 'editor_opened',
  signed_up: 'sign_up',
  signed_in: 'login',
  invitation_saved: 'invitation_saved',
  gallery_saved: 'gallery_saved',
  published: 'published',
  summary_opened: 'view_cart',
  checkout_started: 'begin_checkout',
  std_started: 'std_started',
  std_shared: 'std_shared',
  std_to_invitation: 'std_to_invitation',
}

/**
 * Counted once a visit for the same occasion and package: a reload, or coming
 * back to the page, is not a second one.
 */
const ONCE = new Set(['prices_opened', 'package_chosen', 'editor_opened', 'invitation_saved', 'gallery_saved', 'signed_in', 'summary_opened'])
const COUNTED_KEY = 'ivy_steps_counted'

const PLATFORM_CURRENCY = 'MKD'
const CHECKOUT_KEY = 'ivy_checkout'

/** The step of the page that is open now, for a visitor who has not answered yet. */
let openStep = null
let openStepPath = ''

/** One open page is one step, however often its address changes its query. */
function openPage(to) {
  const step = stepOfRoute(to)
  const same = step === openStep && to?.path === openStepPath
  openStep = step
  openStepPath = to?.path || ''
  if (step && !same) trackStep(step)
}

function toGoogle(name, params = {}) {
  try {
    if (hasConsent() && typeof window.ivyTrack === 'function') window.ivyTrack(name, params)
  } catch {
    // A counter never breaks a page.
  }
}

function countedBefore(key) {
  try {
    const counted = JSON.parse(sessionStorage.getItem(COUNTED_KEY) || '[]')
    if (counted.includes(key)) return true
    sessionStorage.setItem(COUNTED_KEY, JSON.stringify([...counted, key]))
  } catch {
    // Without storage a reload counts again; the report counts visits, not rows.
  }
  return false
}

export function deviceKind(width = window.innerWidth) {
  if (width < 768) return 'PHONE'
  return width < 1100 ? 'TABLET' : 'DESKTOP'
}

/** The occasion being made and the package picked for it: two codes, never a name. */
function chosen() {
  const { selectedCategory, selectedPackageCategory, selectedPackageType } = onboardingStore
  const occasion = selectedCategory || selectedPackageCategory || null
  return { occasion, packageType: selectedPackageCategory === occasion ? selectedPackageType || null : null }
}

/** @param details { occasion, packageType }, for a step that knows better than what is chosen */
export function trackStep(step, details = {}) {
  if (!GOOGLE_NAMES[step] || !hasConsent()) return
  const { occasion, packageType } = { ...chosen(), ...details }
  if (ONCE.has(step) && countedBefore([step, occasion, packageType].join('|'))) return
  enqueue({ type: 'STEP', label: step, path: currentPath(), locale: currentLocale(), occasion, packageType, device: deviceKind() })
  toGoogle(GOOGLE_NAMES[step], { occasion: occasion ?? undefined, package_type: packageType ?? undefined })
}

/**
 * Which step a route is, if any: a design's example, or the editor with an
 * invitation that is not saved yet. A guest reading an invitation and an owner
 * editing a saved one are neither.
 */
export function stepOfRoute(to) {
  if (to?.name !== 'weddingInvitation') return null
  const query = to.query || {}
  if (query.eventId || query.preview || query.token) return null
  return query.edit === 'true' ? 'editor_opened' : 'design_opened'
}

/** The checkout is about to leave for the bank; the amount waits for the way back. */
export function trackCheckout(orderRef, amount, currency, details = {}) {
  try {
    if (hasConsent() && orderRef) {
      const value = currency === PLATFORM_CURRENCY ? Number(amount) || null : null
      sessionStorage.setItem(CHECKOUT_KEY, JSON.stringify({ orderRef, value, details }))
    }
  } catch {
    // Without storage the payment is still made, only not counted here.
  }
  trackStep('checkout_started', details)
  flush()
}

/**
 * The server confirmed a payment. Counted once, and only in the visit that
 * started it: opening the same result page again is not a second purchase.
 *
 * @param published the payment put the invitation online; a gallery is ready once it is paid
 */
export function trackPaid(orderRef, published = false) {
  try {
    const started = JSON.parse(sessionStorage.getItem(CHECKOUT_KEY) || 'null')
    if (!started || started.orderRef !== orderRef) return
    sessionStorage.removeItem(CHECKOUT_KEY)
    trackPurchase(started.value)
    if (published || started.details?.occasion === 'GALLERY') trackStep('published', started.details)
    toGoogle('purchase', started.value ? { value: started.value, currency: PLATFORM_CURRENCY } : {})
    flush()
  } catch {
    // Deliberately silent.
  }
}

export function trackPurchase(valueAmount, label = null) {
  enqueue({
    type: 'PURCHASE',
    path: currentPath(),
    label,
    valueAmount: valueAmount ?? null,
    locale: currentLocale(),
  })
}

/**
 * The document referrer, but only for the first view of a visit.
 *
 * <p>After the first navigation document.referrer is our own last page, which
 * would report every visitor as having arrived from us.
 */
// ── errors the visitor ran into ───────────────────────────────────────────

/**
 * Statuses worth counting. 401 is the token refresh doing its job and 404 is a
 * lookup that is allowed to find nothing; both are routine. Everything else —
 * a refused request, a rejected body, a server that fell over — is something
 * a person saw go wrong.
 */
const ROUTINE_STATUSES = new Set([401, 404])

/** One broken page must not fill the table: enough to see it, not to flood. */
const MAX_ERRORS_PER_PAGE_LOAD = 20
let errorsSent = 0

const UUID_LIKE = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/gi
const EMAIL_LIKE = /[^\s@/]+@[^\s@/]+\.[^\s@/]+/g
const LONG_NUMBER = /\d{4,}/g

/** Removes anything that could name a record or a person. The server does it again. */
export function maskIdentifiers(text) {
  return String(text ?? '')
    .replace(UUID_LIKE, '{id}')
    .replace(EMAIL_LIKE, '{email}')
    .replace(LONG_NUMBER, '{n}')
}

/**
 * "PUT /guests/{id} 500": the request's shape, never its body or query.
 *
 * @returns the label, or null for a routine status that is not worth a row
 */
export function apiErrorLabel(method, url, status) {
  if (status && ROUTINE_STATUSES.has(status)) return null
  let path = String(url ?? '')
  try {
    path = new URL(path, 'http://x').pathname
  } catch {
    path = path.split('?')[0]
  }
  path = maskIdentifiers(path.replace(/^\/v1\/api(?=\/)/, '')).replace(/\/\d+(?=\/|$)/g, '/{n}')
  const verb = String(method || 'GET').toUpperCase()
  return `${verb} ${path} ${status || 'NETWORK'}`.slice(0, MAX_LABEL)
}

export function trackError(label) {
  if (!label || errorsSent >= MAX_ERRORS_PER_PAGE_LOAD) return
  errorsSent += 1
  enqueue({ type: 'ERROR', label: String(label).slice(0, MAX_LABEL), path: currentPath(), locale: currentLocale() })
}

/** For the HTTP client: one failed call, described by its shape. */
export function trackApiError(error) {
  try {
    const config = error?.config || {}
    const label = apiErrorLabel(config.method, config.url, error?.response?.status)
    if (label) trackError(label)
  } catch {
    // A counter must never turn one error into two.
  }
}

/** For a script that threw: its type and message, with identifiers masked. */
export function trackClientError(error) {
  try {
    // A failed API call already counted itself, with a better label.
    if (error && (error.status || error.response || error.name === 'ApiError')) return
    const name = error?.name || 'Error'
    const message = maskIdentifiers(error?.message || String(error ?? '')).replace(/\s+/g, ' ').trim()
    trackError(`JS ${name}: ${message}`)
  } catch {
    // Deliberately silent.
  }
}

function referrerOnce() {
  if (referrerUsed) return null
  referrerUsed = true
  try {
    return withoutGiftKey(document.referrer) || null
  } catch {
    return null
  }
}

// ── time on site ───────────────────────────────────────────────────────────

function beginTiming() {
  if (visibleSince === null) visibleSince = Date.now()
}

/** Counts only the time the tab was actually visible. */
function pauseTiming() {
  if (visibleSince === null) return
  accumulatedMs += Date.now() - visibleSince
  visibleSince = null
}

/**
 * Reports the visit so far.
 *
 * <p>Sent on every hide rather than only on close, because a phone that gets
 * locked may never fire another event. The figure is cumulative, so the report
 * takes the largest per session rather than adding them up.
 */
function endVisit() {
  pauseTiming()
  if (accumulatedMs > 0) {
    enqueue({
      type: 'SESSION_END',
      path: currentPath(),
      durationMs: accumulatedMs,
      locale: currentLocale(),
    })
  }
  flush()
}

// ── wiring ─────────────────────────────────────────────────────────────────

/**
 * Derives a label for a click.
 *
 * <p>data-track wins wherever somebody has named the thing. Everything else
 * falls back to the nearest link or button, so a page nobody annotated still
 * reports something useful instead of nothing.
 */
export function labelFor(target) {
  if (!target || typeof target.closest !== 'function') return null

  const tagged = target.closest('[data-track]')
  if (tagged) {
    const named = tagged.getAttribute('data-track')
    return named ? named.slice(0, MAX_LABEL) : null
  }

  const control = target.closest('a, button, [role="button"]')
  if (!control) return null

  const text = (control.getAttribute('aria-label') || control.textContent || '')
    .replace(/\s+/g, ' ')
    .trim()
  if (text) return text.slice(0, MAX_LABEL)

  const href = control.getAttribute('href')
  return href ? 'link:' + href.slice(0, 120) : null
}

/**
 * Starts tracking. Safe to call once per app.
 *
 * @param router the Vue router, so a view is counted per route rather than per
 *   full page load — this is a single-page app and full loads are rare.
 */
export function installSiteAnalytics(router) {
  if (started || typeof window === 'undefined') return
  started = true

  if (hasConsent()) {
    beginTiming()
    // While the first navigation is still on its way, afterEach below counts
    // the page it lands on; counting it here too made every visit two views.
    if (!router?.currentRoute?.value || router.currentRoute.value.matched?.length) trackPageView(currentPath())
  }

  // Opened straight on a design: the first navigation can be over by now.
  openPage(router?.currentRoute?.value)

  if (router && typeof router.afterEach === 'function') {
    router.afterEach((to, from, failure) => {
      const pathOf = (route) => (route?.fullPath ? route.fullPath.split(/[?#]/)[0] : route?.path)
      // A filter or a tab written into the address is the same page, and a stopped navigation is none.
      const samePage = from?.matched?.length && pathOf(from) === pathOf(to)
      if (!failure && !samePage) trackPageView(withoutGiftKey(pathOf(to)))
      openPage(to)
    })
  }

  document.addEventListener(
    'click',
    (event) => {
      try {
        const label = labelFor(event.target)
        if (label) trackClick(label)
      } catch {
        // Never let a counter stop a click from working.
      }
    },
    { capture: true, passive: true },
  )

  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') endVisit()
    else beginTiming()
  })

  window.addEventListener('pagehide', endVisit)

  // Scripts that throw outside Vue, and promises nobody caught.
  window.addEventListener('error', (event) => trackClientError(event?.error || event?.message))
  window.addEventListener('unhandledrejection', (event) => trackClientError(event?.reason))
}

/** Test seam: forgets everything this module remembers between cases. */
export function resetSiteAnalyticsForTest() {
  queue = []
  flushTimer = null
  visibleSince = null
  accumulatedMs = 0
  started = false
  referrerUsed = false
  errorsSent = 0
  openStep = null
  openStepPath = ''
}

export default function useSiteAnalytics() {
  return { trackPageView, trackClick, trackPurchase, hasConsent, setConsent, consentState }
}
