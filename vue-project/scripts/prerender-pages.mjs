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

export const SITE_NAME = 'Ivy Events'

/** Pages whose SEO copy is `seo.<key>` and whose address is `/<lang>/<path>`. */
export const STATIC_PAGES = [
  { path: '', seoKey: 'home' },
  { path: 'designs', seoKey: 'designs' },
  { path: 'packages', seoKey: 'packages' },
  { path: 'faq', seoKey: 'faq' },
  { path: 'about', seoKey: 'about' },
  { path: 'contact', seoKey: 'contact' },
  { path: 'blog', seoKey: 'Blog' },
  { path: 'vendors', seoKey: 'VendorDirectory' },
  { path: 'terms', seoKey: 'terms' },
  { path: 'privacy', seoKey: 'privacy' },
]

const at = (object, key) => key.split('.').reduce((value, part) => value?.[part], object)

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

function faqHtml(faqs) {
  return faqs.map((faq) => `<h3>${escapeHtml(faq.question)}</h3>\n<p>${escapeHtml(faq.answer)}</p>`).join('\n')
}

function faqSchema(faqs) {
  if (!faqs.length) return null
  return {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    mainEntity: faqs.map((faq) => ({
      '@type': 'Question',
      name: faq.question,
      acceptedAnswer: { '@type': 'Answer', text: faq.answer },
    })),
  }
}

const validFaqs = (items) => (Array.isArray(items) ? items : []).filter((faq) => faq?.question && faq?.answer)

/**
 * Every page to write for one language.
 *
 * @param data `{ designs: [{ id, name, kind, category }], categoryPages: ['WEDDING', …],
 *   categorySlug(category), extraFaqs: [{ question, answer }] }`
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
  const seoOf = (path, title, description, structuredData = null) => ({
    title: title ? `${title} | ${SITE_NAME}` : SITE_NAME,
    description: description ?? t('seo.default.description'),
    canonicalUrl: url(path),
    alternates: alternates(path),
    locale: lang,
    imageUrl: `${baseUrl}/og-image.jpg`,
    structuredData,
  })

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
      const faqs = validFaqs(messages[lang].homepageFaqs ?? messages.en.homepageFaqs)
      extra = `${list([...categoryLinks, link(url('packages'), t('seo.packages.title')), link(url('faq'), t('seo.faq.title'))])}\n${faqHtml(faqs)}`
      schema = faqSchema(faqs)
    } else if (page.seoKey === 'designs') {
      heading = t('designs.title')
      lead = t('designs.lead')
      extra = list(categoryLinks)
    } else if (page.seoKey === 'faq') {
      const faqs = [...validFaqs(messages[lang].faqPageFaqs ?? messages.en.faqPageFaqs), ...validFaqs(data.extraFaqs?.[lang])]
      heading = t('faq.heroTitle') ?? title
      lead = t('faq.heroLead') ?? description
      extra = faqHtml(faqs)
      schema = faqSchema(faqs)
    }

    pages.push({
      segments: [lang, ...page.path.split('/').filter(Boolean)],
      seo: seoOf(page.path, title, description, schema),
      body: bodyOf(heading, lead, extra),
    })
  }

  for (const category of data.categoryPages) {
    const path = `designs/${data.categorySlug(category)}`
    const designs = data.designs.filter((design) => design.category === category)
    pages.push({
      segments: [lang, 'designs', data.categorySlug(category)],
      seo: seoOf(path, t(`seo.designsCategory.${category}.title`), t(`seo.designsCategory.${category}.description`)),
      body: bodyOf(
        t(`designs.byCategory.${category}.title`),
        t(`designs.byCategory.${category}.lead`),
        list([...designs.map((design) => link(url(`invitations/${design.id}`), design.name)), create]),
      ),
    })
  }

  for (const design of data.designs) {
    const title = t(`seo.designDemo.${design.kind}.title`, { design: design.name })
    const description = t(`seo.designDemo.${design.kind}.description`, { design: design.name })
    const back = data.categoryPages.includes(design.category)
      ? link(url(`designs/${data.categorySlug(design.category)}`), t(`designs.byCategory.${design.category}.title`))
      : link(url('designs'), t('designs.title'))
    pages.push({
      segments: [lang, 'invitations', design.id],
      seo: seoOf(`invitations/${design.id}`, title, description),
      body: bodyOf(title, description, list([back, create])),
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
