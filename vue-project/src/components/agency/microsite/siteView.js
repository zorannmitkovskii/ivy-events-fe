/**
 * Small readers shared by the four agency layouts.
 *
 * <p>The API sends images as storage keys plus one `imageUrls` map, so a
 * layout looks a key up here rather than each one knowing the shape.
 */

/** How many placeholder tints the stylesheet defines (`am-tint-0` …). */
export const TINTS = 6

export function imageOf(site, key) {
  if (!key) return null
  return site?.imageUrls?.[key] ?? null
}

export function firstPhoto(project) {
  return project?.media?.[0]?.url ?? null
}

/** An item somebody added and never filled in is not a section of the page. */
const said = (...words) => words.some((word) => String(word ?? '').trim())

/** The copy without its empty items, so a section with nothing in it is not drawn. */
export function filled(content) {
  const list = (items, keep) => (items || []).filter((item) => item && keep(item))
  return {
    ...content,
    keywords: list(content?.keywords, said),
    serviceItems: list(content?.serviceItems, (item) => said(item.name, item.description)),
    chapters: list(content?.chapters, (item) => said(item.title, item.text)),
    steps: list(content?.steps, (item) => said(item.title, item.description)),
    formatItems: list(content?.formatItems, (item) => said(item.title, item.description)),
    cities: list(content?.cities, said),
    languages: list(content?.languages, said),
  }
}

/** What a visitor is sent and nothing else: the preview is drawn from this, never from the draft itself. */
const PUBLIC_FIELDS = ['slug', 'name', 'model', 'content', 'imageUrls', 'email', 'phone', 'address', 'city', 'tags']
export function publicFields(draft) {
  return Object.fromEntries(PUBLIC_FIELDS.map((field) => [field, draft?.[field]]))
}

/** The portfolio as a visitor gets it: shown projects, and of each only what somebody allowed. */
export function publicPortfolio(projects, testimonials) {
  const allowed = (items) => (items || []).filter((item) => item.approval)
  return {
    projects: (projects || []).filter((project) => project.published)
      .map((project) => ({ ...project, media: allowed(project.media) })),
    testimonials: allowed(testimonials),
  }
}

/** Browsers do not name languages in Macedonian and answer in English. */
const IN_MACEDONIAN = {
  mk: 'македонски', sq: 'албански', en: 'англиски', sr: 'српски', de: 'германски', tr: 'турски',
  bg: 'бугарски', hr: 'хрватски', it: 'италијански', fr: 'француски', el: 'грчки',
}

/** "sq" → "албански", in the reader's language. */
export function languageName(code, locale) {
  if (locale === 'mk' && IN_MACEDONIAN[code]) return IN_MACEDONIAN[code]
  try {
    return new Intl.DisplayNames([locale], { type: 'language' }).of(code) || code
  } catch {
    return code
  }
}

/** 1 → "01", as the designs number services and steps. */
export function pad(index) {
  return String(index + 1).padStart(2, '0')
}

/** "Конференција · Скопје" — what a project card says under its title. */
export function projectMeta(project) {
  return [project?.eventType, project?.city].filter(Boolean).join(' · ')
}

/**
 * Scrolls to a section of the page.
 *
 * <p>Not a plain `href="#…"`: the router would see the hash change as a
 * navigation and its scroll behaviour would put the page back at the top.
 */
export function jumpTo(id) {
  document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' })
}
