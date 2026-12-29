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

/** The sums a category's texts name: `{price}` is where it starts, `{plan}` the one with tables, `{galleryPlan}` the one with a gallery. */
export function offerValues(packages, category, locale) {
  const from = cheapestOf(packages, category)
  const plan = forSale(packages, category).find((pkg) => pkg.packageType === 'INV_PRO')
  const top = forSale(packages, category).find((pkg) => pkg.packageType === 'INV_PREMIUM' && galleryLimits(pkg))
  return {
    ...(from && { price: priceText(from, locale) }),
    ...(plan && { plan: packageName(plan, locale), planPrice: priceText(plan, locale) }),
    ...(top && { galleryPlan: packageName(top, locale), galleryPlanPrice: priceText(top, locale) }),
  }
}

/** A text with its `{values}`; null while one of them is not known, so a sentence never shows a hole. */
export function filled(text, values = {}) {
  let whole = true
  const result = String(text ?? '').replace(/\{(\w+)\}/g, (_, name) => {
    if (values[name] == null) whole = false
    return values[name] ?? ''
  })
  // "790 ден." at the end of a sentence brings its own full stop.
  return whole && result ? result.replace(/([^.])\.\.(?!\.)/g, '$1.') : null
}

/** A category's questions (designs.byCategory.*.questions) whose sums are known. */
export const answeredQuestions = (questions, values) => (Array.isArray(questions) ? questions : [])
  .map((item) => ({ question: filled(item.question, values), answer: filled(item.answer, values) }))
  .filter((item) => item.question && item.answer)

const GB = 1024 ** 3

/** The gallery a package brings, as keys of packages.gallery.rows.*; null when it brings none. */
export function galleryLimits(pkg) {
  if (!pkg?.gallery) return null
  const { storageBytes, uploadDays, accessMonths } = pkg.gallery
  return { storage: `gb${Math.round(storageBytes / GB)}`, upload: `days${uploadDays}`, access: `months${accessMonths}` }
}

/** How a package comes by the guests' photo gallery: a key of priceOverview.gallery.*. */
export function galleryStatus(pkg) {
  // A wedding's gallery is bought on top of any package.
  if (pkg.packageCategory === 'WEDDING') return 'extra'
  return galleryLimits(pkg) ? 'has' : 'none'
}

/**
 * What the package with everything costs less than its parts: the one below it
 * and the same gallery bought on its own. 0 when it is not known or not less.
 */
export function savingOf(packages, galleryPackages) {
  const of = (list, type) => (list || []).find((pkg) => pkg.packageType === type)
  const [all, plan, gallery] = [of(packages, 'INV_PREMIUM'), of(packages, 'INV_PRO'), of(galleryPackages, 'GALLERY_PREMIUM')]
  if (!all || !plan || !gallery || all.packageCategory === 'WEDDING' || !galleryLimits(all)) return 0
  if (galleryLimits(all).storage !== galleryLimits(gallery)?.storage) return 0
  return Math.max(0, amountOf(plan) + amountOf(gallery) - amountOf(all))
}

/** What the larger gallery gives for its extra price; null while the two are not known. */
export function galleryDifference(galleryPackages, locale) {
  const [less, more] = forSale(galleryPackages, 'GALLERY')
  if (!less?.gallery || !more?.gallery) return null
  return {
    price: formatMoney(amountOf(more) - amountOf(less), more.currency || DEFAULT_CURRENCY, locale),
    storage: `${Math.round((more.gallery.storageBytes - less.gallery.storageBytes) / GB)} GB`,
    months: more.gallery.accessMonths - less.gallery.accessMonths,
    days: more.gallery.uploadDays,
  }
}

/** The sums of the general questions: homepageFaqs and faqPagePrices. `{party}` is every occasion but a wedding, `{company}` a company's event. */
export function generalValues(packagesOf, locale) {
  const named = (prefix, category, type) => {
    const pkg = forSale(packagesOf(category), category).find((each) => each.packageType === type)
    return pkg ? { [prefix]: packageName(pkg, locale), [`${prefix}Price`]: priceText(pkg, locale) } : {}
  }
  const wedding = cheapestOf(packagesOf('WEDDING'), 'WEDDING')
  const gallery = cheapestOf(packagesOf('GALLERY'), 'GALLERY')
  const starts = PARTY_CATEGORIES.map((category) => cheapestOf(packagesOf(category), category))
  // One sum is named for all of them, so it has to be the sum of all of them.
  const same = starts.every((pkg) => pkg && amountOf(pkg) === amountOf(starts[0]))
  return {
    ...(wedding && { weddingPrice: priceText(wedding, locale) }),
    ...(gallery && { galleryPrice: priceText(gallery, locale) }),
    ...(same && { price: priceText(starts[0], locale) }),
    ...named('weddingPlan', 'WEDDING', 'INV_PRO'),
    ...named('plan', 'BIRTHDAY', 'INV_PRO'),
    ...named('companyPlan', 'CORPORATE', 'INV_PRO'),
    ...named('topPlan', 'BIRTHDAY', 'INV_PREMIUM'),
    ...named('companyTopPlan', 'CORPORATE', 'INV_PREMIUM'),
  }
}

/** The occasions with one price list. */
export const PARTY_CATEGORIES = Object.freeze(['BIRTHDAY', 'PROM', 'GRADUATION', 'CORPORATE'])

/** Whom a package is for: the first of these keys that has a text. */
export const whoForKeys = (pkg) => [
  ...(pkg.packageCategory === 'CORPORATE' ? [`packages.whoForCorporate.${pkg.packageType}`] : []),
  ...(PARTY_CATEGORIES.includes(pkg.packageCategory) ? [`packages.whoForParty.${pkg.packageType}`] : []),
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
