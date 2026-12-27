import { resolveVendorHost } from '@/services/vendorHost'

/**
 * The short address stays in the address bar.
 *
 * On `eva-i-pavle.ivyevents.mk` the invitation is drawn by the ordinary
 * invitation page, which finds its event in `/mk/invitations/<design>?eventId=…`.
 * The router keeps that location to itself; the browser shows what the guest
 * opened. A reload or a copied address goes in through the front door again.
 */

const LANGUAGE_IN_PATH = /^\/(mk|sq|en)(?=\/|$)/

let entry = null
let invitation = ''

/** Remembers how the guest came in: the root of the address, with or without a language. */
export function rememberEntry(to) {
  // The router turns "/" into "/mk". Only a language written in the link is a
  // choice; without one the invitation opens in the event's own.
  const lang = to.redirectedFrom?.path === '/' ? '' : String(to.params?.lang || '')
  const query = new URLSearchParams()
  for (const [key, value] of Object.entries(to.query || {})) {
    for (const one of [value].flat()) query.append(key, one ?? '')
  }
  const search = query.toString()
  entry = { lang, search: search ? `?${search}` : '' }
  invitation = ''
}

/** The invitation's path in the language of the guest's link, or in its own. */
export function pathForGuest(path) {
  return entry?.lang ? path.replace(LANGUAGE_IN_PATH, `/${entry.lang}`) : path
}

/** Says which router location is this address's invitation. */
export function rememberInvitation(fullPath) {
  invitation = fullPath
}

/** After every navigation: the invitation of this address is shown under the address alone. */
export function showShortAddress(to) {
  if (!isThisInvitation(to.fullPath)) return
  // Read in another language since: that one goes in the address, so a reload keeps it.
  const lang = languageOf(to.fullPath) === languageOf(invitation) ? entry.lang : languageOf(to.fullPath)
  window.history.replaceState(window.history.state, '', `/${lang}${entry.search}`)
}

/** The short address that opens this invitation in the given language, or '' on any other page. */
export function shortAddressIn(lang, fullPath) {
  return isThisInvitation(fullPath) ? `/${lang}${entry.search}` : ''
}

function isThisInvitation(fullPath) {
  return !!entry && !!invitation && resolveVendorHost().viaHost
    && withoutLanguage(fullPath) === withoutLanguage(invitation)
}

function languageOf(path) {
  return path.match(LANGUAGE_IN_PATH)?.[1] || ''
}

function withoutLanguage(path) {
  return path.replace(LANGUAGE_IN_PATH, '')
}
