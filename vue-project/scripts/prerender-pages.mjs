/**
 * What the static public pages say to a reader that runs no JavaScript.
 *
 * <p>Every address of the app used to answer with the same shell: the title
 * "Ivy Events", an English description and an empty body. Google runs the app
 * and finds the real page; the crawlers behind ChatGPT, Perplexity and Claude,
 * Bing, and the link previews of Viber and Facebook do not, so to them the
 * whole site was one page with nothing on it.
 *
 * <p>Pure functions: the runner (prerender-static.mjs) reads the language
 * files and the design catalogue and writes what these return. The titles and
 * descriptions are the same keys `useSeo` shows in the running app, so the
 * file a crawler gets and the page a person sees cannot say different things.
 */

import { HOME_EXAMPLES } from '../src/config/homeExamples.js'
import { sharePicture } from '../src/config/sharePictures.js'
import { breadcrumbList } from '../src/utils/breadcrumbs.js'
import { DEFAULT_CURRENCY, formatMoney } from '../src/utils/agencyFormat.js'
import { designOfferSchema, faqSchema, HOME_QUESTIONS, offersSchema } from '../src/utils/pageSchemas.js'
import { GUIDES } from '../src/config/guides.js'
import { exampleResult } from '../src/utils/seatingExample.js'
import { similarDesigns } from '../src/utils/similarDesigns.js'
import {
  amountOf, answeredQuestions, cheapestOf, combinationName, filled, forSale, galleryAnswer, galleryDifference, galleryExamples, galleryLimits, galleryStatus, galleryTwoWays, generalValues, offerValues, packageName, paymentQuestions, priceText, upgradeValues, upsellValues, weddingCombinations, whoForKeys, withGalleryQuestion,
} from '../src/utils/packagePrice.js'

export const SITE_NAME = 'Ivy Events'

/** Pages whose SEO copy is `seo.<key>` and whose address is `/<lang>/<path>`. */
export const STATIC_PAGES = [
  { path: '', seoKey: 'home' },
  { path: 'designs', seoKey: 'designs' },
  { path: 'packages', seoKey: 'packages' },
  // The same prices at an older address: it names the packages page as its own.
  { path: 'pricing', seoKey: 'pricing', canonical: 'packages' },
  { path: 'qr-galerija', seoKey: 'qrGallery' },
  { path: 'raspored-po-masi', seoKey: 'seatingGuide' },
  { path: 'za-agencii', seoKey: 'forAgencies' },
  { path: 'save-the-date', seoKey: 'saveTheDate' },
  { path: 'faq', seoKey: 'faq' },
  { path: 'about', seoKey: 'about' },
  { path: 'contact', seoKey: 'contact' },
  { path: 'blog', seoKey: 'Blog' },
  { path: 'vendors', seoKey: 'VendorDirectory' },
  { path: 'terms', seoKey: 'terms' },
  { path: 'privacy', seoKey: 'privacy' },
]

/**
 * What /vendors is at the moment, as VendorDirectoryPage.vue shows it: the key
 * of its lead, and whether it is a search result (NEW-02). The running server
 * puts the right one in place (docker/directory-page.sh).
 */
export const DIRECTORY_STATES = {
  open: null,
  invite: 'directory.vendorsLead',
  empty: 'directory.emptyLead',
  closed: 'directory.closedLead',
}

const at = (object, key) => key.split('.').reduce((value, part) => value?.[part], object)

/** The address people write to; not in the language files, where a bare `@` breaks the message. */
const CONTACT_EMAIL = 'kontakt@ivyevents.mk'

/** A message in the page's language, else in English, with `{name}` values filled in. */
export function translator(messages, lang) {
  return (key, values = {}) => {
    const found = at(messages[lang], key) ?? at(messages.en, key)
    if (typeof found !== 'string') return null
    return found.replace(/\{(\w+)\}/g, (whole, name) => values[name] ?? whole)
  }
}

export function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
}

const link = (href, text) => `<li><a href="${escapeHtml(href)}">${escapeHtml(text)}</a></li>`
const list = (items) => (items.length ? `<ul>\n${items.join('\n')}\n</ul>` : '')

const paragraph = (text) => (text ? `<p>${escapeHtml(text)}</p>` : '')
const anchor = (href, text) => `<p><a href="${escapeHtml(href)}">${escapeHtml(text)}</a></p>`
const heading2 = (text) => `<h2>${escapeHtml(text)}</h2>`

function tableHtml(head, rows) {
  const row = (cells, tag) => `<tr>${cells.map((cell) => `<${tag}>${escapeHtml(cell)}</${tag}>`).join('')}</tr>`
  return `<table>\n<thead>${row(head, 'th')}</thead>\n<tbody>\n${rows.map((cells) => row(cells, 'td')).join('\n')}\n</tbody>\n</table>`
}

/** @param href makes an address of a link's path; without it the links are left out */
function faqHtml(faqs, href) {
  return faqs.map((faq) => [
    `<h3${faq.id ? ` id="${escapeHtml(faq.id)}"` : ''}>${escapeHtml(faq.question)}</h3>`, `<p>${escapeHtml(faq.answer)}</p>`,
    ...(href ? (faq.links || []).map((each) => anchor(href(each.path), each.text)) : []),
  ].join('\n')).join('\n')
}

const validFaqs = (items) => (Array.isArray(items) ? items : []).filter((faq) => faq?.question && faq?.answer)

/**
 * Every page to write for one language.
 *
 * @param data `{ designs: [{ id, name, kind, category }], categoryPages: ['WEDDING', …],
 *   categorySlug(category), categoryLabelKey(category), extraFaqs: { mk: [{ question, answer }] },
 *   packages: { WEDDING: [package, …] } }`. Without `packages` no price is written.
 * @returns `[{ segments, seo, body }]` — `seo` for the head (prerender-shared
 *   `renderHtml`), `body` for readers that run no JavaScript
 */
export function pagesFor(lang, messages, data, baseUrl) {
  const t = translator(messages, lang)
  const url = (path) => `${baseUrl}/${lang}${path ? `/${path}` : ''}`
  const alternates = (path) => [
    ...Object.keys(messages).map((locale) => ({ locale, url: `${baseUrl}/${locale}${path ? `/${path}` : ''}` })),
    { locale: 'x-default', url: `${baseUrl}/mk${path ? `/${path}` : ''}` },
  ]
  const seoOf = (path, title, description, structuredData = null, offer = null, picture = {}) => ({
    title: title ? `${title} | ${SITE_NAME}` : SITE_NAME,
    description: description ?? t('seo.default.description'),
    canonicalUrl: url(path),
    alternates: alternates(path),
    locale: lang,
    imageUrl: sharePicture(baseUrl, { ...picture, lang }),
    structuredData,
    offer,
  })

  const packages = data.packages || {}
  const crumbs = (...steps) => breadcrumbList([
    { name: t('header.menu.home'), url: url('') }, ...steps.map(([name, path]) => ({ name, url: url(path) })),
  ])
  const nameOf = (design) => t(`onboarding.invitations.card.names.${design.id}`) ?? design.name

  // What a wedding's invitation and gallery cost together; no price, no question.
  const withGallery = [withGalleryQuestion(messages[lang].priceOverview.withGallery, packages.WEDDING, packages.GALLERY, lang)].filter(Boolean)
    .map((item) => ({ ...item, id: 'wedding-with-gallery', links: [{ path: 'packages', text: t('priceOverview.title') }] }))
  // The general questions that name sums, the same as on the pages.
  const general = generalValues((category) => packages[category], lang)
  const limitOf = (pkg, key) => (galleryLimits(pkg) ? t(`packages.gallery.rows.${galleryLimits(pkg)[key]}`) : '')
  const comparePath = (category) => `packages?category=${data.categorySlug(category)}`

  /** Every package of every occasion: the same rows as PriceOverview.vue. */
  function pricesHtml() {
    const galleryFrom = priceText(cheapestOf(packages.GALLERY, 'GALLERY'), lang)
    const rows = [...data.categoryPages, 'GALLERY'].flatMap((category) => forSale(packages[category], category).map((pkg) => {
      const status = galleryStatus(pkg)
      return [
        category === 'GALLERY' ? t('priceOverview.galleryAlone') : t(data.categoryLabelKey(category)),
        packageName(pkg, lang),
        priceText(pkg, lang),
        whoForKeys(pkg).map((key) => t(key)).find(Boolean) ?? '',
        t(`priceOverview.gallery.${status === 'extra' && !galleryFrom ? 'extraNoPrice' : status}`, { price: galleryFrom, storage: limitOf(pkg, 'storage'), access: t('packages.gallery.fromPayment', { access: limitOf(pkg, 'access') }) }),
      ]
    }))
    if (!rows.length) return ''
    return [
      heading2(t('priceOverview.title')), paragraph(t('priceOverview.lead')),
      tableHtml(['occasion', 'plan', 'price', 'forWhom', 'photos'].map((column) => t(`priceOverview.${column}`)), rows),
    ].join('\n')
  }

  /** What a wedding costs with a gallery: the same rows as WeddingCombinations.vue. */
  function combinationsHtml() {
    const combinations = weddingCombinations(packages.WEDDING, packages.GALLERY)
    if (!combinations) return ''
    return [
      heading2(t('packages.combinations.title')),
      tableHtml([t('packages.combinations.what'), t('packages.combinations.total')],
        combinations.rows.map((row) => [combinationName(row, t, lang), formatMoney(row.total, DEFAULT_CURRENCY, lang)])),
      combinations.upsell ? paragraph(t('packages.combinations.upsell', upsellValues(combinations, lang))) : '',
    ].filter(Boolean).join('\n')
  }

  /** The guide as SeatingGuidePage.vue shows it. */
  function seatingGuideHtml() {
    const { answer, byline, needs, example, steps, result, codes, links } = messages[lang].seatingGuide
    const places = exampleResult(example.rows, t('seating.unseated'))
    const sum = (key) => places.reduce((all, row) => all + row[key], 0)
    const numbers = [...places, { place: result.all, before: sum('before'), after: sum('after') }]
    return [
      paragraph(byline), general.weddingPlanPrice && general.planPrice && general.companyPlanPrice ? `${paragraph(filled(answer, general))}\n${paragraph(filled(needs, general))}` : '',
      heading2(example.title), paragraph(`${example.tag}. ${example.text}`), tableHtml(example.head, example.rows),
      ...steps.flatMap((step) => [heading2(step.title), paragraph(step.text)]),
      heading2(result.title), paragraph(result.text),
      tableHtml([result.place, result.before, result.after], numbers.map((row) => [row.place, String(row.before), String(row.after)])),
      ...['before', 'after'].map((moment) => `<img src="${escapeHtml(`${baseUrl}/guides/${lang}/seating-${moment}.webp`)}" alt="${escapeHtml(`${example.tag}. ${result[`${moment}Alt`]}`)}">`),
      heading2(codes.title), paragraph(codes.text), list(links.map(({ path, text }) => link(`${url('')}${path}`, text))),
    ].filter(Boolean).join('\n')
  }

  function qrExamples({ examples }) {
    const rows = galleryExamples(packages.WEDDING, packages.GALLERY, lang).map((values) => filled(examples.row, values))
    return rows.length ? [`<h2 id="examples">${escapeHtml(examples.title)}</h2>`, paragraph(examples.lead), list(rows.map((row) => `<li>${escapeHtml(row)}</li>`))] : []
  }

  function qrGalleryHtml() {
    const q = messages[lang].qrGallery ?? messages.en.qrGallery
    const rows = forSale(packages.GALLERY, 'GALLERY').map((pkg) => [
      packageName(pkg, lang), priceText(pkg, lang), limitOf(pkg, 'storage'), q.uploadValue, t('packages.gallery.fromPayment', { access: limitOf(pkg, 'access') }),
    ])
    const answer = galleryAnswer(packages.GALLERY, lang, (key) => t(`packages.gallery.rows.${key}`))
    const ways = galleryTwoWays(packages.WEDDING, packages.GALLERY)
    const wayValues = ways && {
      gallery: packageName(ways.alone, lang), galleryPrice: priceText(ways.alone, lang), plan: packageName(ways.included, lang), planPrice: priceText(ways.included, lang),
      storage: t(`packages.gallery.rows.${ways.storage}`), access: t(`packages.gallery.rows.${ways.access}`),
    }
    return [
      answer ? paragraph(filled(q.answer, answer)) : '',
      heading2(q.stepsTitle),
      `<ol>\n${q.steps.map((step) => `<li>${escapeHtml(`${step.title}: ${step.text}`)}</li>`).join('\n')}\n</ol>`,
      ...(rows.length ? [heading2(q.compareTitle), tableHtml([q.plan, q.price, q.storage, q.upload, q.access], rows)] : []),
      paragraph(`${messages[lang].seatingGuide.example.tag}. ${q.example}`),
      ...(ways ? [heading2(q.ways.title), paragraph(filled(q.ways.alone, wayValues)), paragraph(filled(q.ways.included, wayValues))] : []),
      paragraph(filled(q.difference, galleryDifference(packages.GALLERY, lang) ?? {})),
      ...qrExamples(q),
      paragraph(q.whoSees),
      heading2(q.questionsTitle), faqHtml([...q.questions, ...withGallery]),
      list([link(url('packages'), q.seePackages), link(url('designs'), t('designs.title'))]),
    ].join('\n')
  }

  const categoryLinks = data.categoryPages.map((category) =>
    link(url(`designs/${data.categorySlug(category)}`), t(`designs.byCategory.${category}.title`)))
  const create = link(url('auth/signup'), t('header.actions.createInvitation'))
  const pages = []

  for (const page of STATIC_PAGES) {
    const title = t(`seo.${page.seoKey}.title`)
    const description = t(`seo.${page.seoKey}.description`)
    let heading = title
    let lead = description
    let extra = ''
    let schema = null

    if (page.seoKey === 'home') {
      // What the page says once it runs, not its search title again.
      heading = t('home.hero.title')
      lead = t('home.hero.lead')
      const faqs = answeredQuestions(messages[lang].homepageFaqs ?? messages.en.homepageFaqs, general)
      extra = `${list([...categoryLinks, link(url('packages'), t('seo.packages.title')), link(url('faq'), t('seo.faq.title'))])}\n${faqHtml(faqs)}`
      schema = faqSchema(faqs.slice(0, HOME_QUESTIONS), url(''))
    } else if (page.seoKey === 'designs') {
      schema = crumbs([t('designs.title'), 'designs'])
      heading = t('designs.title')
      lead = t('designs.lead')
      extra = list(categoryLinks)
    } else if (page.seoKey === 'saveTheDate') {
      heading = t('saveTheDate.title')
      lead = t('saveTheDate.lead')
      // The form's own words: how many pages, until when, and what the link opens later.
      extra = [...['same', 'sameWhen', 'free'].map((key) => paragraph(t(`saveTheDate.${key}`))), list([link(url('designs/wedding'), t('designs.byCategory.WEDDING.title')), link(`${url('faq')}#save-the-date`, t('seo.faq.title'))])].join('\n')
      schema = crumbs([title, page.path])
    } else if (page.seoKey === 'faq') {
      const faqs = [...validFaqs(messages[lang].faqPageFaqs ?? messages.en.faqPageFaqs),
        ...answeredQuestions(messages[lang].faqPageFeatures ?? messages.en.faqPageFeatures, general),
        ...answeredQuestions(messages[lang].faqPagePrices ?? messages.en.faqPagePrices, general), ...withGallery, ...validFaqs(data.extraFaqs?.[lang])]
      heading = t('faq.heroTitle') ?? title
      lead = t('faq.heroLead') ?? description
      extra = faqHtml(faqs, (path) => (path.startsWith('#') ? `${url('')}${path}` : url(path)))
      schema = faqSchema(faqs, url('faq'))
    } else if (page.seoKey === 'packages' || page.seoKey === 'pricing') {
      heading = t('packages.heroTitle')
      lead = t('packages.heroLead')
      // The page opens on the weddings; the two sums of the other occasions name them.
      const asked = paymentQuestions(messages[lang].packages.faq, 'WEDDING', upgradeValues(packages.WEDDING, packages.GALLERY, 'WEDDING', lang))
        .concat(answeredQuestions((messages[lang].faqPagePrices ?? messages.en.faqPagePrices)
          .filter(({ id }) => ['gallery-savings', 'package-upgrade'].includes(id)), general))
        .concat(messages[lang].packages.galleryFaq ?? messages.en.packages.galleryFaq)
      schema = offersSchema({ categories: [...data.categoryPages, 'GALLERY'], packagesOf: (category) => packages[category], labelOf: (category) => t(data.categoryLabelKey(category)), urlOf: (category) => url(comparePath(category)), url: url('packages'), t, locale: lang })
      extra = [pricesHtml(), combinationsHtml(), list([...categoryLinks, link(url('qr-galerija'), t('qrGallery.title'))]), heading2(t('packages.faq.title')), faqHtml(asked)].filter(Boolean).join('\n')
    } else if (page.seoKey === 'qrGallery') {
      heading = t('qrGallery.title')
      lead = t('qrGallery.lead')
      extra = qrGalleryHtml()
      schema = crumbs([title, page.path])
    } else if (page.seoKey === 'seatingGuide') {
      heading = t('seatingGuide.title')
      lead = t('seatingGuide.lead')
      extra = seatingGuideHtml()
      schema = crumbs([title, page.path])
    } else if (page.seoKey === 'forAgencies') {
      const agency = messages[lang].forAgencies
      heading = agency.title
      lead = agency.lead
      extra = [
        list([link(`${url('auth/signup')}?type=agency`, agency.ask), link(`${url('contact')}?topic=partnership`, agency.terms)]), paragraph(agency.termsNote),
        heading2(agency.getsTitle), ...agency.gets.map((item) => paragraph(`${item.title}. ${item.text}`)),
      ].join('\n')
      schema = crumbs([title, page.path])
    } else if (page.seoKey === 'Blog') {
      // The guides are read without JavaScript too (R30-07); the posts have files of their own.
      heading = t('blog.guidesTitle')
      lead = t('blog.guidesLead')
      extra = GUIDES.map(({ key, path }) => [
        heading2(t(`blog.guides.${key}.question`)),
        `<img src="${escapeHtml(`${baseUrl}/guides/${lang}/${key}.webp`)}" alt="${escapeHtml(t(`blog.guides.${key}.alt`))}">`,
        paragraph(t(`blog.guides.${key}.answer`)), anchor(url(path), t('blog.guidesOpen')),
      ].join('\n')).join('\n')
      schema = crumbs([title, page.path])
    } else if (page.seoKey === 'about') {
      heading = t('about.heroTitle')
      lead = t('about.heroSubtitle')
      extra = [paragraph(t('about.storyOrigin')), paragraph(t('about.missionText')), anchor(url('raspored-po-masi#guide-example'), t('about.exampleLink'))].join('\n')
    } else if (page.seoKey === 'contact') {
      heading = t('contact.heroTitle')
      extra = [
        `<p>${escapeHtml(t('contact.info.email'))}: <a href="mailto:${CONTACT_EMAIL}">${CONTACT_EMAIL}</a></p>`,
        paragraph(`${t('contact.hoursLabel')}: ${t('contact.hoursValue')}`),
        paragraph(`${t('contact.info.location')}: ${t('contact.info.city')}`),
        paragraph(t('contact.leadText')),
      ].join('\n')
    }

    if (page.seoKey === 'VendorDirectory') {
      const versionOf = (state, segments) => {
        const said = DIRECTORY_STATES[state] && t(DIRECTORY_STATES[state])
        return {
          segments,
          seo: { ...seoOf(page.path, title, said || description, null, null, { page: page.seoKey }), noindex: !!said },
          body: said
            ? bodyOf(t('directory.vendorsHeading'), said, state === 'invite'
              ? [heading2(t('directory.stepsTitle')), `<ol>\n${['step1', 'step2', 'step3'].map((step) => `<li>${escapeHtml(t(`directory.${step}`))}</li>`).join('\n')}\n</ol>`, anchor(url('become-vendor'), t('directory.openProfile'))].join('\n') : '')
            : bodyOf(t('directory.heading'), t('directory.lead')),
        }
      }
      // Until the server has looked, the page that promises nothing.
      pages.push(versionOf('invite', [lang, 'vendors']),
        ...Object.keys(DIRECTORY_STATES).map((state) => versionOf(state, ['_directory', state, lang])))
      continue
    }

    pages.push({
      segments: [lang, ...page.path.split('/').filter(Boolean)],
      seo: seoOf(page.canonical ?? page.path, title, description, schema, null, { page: page.seoKey }),
      body: bodyOf(heading, lead, extra),
    })
  }

  for (const category of data.categoryPages) {
    const path = `designs/${data.categorySlug(category)}`
    const designs = data.designs.filter((design) => design.category === category)
    const values = offerValues(packages[category], category, lang)
    const copy = messages[lang].designs.byCategory[category]
    const questions = [...answeredQuestions(copy.questions, values), ...(category === 'WEDDING' ? withGallery : [])]
    const offer = filled(messages[lang].designs.offer, values)
    pages.push({
      segments: [lang, 'designs', data.categorySlug(category)],
      seo: seoOf(path, t(`seo.designsCategory.${category}.title`), t(`seo.designsCategory.${category}.description`),
        crumbs([t('designs.title'), 'designs'], [t(`seo.designsCategory.${category}.title`), path])),
      body: bodyOf(
        t(`designs.byCategory.${category}.title`),
        t(`designs.byCategory.${category}.lead`),
        [
          paragraph(offer),
          anchor(url(comparePath(category)), copy.compare),
          list([...designs.map((design) => link(url(`invitations/${design.id}`), nameOf(design))), create]),
          category === 'WEDDING' ? list([link(url('raspored-po-masi'), t('seatingGuide.link')), link(url('save-the-date'), t('saveTheDate.band.button'))]) : '',
          ...(questions.length ? [heading2(t('designs.questionsTitle')), faqHtml(questions)] : []),
        ].filter(Boolean).join('\n'),
      ),
    })
  }

  for (const design of data.designs) {
    // The same words as the running app's `designSeoText`.
    const name = nameOf(design)
    const about = t(`onboarding.invitations.card.designs.${design.id}`)
    const title = t(`seo.designDemo.${design.kind}.title`, { design: name })
    const description = [about, t(`seo.designDemo.${design.kind}.description`, { design: name })].filter(Boolean).join(' ')
    const hasPage = data.categoryPages.includes(design.category)
    const path = `invitations/${design.id}`
    const pkg = cheapestOf(packages[design.category], design.category, { premium: design.premium })
    const looks = (design.looks || []).map((look) => t(`designs.styles.${look}`)).filter(Boolean)
    const similar = similarDesigns(design, data.designs)
    const facts = [
      `<img src="${escapeHtml(`${baseUrl}/thumbnails/${design.id}.webp`)}" alt="${escapeHtml([name, about].filter(Boolean).join(': '))}">`,
      looks.length ? paragraph(t('designs.styleLine', { styles: looks.join(', ') })) : '',
      pkg ? paragraph(t('designs.designPrice', { price: priceText(pkg, lang), plan: packageName(pkg, lang) })) : '',
      similar.length ? `${heading2(t('designs.similar'))}\n${list(similar.map((other) => link(url(`invitations/${other.id}`), nameOf(other))))}` : '',
    ].filter(Boolean).join('\n')
    const back = hasPage
      ? link(url(`designs/${data.categorySlug(design.category)}`), t(`designs.byCategory.${design.category}.title`))
      : link(url('designs'), t('designs.title'))
    pages.push({
      segments: [lang, 'invitations', design.id],
      seo: seoOf(path, title, description, crumbs(
        ...(hasPage ? [[t(`seo.designsCategory.${design.category}.title`), `designs/${data.categorySlug(design.category)}`]] : []),
        [title, path],
      ), designOfferSchema({ pkg, title, url: url(path), baseUrl, locale: lang }), { design: design.id }),
      body: bodyOf(title, description, `${facts}\n${list([back, hasPage ? link(url(comparePath(design.category)), t(`designs.byCategory.${design.category}.compare`)) : link(url('packages'), t('designs.comparePlans')), create])}`),
    })
  }

  return pages
}

function bodyOf(heading, lead, extra = '') {
  return [`<h1>${escapeHtml(heading)}</h1>`, lead ? `<p>${escapeHtml(lead)}</p>` : '', extra].filter(Boolean).join('\n')
}

/**
 * Puts a page's text into the shell for readers that run no JavaScript, and
 * sets the document's language.
 *
 * <p>Inside `<noscript>`: a browser that runs the app never draws it, so there
 * is no flash of unstyled text before the app mounts, while a crawler that only
 * reads the HTML gets the heading, the description and the links.
 */
export function withBody(html, lang, body) {
  const marker = '<div id="app"></div>'
  if (!html.includes(marker)) throw new Error('the shell has no <div id="app"></div>')
  return html
    .replace(/<html lang="[^"]*">/, `<html lang="${lang}">`)
    .replace(marker, `${marker}\n<noscript>\n<main>\n${body}\n</main>\n</noscript>`)
}

/** The price range search engines read, from the packages on sale; as typed in index.html when they were not read. */
export function withPriceRange(html, packages = {}) {
  const prices = Object.values(packages).flat().map((pkg) => Number(pkg.currentPrice ?? pkg.price)).filter((price) => price > 0)
  if (!prices.length) return html
  return html
    .replace(/("lowPrice": ")[^"]*"/, `$1${Math.min(...prices)}"`)
    .replace(/("highPrice": ")[^"]*"/, `$1${Math.max(...prices)}"`)
}

const DESIGN_PAGE = 'UnifiedWeddingInvitation'

/** First address part of the router's SITE_PAGES; the home page has none. */
export const PUBLIC_TEXTS = new Set([undefined, 'packages', 'pricing', 'qr-galerija', 'raspored-po-masi', 'za-agencii', 'faq', 'about', 'terms', 'privacy', 'contact', 'designs'])

/** What a page cannot draw without, as the build's manifest names it: its texts, and for a design the page. */
export function firstParts(lang, segments) {
  const design = segments[1] === 'invitations' && segments[2]
  if (design) return [`virtual:guest-texts/${lang}`, DESIGN_PAGE]
  return [PUBLIC_TEXTS.has(segments[1]) ? `virtual:site-texts/${lang}` : `src/i18n/locales/${lang}.json`]
}

/** Asked for with the page and not once the app has run: a slow phone waits for one round trip less. */
export function withPreloads(html, files, picture) {
  const image = picture ? `    <link rel="preload" as="image" href="${picture}" fetchpriority="high">\n` : ''
  return html.replace('</head>', `${files.map((file) => `    <link rel="modulepreload" crossorigin href="/${file}">\n`).join('')}${image}</head>`)
}

/** The picture a page opens with: the first example of the home page (HomeHero.vue). */
export const firstPicture = (segments) => (segments.length === 1 ? `/thumbnails/${HOME_EXAMPLES[0].design}.webp` : null)
