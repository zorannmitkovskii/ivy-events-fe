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
  .map((item) => ({ ...item, question: filled(item.question, values), answer: filled(item.answer, values) }))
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
  if (galleryLimits(pkg)) return 'has'
  // On a wedding's smaller packages it is bought on top.
  return pkg.packageCategory === 'WEDDING' ? 'extra' : 'none'
}

/**
 * What the package with everything costs less than its parts: the one below it
 * and the same gallery bought on its own. 0 when it is not known or not less.
 */
export const savingOf = (packages, galleryPackages) => partsOf(packages, galleryPackages)?.saving ?? 0

/** The two things that package holds and what they cost apart; null when there is no saving to show. */
export function partsOf(packages, galleryPackages) {
  const of = (list, type) => (list || []).find((pkg) => pkg.packageType === type)
  const [all, plan, gallery] = [of(packages, 'INV_PREMIUM'), of(packages, 'INV_PRO'), of(galleryPackages, 'GALLERY_PREMIUM')]
  if (!all || !plan || !gallery || !galleryLimits(all)) return null
  if (galleryLimits(all).storage !== galleryLimits(gallery)?.storage) return null
  const apart = amountOf(plan) + amountOf(gallery)
  return apart > amountOf(all) ? { plan, gallery, apart, saving: apart - amountOf(all) } : null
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

/** What the guests' photos and videos take, in MB; a field left empty or wrong counts as nothing. */
export function photoMegabytes({ guests, photos, mb, video }) {
  const [people, each, size, videos] = [guests, photos, mb, video].map((value) => Math.max(0, Number(value) || 0))
  // To a hundredth, which is all the fields take: 3 x 1.1 is 3.3000000000000003, and that would not fit in 3.3.
  return Math.round((people * each * size + videos) * 100) / 100
}

/** What is wrong with a number of the estimate: a key of qrGallery.size.errors.*, or ''. Guests and photos are counted whole. */
export function sizeError(field, value) {
  if (value === '' || value == null) return ''
  if (!(Number(value) >= 0)) return 'negative'
  if (['guests', 'photos'].includes(field)) return Number.isInteger(Number(value)) ? '' : 'whole'
  // 72.004 MB would be shown as 72, and then nobody could see why it does not fit.
  return /\.\d{3,}|e-/i.test(String(value)) ? 'decimals' : ''
}

/** Half of the last digit in "3,1 GB": nearer than this to a gallery's size, the rounded sum hides on which side it is. */
const NEAR_MB = 0.05 * 1024

/** The gallery whose size `megabytes` is next to, and by how many MB it is over it (less than 0: under); null when none is near. */
export function nearestLimit(galleries, megabytes) {
  const near = (galleries || []).map((pkg) => ({ pkg, over: Math.round((megabytes - (pkg.gallery?.storageBytes ?? 0) / 1024 ** 2) * 100) / 100 }))
    .filter(({ pkg, over }) => pkg.gallery && Math.abs(over) <= NEAR_MB)
  return near.sort((a, b) => Math.abs(a.over) - Math.abs(b.over))[0] || null
}

/**
 * What a wedding costs with a gallery: each invitation without one plus each
 * gallery, and the invitation that includes one.
 *
 * @returns `{ rows: [{ plan, gallery, included, total }], upsell }`, amounts as
 *   numbers; `upsell` is what the top package costs over the one below it with
 *   the same gallery, 0 when that is not more. Null while a price is missing.
 */
export function weddingCombinations(weddingPackages, galleryPackages) {
  const weddings = forSale(weddingPackages, 'WEDDING')
  const galleries = forSale(galleryPackages, 'GALLERY').filter(galleryLimits)
  const top = weddings.find((pkg) => pkg.packageType === 'INV_PREMIUM' && galleryLimits(pkg))
  const plans = weddings.filter((pkg) => !galleryLimits(pkg))
  if (!top || !plans.length || !galleries.length) return null
  const rows = plans.flatMap((plan) => galleries.map((gallery) => ({ plan, gallery, included: false, total: amountOf(plan) + amountOf(gallery) })))
  const same = rows.filter(({ plan, gallery }) => plan === plans[plans.length - 1] && galleryLimits(gallery).storage === galleryLimits(top).storage)[0]
  return {
    rows: [...rows, { plan: top, gallery: top, included: true, total: amountOf(top) }],
    below: same ?? null,
    upsell: same ? Math.max(0, amountOf(top) - same.total) : 0,
  }
}

/** The smallest gallery with room for that much; null when none has it. */
export const galleryFor = (galleries, megabytes) => (galleries || [])
  .filter((pkg) => pkg.gallery?.storageBytes >= megabytes * 1024 ** 2)
  .sort((a, b) => a.gallery.storageBytes - b.gallery.storageBytes)[0] || null

/** Until when, as days (yyyy-mm-dd), if the gallery is paid for on `today`; uploading is known only with the event's day. */
export function galleryDates(gallery, eventDate, today) {
  const day = (date) => date.toISOString().slice(0, 10)
  const access = new Date(`${today}T00:00:00Z`)
  const dayOfMonth = access.getUTCDate()
  access.setUTCMonth(access.getUTCMonth() + gallery.accessMonths)
  // 29 February a year on is 28 February, as on the server.
  if (access.getUTCDate() !== dayOfMonth) access.setUTCDate(0)
  const upload = new Date(`${String(eventDate ?? '').slice(0, 10)}T00:00:00Z`)
  if (Number.isNaN(upload.getTime())) return null
  upload.setUTCDate(upload.getUTCDate() + gallery.uploadDays)
  return { upload: day(upload), access: day(access), endsEarly: day(access) < day(upload) }
}

/** The sums of the general questions: homepageFaqs and faqPagePrices. `{party}` is every occasion but a wedding, `{company}` a company's event. */
export function generalValues(packagesOf, locale) {
  const named = (prefix, category, type) => {
    const pkg = forSale(packagesOf(category), category).find((each) => each.packageType === type)
    return pkg ? { [prefix]: packageName(pkg, locale), [`${prefix}Price`]: priceText(pkg, locale) } : {}
  }
  const wedding = cheapestOf(packagesOf('WEDDING'), 'WEDDING')
  const gallery = cheapestOf(packagesOf('GALLERY'), 'GALLERY')
  const parts = partsOf(packagesOf('BIRTHDAY'), packagesOf('GALLERY'))
  const [plan, topPlan] = ['INV_PRO', 'INV_PREMIUM'].map((type) => forSale(packagesOf('BIRTHDAY'), 'BIRTHDAY').find((pkg) => pkg.packageType === type))
  const money = (amount) => formatMoney(amount, DEFAULT_CURRENCY, locale)
  const starts = PARTY_CATEGORIES.map((category) => cheapestOf(packagesOf(category), category))
  // One sum is named for all of them, so it has to be the sum of all of them.
  const same = starts.every((pkg) => pkg && amountOf(pkg) === amountOf(starts[0]))
  return {
    ...(wedding && { weddingPrice: priceText(wedding, locale) }),
    ...(gallery && { galleryPrice: priceText(gallery, locale) }),
    ...(same && { price: priceText(starts[0], locale) }),
    ...(parts && { apart: money(parts.apart), saving: money(parts.saving), topGallery: packageName(parts.gallery, locale), topGalleryPrice: priceText(parts.gallery, locale) }),
    ...(plan && topPlan && { upgrade: money(amountOf(topPlan) - amountOf(plan)) }),
    ...named('weddingPlan', 'WEDDING', 'INV_PRO'),
    ...named('weddingTopPlan', 'WEDDING', 'INV_PREMIUM'),
    ...named('plan', 'BIRTHDAY', 'INV_PRO'),
    ...named('companyPlan', 'CORPORATE', 'INV_PRO'),
    ...named('topPlan', 'BIRTHDAY', 'INV_PREMIUM'),
    ...named('companyTopPlan', 'CORPORATE', 'INV_PREMIUM'),
  }
}

/** The two galleries on sale by size and sum, for the one sentence by the title (WEB-03); null when there are not two. */
export function galleryAnswer(galleryPackages, locale, rowText) {
  const found = forSale(galleryPackages, 'GALLERY')
  if (found.length !== 2 || found.some((pkg) => !galleryLimits(pkg))) return null
  const [small, large] = found
  const size = (pkg) => rowText(galleryLimits(pkg).storage)
  return { smallPrice: priceText(small, locale), smallStorage: size(small), largePrice: priceText(large, locale), largeStorage: size(large) }
}

/**
 * The same gallery bought on its own and inside a wedding's package (WEB-04):
 * `{ alone, included, storage, access }` with the packages of both, or null.
 */
export function galleryTwoWays(weddingPackages, galleryPackages) {
  const included = forSale(weddingPackages, 'WEDDING').find((pkg) => galleryStatus(pkg) === 'has')
  const alone = forSale(galleryPackages, 'GALLERY').find((pkg) => pkg.packageType === 'GALLERY_PREMIUM')
  return included && alone && galleryLimits(alone) ? { alone, included, ...galleryLimits(alone) } : null
}

/** 100 guests with 6 photos of 5 MB each, without and with 500 MB of video. */
const GALLERY_EXAMPLES = [0, 500].map((video) => ({ guests: 100, photos: 6, mb: 5, video }))

/** The two worked examples, by the calculator's own sum: which gallery, and what it costs with a wedding's Pro. */
export function galleryExamples(weddingPackages, galleryPackages, locale) {
  const pro = forSale(weddingPackages, 'WEDDING').find((pkg) => pkg.packageType === 'INV_PRO')
  const galleries = forSale(galleryPackages, 'GALLERY')
  if (!pro || !galleries.length) return []
  const number = (value) => new Intl.NumberFormat(locale === 'en' ? 'en-US' : 'de-DE').format(value)
  return GALLERY_EXAMPLES.flatMap((given) => {
    const megabytes = photoMegabytes(given)
    const gallery = galleryFor(galleries, megabytes)
    return gallery ? [{
      ...given, total: number(megabytes), gallery: packageName(gallery, locale), galleryPrice: priceText(gallery, locale),
      plan: packageName(pro, locale), planPrice: priceText(pro, locale),
      price: formatMoney(amountOf(pro) + amountOf(gallery), pro.currency || DEFAULT_CURRENCY, locale),
    }] : []
  })
}

/**
 * The upgrade people ask about, in the names and sums of one occasion: Basic to
 * Pro for a wedding, the package with tables to the one with a gallery for the
 * rest. What the dearer one saves is there only when it saves something.
 */
export function upgradeValues(packages, galleryPackages, category, locale) {
  const of = (type) => forSale(packages, category).find((pkg) => pkg.packageType === type)
  const [from, to] = (category === 'WEDDING' ? ['INV_BASIC', 'INV_PRO'] : ['INV_PRO', 'INV_PREMIUM']).map(of)
  if (!from || !to) return {}
  const money = (amount) => formatMoney(amount, to.currency || DEFAULT_CURRENCY, locale)
  const parts = to.packageType === 'INV_PREMIUM' ? partsOf(packages, galleryPackages) : null
  return {
    from: packageName(from, locale), fromPrice: priceText(from, locale),
    to: packageName(to, locale), toPrice: priceText(to, locale),
    upgrade: money(amountOf(to) - amountOf(from)),
    ...(parts && { apart: money(parts.apart), saving: money(parts.saving), topGallery: packageName(parts.gallery, locale), topGalleryPrice: priceText(parts.gallery, locale) }),
  }
}

/**
 * The questions under the price list, each example from the occasion looked at.
 *
 * @param texts packages.faq.*
 * @param values upgradeValues; without them the answers stand without an example
 */
export function paymentQuestions(texts, category, values) {
  const example = filled(texts.upgradeExample, { ...values, occasion: texts.occasions?.[category] })
  const general = ['upgrade', 'twoEvents', 'printed', 'invoice'].map((key) => ({
    question: texts[`${key}Q`], answer: [texts[`${key}A`], key === 'upgrade' && example].filter(Boolean).join(' '),
  }))
  if (!PARTY_CATEGORIES.includes(category)) return general
  return [...general, ...[['savings', 'gallery-savings'], ['move', 'package-upgrade']].flatMap(([key, id]) =>
    answeredQuestions([{ question: texts[`${key}Q`], answer: texts[`${key}A`] }], values).map((item) => ({ ...item, id })))]
}

/** "Basic + 3 GB", "Premium with 5 GB included". */
export function combinationName({ plan, gallery, included }, t, locale) {
  return t(`packages.combinations.${included ? 'included' : 'row'}`, {
    plan: packageName(plan, locale), storage: t(`packages.gallery.rows.${galleryLimits(gallery).storage}`),
  })
}

export const upsellValues = ({ rows, below, upsell }, locale) => ({
  price: formatMoney(upsell, DEFAULT_CURRENCY, locale),
  plan: packageName(below.plan, locale),
  storage: `${Math.round(below.gallery.gallery.storageBytes / GB)} GB`,
  top: packageName(rows[rows.length - 1].plan, locale),
})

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
  const top = forSale(weddingPackages, 'WEDDING').find((pkg) => pkg.packageType === 'INV_PREMIUM' && galleryLimits(pkg))
  if (!item || !invitation || !gallery || !top) return null
  const total = formatMoney(amountOf(invitation) + amountOf(gallery), invitation.currency || DEFAULT_CURRENCY, locale)
  return answeredQuestions([item], {
    total,
    plan: packageName(invitation, locale), price: priceText(invitation, locale),
    galleryPlan: packageName(gallery, locale), galleryPrice: priceText(gallery, locale),
    top: packageName(top, locale), topPrice: priceText(top, locale),
  })[0] || null
}
