/**
 * What one package has over the one below it, read from the packages' own
 * texts: the server lists features as sentences, each package its own copies.
 */

const textOf = (feature, locale) => (feature.nameI18n?.[locale] || feature.nameI18n?.en || feature.name || '').trim()

const NUMBER = /\d+\s*(?:GB|MB|години|година|месеци|дена|years?|months?|days?|vjet|vit|muaj|ditë)?/iu

/** The same thing in two packages, whatever the number in it ("1 year" / "2 years"). */
const keyOf = (feature) => (feature.name || textOf(feature, 'mk')).trim().toLowerCase().replace(NUMBER, '#')

const mkOf = (feature) => feature.name || feature.nameI18n?.mk || ''

const refersToPrevious = (feature) => /претходниот пакет/i.test(mkOf(feature))

const isIncluded = (feature) => feature.included !== false

const own = (pkg) => (pkg?.features || []).filter((feature) => isIncluded(feature) && !refersToPrevious(feature))

/**
 * @returns the texts of what `pkg` includes and `below` (the package before it)
 *   does not; everything it includes when there is none before it
 */
export function addedFeatures(pkg, below, locale) {
  return addedOf(pkg, below).map((feature) => textOf(feature, locale))
}

function addedOf(pkg, below) {
  const had = new Map(own(below).map((feature) => [keyOf(feature), (feature.name || '').trim()]))
  return own(pkg).filter((feature) => had.get(keyOf(feature)) !== (feature.name || '').trim())
}

/** How many lines a price card shows; the comparison has them all. */
const CARD_LINES = { WEDDING: 6, GALLERY: 4 }
const PARTY_CARD_LINES = 5

/** What a wedding's card says first, by the Macedonian text; a line renamed in the admin gives its place to the next. */
const WEDDING_HIGHLIGHTS = {
  INV_BASIC: [/^дигитална покана/i, /rsvp/i, /^неограничен број/i, /^save the date/i, /^линк и qr/i, /јазик$/i],
  INV_PRO: [/^сите дизајни/i, /^избор на бои/i, /^распоред на гости по маси/i, /маса со qr/i, /^qr евиденција/i, /^увоз од excel/i],
  INV_PREMIUM: [/^вклучена qr галерија/i, /^буџет/i, /^задачи/i, /^календар/i, /фотографии во живо/i, /^детален pdf/i],
}

/** The few lines on a package's card: what it adds to `below`, the most telling first. */
export function highlightedFeatures(pkg, below, category, locale) {
  const lines = CARD_LINES[category] ?? PARTY_CARD_LINES
  if (category === 'GALLERY') return galleryFeatures(pkg, locale).slice(0, lines)
  const added = addedOf(pkg, below)
  const first = (category === 'WEDDING' && WEDDING_HIGHLIGHTS[pkg.packageType] || [])
    .map((pattern) => added.find((feature) => pattern.test(mkOf(feature)))).filter(Boolean)
  return [...new Set([...first, ...added])].slice(0, lines).map((feature) => textOf(feature, locale))
}

/** What a phone's card says: the three that tell a package from the one before it (UI-PRICE-01), by the Macedonian text. */
const PHONE_LINES = 3
const PHONE_HIGHLIGHTS = {
  INV_BASIC: [/^(дигитална покана|сите .*дизајни)/i, /^потврда на/i, /^(неограничен број|мапа, програма)/i],
  INV_PRO: [/^увоз /i, /^распоред на .* по маси/i, /^(qr евиденција|буџет)/i],
  INV_PREMIUM: [/^(вклучена )?qr галерија/i, /^(буџет|пристап до галеријата)/i, /^(задачи|преземање)/i],
}

/** Of the lines on the card, those a phone shows too; one renamed in the admin gives its place to the next. */
export function phoneFeatures(pkg, below, category, locale) {
  const lines = highlightedFeatures(pkg, below, category, locale)
  if (category === 'GALLERY') return lines.slice(0, PHONE_LINES)
  const shown = addedOf(pkg, below).filter((feature) => lines.includes(textOf(feature, locale)))
  const first = (PHONE_HIGHLIGHTS[pkg.packageType] || []).map((pattern) => shown.find((feature) => pattern.test(mkOf(feature)))).filter(Boolean)
    .map((feature) => textOf(feature, locale))
  return [...new Set([...first, ...lines])].slice(0, PHONE_LINES)
}

/** The parts of the wedding comparison, in order; a row goes to the first whose pattern its text matches. */
const SECTIONS = [
  ['hall', /маса|маси|мапа на салата|qr евиденција/i],
  ['gallery', /галериј|прикачување|фотографии во живо/i],
  ['music', /музички|музичка листа|spotify|список за dj/i],
  ['planning', /буџет|задач|состаноци|moodboard/i],
  ['guests', /rsvp|гости|гостин|придружба|рок за потврда|нова потврда|јадење|excel/i],
  ['invitation', /јазик|мапа и навигација|calendar|измени|линк|save the date|веб-адреса/i],
  ['design', /покана|отворање|одбројување|програма|дизајни|бои|музика/i],
  ['support', /поддршка/i],
]
const SECTION_ORDER = ['design', 'invitation', 'guests', 'hall', 'planning', 'music', 'gallery', 'support', 'other']

/** The rows of a comparison in their parts, empty parts left out; what fits none is in `other`. */
export function sectionsOf(rows) {
  const sectionOf = (row) => SECTIONS.find(([, pattern]) => pattern.test(row.key))?.[0] ?? 'other'
  return SECTION_ORDER.map((key) => ({ key, rows: rows.filter((row) => sectionOf(row) === key) }))
    .filter((section) => section.rows.length)
}

/** The line about finding one's table: the comparison explains it. */
export const isTableFinder = (row) => /маса со qr/i.test(row.key)

/**
 * The comparison of a category's packages: a row for each feature with one
 * cell for each package: true, false, or the part that differs ("2 години").
 */
export function comparisonRows(packages, locale) {
  const rows = new Map()
  packages.forEach((pkg, at) => {
    for (const feature of pkg.features || []) {
      if (refersToPrevious(feature)) continue
      const key = keyOf(feature)
      if (!rows.has(key)) rows.set(key, { key, texts: packages.map(() => ''), cells: packages.map(() => false) })
      const row = rows.get(key)
      row.texts[at] = textOf(feature, locale)
      row.cells[at] = isIncluded(feature)
    }
  })
  return [...rows.values()].map(({ key, texts, cells }) => {
    const said = texts.filter((text, at) => text && cells[at])
    const label = said[0] || texts.find(Boolean)
    if (new Set(said).size < 2) return { key, label, cells }
    // The number differs: it goes into the cells, the rest is the label.
    return {
      key,
      label: label.replace(NUMBER, '').replace(/\s+(for|për)?\s*$/u, '').replace(/\s{2,}/g, ' ').trim(),
      cells: cells.map((has, at) => (has ? texts[at].match(NUMBER)?.[0].trim() || true : false)),
    }
  })
}

/** A row that says the same for every package. */
export const isShared = (row) => row.cells.every((cell) => cell === row.cells[0]) && row.cells[0] !== false

/** A gallery's limits first and in the same order on both cards, then the rest. */
const GALLERY_ORDER = [/GB/i, /прикачување/i, /пристап/i]

export function galleryFeatures(pkg, locale) {
  const place = (feature) => {
    const at = GALLERY_ORDER.findIndex((pattern) => pattern.test(mkOf(feature)))
    return at === -1 ? GALLERY_ORDER.length : at
  }
  return own(pkg).sort((a, b) => place(a) - place(b)).map((feature) => textOf(feature, locale))
}
