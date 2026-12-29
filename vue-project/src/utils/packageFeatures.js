/**
 * What one package has over the one below it, read from the packages' own
 * texts: the server lists features as sentences, each package its own copies.
 */

const textOf = (feature, locale) => (feature.nameI18n?.[locale] || feature.nameI18n?.en || feature.name || '').trim()

const NUMBER = /\d+\s*(?:GB|MB|години|година|месеци|дена|years?|months?|days?|vjet|vit|muaj|ditë)?/iu

/** The same thing in two packages, whatever the number in it ("1 year" / "2 years"). */
const keyOf = (feature) => (feature.name || textOf(feature, 'mk')).trim().toLowerCase().replace(NUMBER, '#')

const refersToPrevious = (feature) => /претходниот пакет/i.test(feature.name || feature.nameI18n?.mk || '')

const isIncluded = (feature) => feature.included !== false

const own = (pkg) => (pkg?.features || []).filter((feature) => isIncluded(feature) && !refersToPrevious(feature))

/**
 * @returns the texts of what `pkg` includes and `below` (the package before it)
 *   does not; everything it includes when there is none before it
 */
export function addedFeatures(pkg, below, locale) {
  const had = new Map(own(below).map((feature) => [keyOf(feature), (feature.name || '').trim()]))
  return own(pkg)
    .filter((feature) => had.get(keyOf(feature)) !== (feature.name || '').trim())
    .map((feature) => textOf(feature, locale))
}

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
    const at = GALLERY_ORDER.findIndex((pattern) => pattern.test(feature.name || feature.nameI18n?.mk || ''))
    return at === -1 ? GALLERY_ORDER.length : at
  }
  return own(pkg).sort((a, b) => place(a) - place(b)).map((feature) => textOf(feature, locale))
}
