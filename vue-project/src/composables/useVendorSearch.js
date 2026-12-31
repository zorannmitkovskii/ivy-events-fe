import { onboardingStore } from '@/store/onboarding.store'

const KEY = 'ivy_vendor_search'

/**
 * What somebody was looking for in the directory, kept in this tab only: the
 * filters, so a profile and back finds them again, and the event they came
 * from, so the request lands on that one (VD-02, VD-14).
 */
export function rememberVendorSearch(query, scroll = 0) {
  try {
    const { event, ...filters } = query
    sessionStorage.setItem(KEY, JSON.stringify({ filters, scroll, eventId: event || lastVendorSearch().eventId || null }))
  } catch {
    /* storage blocked: the filters are in the address anyway */
  }
}

/** Where on the list they were when they opened a profile (VD-11). */
export function rememberVendorScroll(scroll) {
  try {
    sessionStorage.setItem(KEY, JSON.stringify({ ...lastVendorSearch(), scroll }))
  } catch {
    /* the list opens at its top */
  }
}

export function lastVendorSearch() {
  try {
    return { filters: {}, scroll: 0, eventId: null, ...JSON.parse(sessionStorage.getItem(KEY) || '{}') }
  } catch {
    return { filters: {}, scroll: 0, eventId: null }
  }
}

/** The event a request is for: the one in the address, then the one this tab came from. */
export function vendorSearchEvent(query) {
  return query?.event || lastVendorSearch().eventId || onboardingStore.eventId || null
}
