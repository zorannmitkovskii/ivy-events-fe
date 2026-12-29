import { DEFAULT_CURRENCY, formatMoney } from './agencyFormat.js'

/**
 * What the packages say about a price, without reading them: shared by the
 * running site (usePackagePrices) and by the pages written at build time
 * (scripts/prerender-static.mjs), so the two cannot name different sums.
 */

export const amountOf = (pkg) => Number(pkg?.currentPrice ?? pkg?.price)

export const priceText = (pkg, locale) => (pkg ? formatMoney(amountOf(pkg), pkg.currency || DEFAULT_CURRENCY, locale) : '')

/** The oldest packages carry only a code for a name ("BASIC"), written as one. */
export function packageName(pkg, locale) {
  const name = pkg?.nameI18n?.[locale] || pkg?.nameI18n?.en || pkg?.name || ''
  return /^[A-Z]{2,}$/.test(name) ? name[0] + name.slice(1).toLowerCase() : name
}

/** The packages that can be bought, cheapest first. A gallery sold on its own
    is not the price of an invitation; a sum of 0 is a price nobody entered. */
export const forSale = (packages, category) => (packages || [])
  .filter((pkg) => amountOf(pkg) > 0 && (category === 'GALLERY' || !String(pkg.packageType).startsWith('GALLERY')))
  .sort((a, b) => amountOf(a) - amountOf(b))

/** The cheapest package of a category; for a premium design the cheapest that has it. */
export const cheapestOf = (packages, category, { premium = false } = {}) =>
  forSale(packages, category).find((pkg) => !(premium && pkg.packageType === 'INV_BASIC')) || null

/** The sums a category's texts name: `{price}` is where it starts, `{plan}` the one with tables. */
export function offerValues(packages, category, locale) {
  const from = cheapestOf(packages, category)
  const plan = forSale(packages, category).find((pkg) => pkg.packageType === 'INV_PRO')
  return {
    ...(from && { price: priceText(from, locale) }),
    ...(plan && { plan: packageName(plan, locale), planPrice: priceText(plan, locale) }),
  }
}

/** A text with its `{values}`; null while one of them is not known, so a sentence never shows a hole. */
export function filled(text, values = {}) {
  let whole = true
  const result = String(text ?? '').replace(/\{(\w+)\}/g, (_, name) => {
    if (values[name] == null) whole = false
    return values[name] ?? ''
  })
  return whole && result ? result : null
}

/** A category's questions (designs.byCategory.*.questions) whose sums are known. */
export const answeredQuestions = (questions, values) => (Array.isArray(questions) ? questions : [])
  .map((item) => ({ question: filled(item.question, values), answer: filled(item.answer, values) }))
  .filter((item) => item.question && item.answer)

/** How a package comes by the guests' photo gallery: a key of priceOverview.gallery.*. */
export function galleryStatus(pkg) {
  if (pkg.packageCategory === 'GALLERY') return pkg.packageType === 'GALLERY_PREMIUM' ? 'months24' : 'months12'
  // A wedding's gallery is bought on top of any package.
  if (pkg.packageCategory === 'WEDDING') return 'extra'
  const has = (pkg.features || []).some((feature) => feature.included !== false && /QR/.test(feature.name || ''))
  if (!has) return 'none'
  return pkg.packageType === 'INV_PREMIUM' ? 'months24' : 'months12'
}

/** Whom a package is for: the first of these keys that has a text. */
export const whoForKeys = (pkg) => [
  ...(pkg.packageCategory === 'CORPORATE' ? [`packages.whoForCorporate.${pkg.packageType}`] : []),
  `packages.whoFor.${pkg.packageType}`,
]

/**
 * "How much is a wedding invitation with a gallery": two things bought
 * together, so the sum is worked out here and never typed. Null while either
 * price is not known.
 *
 * @param item the question and answer with `{values}` (priceOverview.withGallery)
 */
export function withGalleryQuestion(item, weddingPackages, galleryPackages, locale) {
  const invitation = cheapestOf(weddingPackages, 'WEDDING')
  const gallery = cheapestOf(galleryPackages, 'GALLERY')
  const pro = forSale(weddingPackages, 'WEDDING').find((pkg) => pkg.packageType === 'INV_PRO')
  if (!item || !invitation || !gallery || !pro) return null
  const total = formatMoney(amountOf(invitation) + amountOf(gallery), invitation.currency || DEFAULT_CURRENCY, locale)
  return answeredQuestions([item], {
    total,
    plan: packageName(invitation, locale), price: priceText(invitation, locale),
    galleryPlan: packageName(gallery, locale), galleryPrice: priceText(gallery, locale),
    pro: packageName(pro, locale), proPrice: priceText(pro, locale),
  })[0] || null
}
