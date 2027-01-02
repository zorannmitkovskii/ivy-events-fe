/**
 * Where a visit came from, so a post can be tied to the customers it brought.
 *
 * The campaign tags of the link win ("instagram / bio / zima27"); a link
 * without them still says which app it was opened from (fbclid, igsh) or which
 * site led here. Read from the address once, before anything redirects, and
 * kept on the device only after the visitor accepts statistics (useSiteAnalytics).
 */

const KEY = 'ivy_visit_source'

/** People see a post, think about it and come back; after this it is no longer the post. */
const KEEP_MS = 30 * 24 * 60 * 60 * 1000

const TAGS = ['utm_source', 'utm_medium', 'utm_campaign', 'utm_content']
const CLICK_IDS = { fbclid: 'facebook', igsh: 'instagram', igshid: 'instagram', ttclid: 'tiktok', gclid: 'google ads' }

/** Pages a visitor passes through on the way back to us: not where they came from. */
const PASS_THROUGH = [/(^|\.)ivyevents\.mk$/, /^accounts\.google\./, /(^|\.)cpay\.com\.mk$/]

function clean(value) {
  return String(value || '')
    .replace(/[^\s@/]+@[^\s@/]+/g, '')
    .replace(/[^\p{L}\p{N} ._-]+/gu, '')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase()
}

/** @returns {string} the source, or '' for a visit that typed the address */
export function sourceFrom(search, referrer, ownHost = '') {
  const params = new URLSearchParams(search || '')
  const tags = TAGS.map((tag) => clean(params.get(tag))).filter(Boolean)
  if (tags.length) return tags.join(' / ').slice(0, 128)

  for (const [id, name] of Object.entries(CLICK_IDS)) if (params.has(id)) return name

  let host = ''
  try {
    host = new URL(referrer).hostname.toLowerCase()
  } catch {
    return ''
  }
  if (host === ownHost || PASS_THROUGH.some((own) => own.test(host))) return ''
  return host.replace(/^(www|l|m|lm)\./, '')
}

/** The campaign of this visit as tags for a link of ours: the address itself loses them as soon as another page opens. */
export function landingTags() {
  return { ...tags }
}

function readTags() {
  const params = new URLSearchParams(window.location.search)
  const found = Object.fromEntries(TAGS.map((tag) => [tag, clean(params.get(tag))]).filter(([, value]) => value))
  const clicked = Object.keys(CLICK_IDS).find((id) => params.has(id))
  return Object.keys(found).length || !clicked ? found : { utm_source: CLICK_IDS[clicked] }
}

let landed = readLanding()
let tags = readTags()

function readLanding() {
  try {
    return sourceFrom(window.location.search, document.referrer, window.location.hostname)
  } catch {
    return ''
  }
}

/** Opening the site with this once marks every visit from the device as ours for KEEP_MS (AD-20). */
export const TEST_TAG = '?utm_source=test'

/** A visit somebody on our side made to try something. It is marked in the reports, never left out. */
export function isTestSource(source) {
  return /^(test|proverka|тест|проверка)/.test(source || '')
}

/** Whether this visit is one of our own tries. Only reads: nothing is kept, so it needs no consent. */
export function isTestVisit() {
  try {
    return isTestSource(landed) || isTestSource(JSON.parse(localStorage.getItem(KEY) || 'null')?.source)
  } catch {
    return false
  }
}

/** The source of this visit, else the last one within 30 days. Only call with consent. */
export function visitSource(now = Date.now()) {
  try {
    if (landed) {
      localStorage.setItem(KEY, JSON.stringify({ source: landed, at: now }))
      return landed
    }
    const kept = JSON.parse(localStorage.getItem(KEY) || 'null')
    return kept?.source && now - kept.at < KEEP_MS ? kept.source : null
  } catch {
    return landed || null
  }
}

export function forgetVisitSource() {
  try {
    localStorage.removeItem(KEY)
  } catch {
    // Nothing was kept.
  }
}

/** Test seam: as if the page had just been opened. */
export function readLandingAgain() {
  landed = readLanding()
  tags = readTags()
}
