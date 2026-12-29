import { buildContent } from '@/animated/content.js'

/**
 * "Save the Date" (TD-19): the six invitations it can look like. A date to be
 * scratched off is told nowhere else on the page until it is uncovered.
 */
export const STD_DESIGNS = [
  { id: 'kintsugi', intro: 'w2-kintsugi', opens: 'scratch' },
  { id: 'paper-lace', intro: 'w2-paper-lace', opens: 'envelope' },
  { id: 'rococo', intro: 'w2-rococo', opens: 'curtain' },
  { id: 'satin-bow', intro: 'pr-satin-bow', opens: 'scratch' },
  { id: 'magnolia-envelope', intro: 'pr-magnolia-envelope', opens: 'envelope' },
  { id: 'crystal-curtain', intro: 'pr-crystal-curtain', opens: 'curtain' },
]
export const stdDesign = (id) => STD_DESIGNS.find((design) => design.id === id) || STD_DESIGNS[0]

/** Everything of the invitation but its cover and its last lines. */
export const STD_HIDDEN = ['greet', 'count', 'story', 'speakers', 'program', 'gallery', 'info', 'rsvp']

export const STD_LIMITS = { firstName: 60, secondName: 60, city: 80, message: 140 }
export const STD_OPEN_AT_ONCE = 3
const YEARS_AHEAD = 5
const DAY = /^\d{4}-\d{2}-\d{2}$/
// The server's rule (SaveTheDateService.LINK).
const LINK = /:\/\/|www\.|[a-z0-9-]{2,}\.(com|net|org|mk|al|rs|eu|io|me|info|biz|shop|online|site|link|top|ru|ly|xyz)(\/|\b)/i

export const emptyStd = (lang = 'mk') => ({
  design: STD_DESIGNS[0].id, firstName: '', secondName: '', date: '', city: '', message: '', lang, reminders: true,
})

/** Field -> which text of `saveTheDate.errors` it gets; empty when it can be sent. */
export function stdProblems(form, today) {
  const out = {}
  for (const field of ['firstName', 'secondName', 'city', 'message']) {
    const value = String(form[field] || '').trim()
    if (!value && field !== 'message') out[field] = 'required'
    else if (value.length > STD_LIMITS[field]) out[field] = 'tooLong'
    else if (LINK.test(value)) out[field] = 'link'
  }
  if (!DAY.test(form.date || '')) out.date = 'required'
  else if (form.date < today) out.date = 'past'
  else if (form.date > `${Number(today.slice(0, 4)) + YEARS_AHEAD}${today.slice(4)}`) out.date = 'tooFar'
  return out
}

/** The design's page filled with what the couple entered. */
export function stdContent(page, lang, t) {
  return {
    ...buildContent({
      config: {
        brideName: page.firstName, groomName: page.secondName, location: page.city,
        weddingDateTime: DAY.test(page.date || '') ? `${page.date}T12:00` : '', eventTimezone: 'Europe/Skopje',
      },
      details: [], agenda: [], lang, t,
    }),
    // Nobody is asked to reply yet.
    rsvpBy: '', program: [],
  }
}

/** The whole day, so it is right in every time zone. */
export function stdCalendar(page, title, code = 'std') {
  const compact = (date) => date.toISOString().slice(0, 10).replace(/-/g, '')
  const day = new Date(`${page.date}T00:00:00Z`)
  const next = new Date(day.getTime() + 86_400_000)
  const text = (value) => String(value || '').replace(/[\\;,]/g, '\\$&').replace(/\s+/g, ' ')
  return ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//IvyEvents//Save the Date//MK', 'BEGIN:VEVENT',
    `UID:${code}@ivyevents.mk`, `DTSTAMP:${new Date().toISOString().replace(/[-:]|\.\d+/g, '')}`,
    `DTSTART;VALUE=DATE:${compact(day)}`, `DTEND;VALUE=DATE:${compact(next)}`,
    `SUMMARY:${text(title)}`, `LOCATION:${text(page.city)}`, 'TRANSP:TRANSPARENT', 'END:VEVENT', 'END:VCALENDAR', ''].join('\r\n')
}

// ── the draft, before there is an account ──────────────────────────────────

const DRAFT = 'std_draft_v1'
/** Somebody who made an account to share it comes back to it; not a month later. */
const WAITS_MS = 24 * 3600 * 1000

export function readStdDraft() {
  try {
    const kept = JSON.parse(localStorage.getItem(DRAFT))
    if (!kept?.form || !kept.requestId) return null
    return { ...kept, form: { ...emptyStd(), ...kept.form } }
  } catch {
    return null
  }
}

/** @param sharing the couple pressed "share" and were sent to sign in */
export function keepStdDraft(form, requestId, sharing = false) {
  try {
    localStorage.setItem(DRAFT, JSON.stringify({ form, requestId, sharingSince: sharing ? Date.now() : null }))
  } catch { /* a full or refused storage: the form is still on the screen */ }
}

export function forgetStdDraft() {
  try { localStorage.removeItem(DRAFT) } catch { /* nothing was kept */ }
}

/** Where to go after signing in, for somebody who was about to share one. */
export function pendingStdPath(lang) {
  const since = readStdDraft()?.sharingSince
  return since && Date.now() - since < WAITS_MS ? `/${lang || 'mk'}/save-the-date` : null
}
