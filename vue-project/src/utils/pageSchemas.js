import { DEFAULT_CURRENCY } from './agencyFormat.js'
import { amountOf, forSale, packageName, whoForKeys } from './packagePrice.js'

/**
 * The questions and offers search engines read, made in one place for the
 * files written at build time (scripts/prerender-pages.mjs) and for the running
 * site (usePageSchema), so a page opened from another page says the same as one
 * opened from a search (R30-06).
 */

const CONTEXT = 'https://schema.org'

/** Each kind of block has one name, which marks its script and ends its `@id`. */
export const SCHEMA_KEYS = { FAQPage: 'faq', OfferCatalog: 'offers', Offer: 'offer' }

/** The questions the home page shows; the rest are on the page of questions. */
export const HOME_QUESTIONS = 3

/** @param url the page's own address, without the language's fallbacks */
export function faqSchema(faqs, url) {
  if (!faqs?.length) return null
  return {
    '@context': CONTEXT,
    '@type': 'FAQPage',
    '@id': `${url}#faq`,
    mainEntity: faqs.map((faq) => ({
      '@type': 'Question',
      name: faq.question,
      acceptedAnswer: { '@type': 'Answer', text: faq.answer },
    })),
  }
}

const offerOf = (pkg) => ({ '@type': 'Offer', price: String(amountOf(pkg)), priceCurrency: pkg.currency || DEFAULT_CURRENCY })

/**
 * Every offer of the price table, with its price and what it is for.
 *
 * @param categories the occasions of the table, in its order
 * @param packagesOf(category) the packages of an occasion
 * @param labelOf(category) its name on the page
 * @param urlOf(category) where that occasion's prices are compared
 */
export function offersSchema({ categories, packagesOf, labelOf, urlOf, url, t, locale }) {
  const offers = categories.flatMap((category) => forSale(packagesOf(category), category).map((pkg) => ({
    ...offerOf(pkg),
    name: `${category === 'GALLERY' ? t('priceOverview.galleryAlone') : labelOf(category)}: ${packageName(pkg, locale)}`,
    description: whoForKeys(pkg).map((key) => t(key)).find(Boolean) ?? '',
    url: urlOf(category),
  })))
  return offers.length
    ? { '@context': CONTEXT, '@type': 'OfferCatalog', '@id': `${url}#offers`, name: t('priceOverview.title'), itemListElement: offers }
    : null
}

/** What publishing with a design costs, on that design's own page. */
export function designOfferSchema({ pkg, title, url, baseUrl, locale }) {
  if (!pkg) return null
  return {
    '@context': CONTEXT, ...offerOf(pkg), '@id': `${url}#offer`, name: `${title}: ${packageName(pkg, locale)}`, url,
    offeredBy: { '@id': `${baseUrl}/#organization` },
  }
}
