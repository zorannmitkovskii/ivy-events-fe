import { existsSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import { DIRECTORY_STATES, STATIC_PAGES, firstParts, firstPicture, pagesFor, translator, withBody, withPreloads, withPriceRange } from '../../scripts/prerender-pages.mjs'
import { renderHtml } from '../../scripts/prerender-shared.mjs'
import { CATEGORY_PAGES, categorySlug, designSeoKind } from '@/utils/designSeo'
import { similarDesigns } from '@/utils/similarDesigns'
import { exampleResult } from '@/utils/seatingExample'
import { stylesOf } from '@/config/designStyles'
import { categoryLabelKey } from '@/helper/CategoryMapping.helper.js'
import { DESIGN_PRESETS } from '@/config/designPresets/index.js'
import mk from '@/i18n/locales/mk.json'
import en from '@/i18n/locales/en.json'
import sq from '@/i18n/locales/sq.json'

/**
 * The HTML a crawler that runs no JavaScript gets (Bing, AI assistants, link
 * previews). Every address used to answer with the same empty shell.
 */

const messages = { mk, en, sq }
const BASE = 'https://ivyevents.mk'
const designs = Object.values(DESIGN_PRESETS).map((preset) => ({
  id: preset.id, name: preset.name, kind: designSeoKind(preset.id), category: preset.category || 'WEDDING', styles: stylesOf(preset.id),
}))
const data = { designs, categoryPages: CATEGORY_PAGES, categorySlug, categoryLabelKey, extraFaqs: {} }
const SHELL = `<!DOCTYPE html>
<html lang="mk">
<head>
    <title>Ivy Events</title>
    <meta name="description" content="Plan your perfect event">
    <meta property="og:title" content="Ivy Events">
</head>
<body>
<div id="app"></div>
</body>
</html>`

const page = (lang, ...segments) =>
  pagesFor(lang, messages, data, BASE).find((p) => p.segments.join('/') === [lang, ...segments].join('/'))

/** Without the ready-made versions of /vendors, which are not addresses. */
const ownPages = (lang) => pagesFor(lang, messages, data, BASE).filter((p) => p.segments[0] !== '_directory')

describe('the pages written at build time', () => {
  it('covers every static page, category and design in each language', () => {
    for (const lang of ['mk', 'en', 'sq']) {
      const pages = ownPages(lang)
      expect(pages).toHaveLength(STATIC_PAGES.length + CATEGORY_PAGES.length + designs.length)
      expect(new Set(pages.map((p) => p.segments.join('/'))).size).toBe(pages.length)
    }
  })

  it('gives every page its own title and a description, never a raw key', () => {
    for (const lang of ['mk', 'en', 'sq']) {
      const pages = ownPages(lang)
      for (const p of pages) {
        expect(p.seo.title, p.segments.join('/')).toMatch(/ \| Ivy Events$/)
        expect(p.seo.title).not.toMatch(/\{|seo\./)
        expect(p.seo.description).toBeTruthy()
        expect(p.body).toContain('<h1>')
      }
      expect(new Set(pages.map((p) => p.seo.title)).size).toBe(pages.length)
    }
  })

  it('says the same as the running app for a design and a category', () => {
    expect(page('mk', 'invitations', 'ohrid').seo.title).toBe('Охрид: дигитална покана за свадба | Ivy Events')
    expect(page('mk', 'designs', 'wedding').seo.title).toBe(`${mk.seo.designsCategory.WEDDING.title} | Ivy Events`)
    expect(page('mk', 'designs', 'wedding').body).toContain(`<h1>${mk.designs.byCategory.WEDDING.title}</h1>`)
  })

  it('points the canonical and the languages at the page itself', () => {
    const p = page('sq', 'designs', 'birthday')
    expect(p.seo.canonicalUrl).toBe('https://ivyevents.mk/sq/designs/birthday')
    expect(p.seo.alternates.map((a) => `${a.locale} ${a.url}`)).toEqual([
      'mk https://ivyevents.mk/mk/designs/birthday',
      'en https://ivyevents.mk/en/designs/birthday',
      'sq https://ivyevents.mk/sq/designs/birthday',
      'x-default https://ivyevents.mk/mk/designs/birthday',
    ])
    expect(page('mk').seo.canonicalUrl).toBe('https://ivyevents.mk/mk')
  })

  it('lists a category\'s designs as links, and only its own', () => {
    const body = page('mk', 'designs', 'prom').body
    const prom = designs.filter((d) => d.category === 'PROM')
    expect(prom.length).toBeGreaterThan(0)
    for (const design of prom) expect(body).toContain(`https://ivyevents.mk/mk/invitations/${design.id}"`)
    expect(body).not.toContain('/invitations/ohrid"')
  })

  it('carries the questions and answers as text and as FAQ data', () => {
    const faq = page('mk', 'faq')
    expect(faq.seo.structuredData['@type']).toBe('FAQPage')
    // Without prices only the one that names no sum joins the built-in questions.
    expect(faq.seo.structuredData.mainEntity).toHaveLength(mk.faqPageFaqs.length + 1)
    expect(faq.body).toContain(`<h3 id="${mk.faqPageFaqs[0].id}">${mk.faqPageFaqs[0].question}</h3>`)
    // The three the page shows; the others are on the page of questions (R30-06).
    expect(page('mk').seo.structuredData.mainEntity).toHaveLength(3)
  })

  it('adds the questions an admin wrote when the API gave them', () => {
    const withAdmin = { ...data, extraFaqs: { mk: [{ question: 'Ново прашање?', answer: 'Одговор.' }, { question: 'Без одговор' }] } }
    const faq = pagesFor('mk', messages, withAdmin, BASE).find((p) => p.segments.join('/') === 'mk/faq')
    expect(faq.body).toContain('<h3>Ново прашање?</h3>')
    expect(faq.body).not.toContain('Без одговор')
  })
})

describe('Save the Date without JavaScript (R30-13)', () => {
  it('says how many are free, until when, and that the link stays the same, in the words of the form', () => {
    for (const [lang, texts] of Object.entries(messages)) {
      const { body } = page(lang, 'save-the-date')
      for (const key of ['same', 'sameWhen', 'free']) expect(body).toContain(texts.saveTheDate[key])
      expect(texts.saveTheDate.free).toMatch(/3.*30/)
      const { answer } = texts.faqPageFaqs.find((item) => item.id === 'save-the-date')
      expect(answer).toContain(texts.saveTheDate.same)
      expect(answer).toContain(texts.saveTheDate.free)
      expect(page(lang, 'designs', 'wedding').body).toContain(`/${lang}/save-the-date`)
    }
  })
})

describe('the prices in the pages', () => {
  const pkg = (packageCategory, packageType, name, price, gb, accessMonths) => ({
    packageCategory, packageType, name, price, currency: 'MKD', features: [], gallery: gb ? { storageBytes: gb * 1024 ** 3, uploadDays: 30, accessMonths } : null,
  })
  const party = (category, names) => [790, 1490, 3490].map((price, i) =>
    pkg(category, ['INV_BASIC', 'INV_PRO', 'INV_PREMIUM'][i], names[i], price, ...(i === 2 ? [5, 24] : [])))
  const PARTY = ['Покана', 'Прослава', 'Спомени']
  const priced = {
    ...data,
    packages: {
      WEDDING: [pkg('WEDDING', 'INV_PRO', 'PRO', 4999), pkg('WEDDING', 'INV_BASIC', 'BASIC', 2999), pkg('WEDDING', 'INV_PREMIUM', 'PREMIUM', 8999, 5, 24), pkg('WEDDING', 'INV_PRO', 'NO PRICE', 0)],
      BIRTHDAY: party('BIRTHDAY', PARTY), PROM: party('PROM', PARTY), GRADUATION: party('GRADUATION', PARTY),
      CORPORATE: party('CORPORATE', ['Покана', 'Настан', 'Комплет']),
      GALLERY: [pkg('GALLERY', 'GALLERY_BASIC', 'BASIC', 2000, 3, 12), pkg('GALLERY', 'GALLERY_PREMIUM', 'PREMIUM', 3000, 5, 24)],
    },
  }
  const pages = pagesFor('mk', messages, priced, BASE)
  const body = (path) => pages.find((p) => p.segments.join('/') === path).body
  const rows = (html) => [...html.split('</table>')[0].matchAll(/<tr>(.*?)<\/tr>/g)].map(([, row]) => [...row.matchAll(/<td>(.*?)<\/td>/g)].map(([, cell]) => cell)).filter((row) => row.length)

  it('answers first on the two pages people land on, from the same prices (WEB-03)', () => {
    expect(body('mk/qr-galerija')).toMatch(/Самостојната QR галерија чини 2\.000.{0,10} за 3 GB или 3\.000.{0,10} за 5 GB\. Може да ја купите и без покана\./)
    expect(body('mk/qr-galerija')).toContain(mk.qrGallery.example)
    expect(body('mk/qr-galerija')).not.toMatch(/\{\w+\}/)
  })

  it('lists every package with its sum and its gallery, and never a price of 0', () => {
    const all = rows(body('mk/packages')).map(([occasion, plan, , , photos]) => [occasion, plan, photos])
    // The fourth wedding package here has no price.
    expect(all).toHaveLength(3 + 4 * 3 + 2)
    expect(all.filter(([occasion]) => ['Свадби', 'Матура', 'Самостојна галерија'].includes(occasion))).toEqual([
      ['Свадби', 'Basic', expect.stringContaining('се додава, од 2')],
      ['Свадби', 'Pro', expect.stringContaining('се додава, од 2')],
      ['Свадби', 'Premium', 'да, 5 GB, 24 месеци од уплатата'],
      ['Матура', 'Покана', 'не'],
      ['Матура', 'Прослава', 'не'],
      ['Матура', 'Спомени', 'да, 5 GB, 24 месеци од уплатата'],
      ['Самостојна галерија', 'Basic', 'да, 3 GB, 12 месеци од уплатата'],
      ['Самостојна галерија', 'Premium', 'да, 5 GB, 24 месеци од уплатата'],
    ])
    expect(rows(body('mk/packages')).every(([, , price]) => /[1-9]/.test(price))).toBe(true)
    expect(rows(body('mk/qr-galerija')).map((row) => row[2])).toEqual(['3 GB', '5 GB'])
    expect(body('mk/qr-galerija')).toMatch(/За дополнителни 1\.000[^<]* добивате уште 2 GB за слики и видеа и уште 12 месеци пристап/)
  })

  it('answers what an invitation costs with the sums of the packages', () => {
    const find = (path) => pages.find((p) => p.segments.join('/') === path).seo.structuredData.mainEntity
    expect(find('mk')).toHaveLength(3)
    expect(find('mk/faq')).toHaveLength(mk.faqPageFaqs.length + mk.faqPageFeatures.length + mk.faqPagePrices.length + 1)
    const answers = Object.fromEntries(find('mk/faq').map((item) => [item.name, item.acceptedAnswer.text]))
    expect(answers['Колку чини дигитална покана?']).toMatch(/чини од 790.*од 2\.999.*за свадба/)
    expect(answers['Кој пакет вклучува распоред на маси?']).toMatch(/Прослава за 1\.490.*Настан за 1\.490.*Pro за 4\.999/)
    expect(answers['Дали галеријата е вклучена во поканата?']).toMatch(/Спомени за 3\.490.*Комплет за 3\.490.*Premium за 8\.999.*од 2\.000/)
  })

  it('says what each function of the packages does, with the package and its price', () => {
    for (const { id, question, links } of mk.faqPageFeatures) {
      expect(body('mk/faq')).toContain(`<h3 id="${id}">${question}</h3>`)
      for (const { path, text } of links) expect(body('mk/faq')).toContain(`href="${BASE}/mk/${path}">${text}</a>`)
    }
    expect(body('mk/faq')).toMatch(/Може ли да увезам гости од Excel\?<\/h3>\n<p>[^<]*Pro за 4\.999[^<]*Прослава за 1\.490[^<]*Настан за 1\.490/)
    expect(body('mk/faq')).toMatch(/Spotify интеграцијата\?<\/h3>\n<p>[^<]*Premium за 8\.999/)
  })

  it('offers the same packages for the same sums to people and to search engines, in each language', () => {
    for (const lang of ['mk', 'en', 'sq']) {
      const { seo, body: html } = pagesFor(lang, messages, priced, BASE).find((p) => p.segments.join('/') === `${lang}/packages`)
      const offers = seo.structuredData.itemListElement
      const digits = (text) => text.replace(/\D/g, '')
      expect(offers.map(({ price }) => price)).toEqual(rows(html).map(([, , price]) => digits(price)))
      expect(offers).toHaveLength(17)
      expect(renderHtml('<html><head></head></html>', seo, { ogType: 'website' })).toContain('"OfferCatalog"')
    }
  })

  it('adds up what a wedding with a gallery costs', () => {
    const table = body('mk/packages').split('Колку ќе ве чини поканата со галерија?')[1]
    expect(rows(table).map(([what, sum]) => [what, sum.replace(/\D/g, '')])).toEqual([
      ['Basic + 3 GB', '4999'], ['Basic + 5 GB', '5999'], ['Pro + 3 GB', '6999'], ['Pro + 5 GB', '7999'], ['Premium со вклучени 5 GB', '8999'],
    ])
    expect(table).toMatch(/За уште 1\.000[^<]*над Pro со галерија од 5 GB, со Premium/)
  })

  it('says what the largest package saves and what the way up to it costs, apart', () => {
    for (const path of ['mk/faq', 'mk/packages']) {
      expect(body(path), path).toMatch(/Зошто заштедувам 1\.000[^<]*„Спомени“\?<\/h3>\n<p>[^<]*3\.490[^<]*4\.490[^<]*1\.490[^<]*3\.000/)
      expect(body(path), path).toMatch(/Колку доплаќам ако веќе имам „Прослава“\?<\/h3>\n<p>[^<]*уште 2\.000[^<]*1\.490[^<]*3\.490/)
    }
  })

  it('answers what an occasion costs', () => {
    expect(body('mk/designs/wedding')).toContain('<h3>Колку чини дигитална покана за свадба?</h3>')
    expect(body('mk/designs/wedding')).not.toMatch(/\{\w+\}/)
  })

  it('adds a wedding invitation and a gallery up in three places, and names the package with one', () => {
    for (const path of ['mk/faq', 'mk/designs/wedding', 'mk/qr-galerija']) {
      expect(body(path), path).toMatch(/Колку чини свадбена покана со QR галерија\?<\/h3>\n<p>[^<]*4\.999[^<]*2\.999[^<]*2\.000[^<]*Premium за 8\.999/)
    }
    expect(body('mk/designs/prom')).not.toContain('QR галерија?')
    expect(body('mk/designs/wedding')).toContain('/mk/packages?category=wedding">Спореди свадбени пакети</a>')
  })

  it('writes the pages without prices when the API gave none', () => {
    expect(page('mk', 'packages').body).not.toContain('<table>')
    expect(page('mk', 'designs', 'wedding').body).not.toContain('Колку чини')
    for (const lang of ['mk', 'en', 'sq']) {
      for (const p of pagesFor(lang, messages, data, BASE)) expect(p.body, p.segments.join('/')).not.toMatch(/\{\w+\}|undefined|null/)
    }
  })
})

describe('a design among the others', () => {
  it('has its own description in each language', () => {
    for (const lang of ['mk', 'en', 'sq']) {
      const texts = pagesFor(lang, messages, data, BASE).filter((p) => p.segments[1] === 'invitations').map((p) => p.seo.description)
      expect(new Set(texts).size).toBe(designs.length)
    }
  })

  it('leads to designs of the same occasion and style, never to itself', () => {
    const gate = designs.find((design) => design.id === 'garden-gate')
    const similar = similarDesigns(gate, designs)
    expect(similar).toHaveLength(6)
    for (const other of similar) {
      expect(other.id).not.toBe('garden-gate')
      expect(other.category).toBe('WEDDING')
    }
    const { body } = page('mk', 'invitations', 'garden-gate')
    expect(body).toContain('alt="Градинска порта: ')
    for (const other of similar) expect(body).toContain(`/mk/invitations/${other.id}"`)
  })

  it('stands under its occasion in the path a search engine shows', () => {
    const steps = page('mk', 'invitations', 'garden-gate').seo.structuredData.itemListElement
    expect(steps.map((step) => step.item)).toEqual([
      'https://ivyevents.mk/mk', 'https://ivyevents.mk/mk/designs/wedding', 'https://ivyevents.mk/mk/invitations/garden-gate',
    ])
  })
})

it('the older price address names the packages page as its own', () => {
  expect(page('en', 'pricing').seo.canonicalUrl).toBe('https://ivyevents.mk/en/packages')
})

describe('the file itself', () => {
  it('replaces the shell\'s title and description, sets the language and adds the text', () => {
    const p = page('sq', 'designs', 'wedding')
    const html = withBody(renderHtml(SHELL, p.seo, { ogType: 'website' }), 'sq', p.body)
    expect(html.match(/<title>/g)).toHaveLength(1)
    expect(html).not.toContain('Plan your perfect event')
    expect(html).toContain('<html lang="sq">')
    expect(html).toContain('<div id="app"></div>\n<noscript>')
    expect(html).toContain(`<h1>${sq.designs.byCategory.WEDDING.title}</h1>`)
  })

  it('escapes what it writes', () => {
    const html = withBody(SHELL, 'mk', pagesFor('mk', messages, {
      ...data, designs: [{ id: 'x', name: '<b>"Rock" & Roll</b>', kind: 'wedding', category: 'WEDDING' }],
    }, BASE).find((p) => p.segments[2] === 'x').body)
    expect(html).toContain('&lt;b&gt;&quot;Rock&quot; &amp; Roll&lt;/b&gt;')
    expect(html).not.toContain('<b>')
  })

  it('refuses a shell it cannot put the text into', () => {
    expect(() => withBody('<html lang="mk"><body></body></html>', 'mk', '<h1>x</h1>')).toThrow()
  })

  it('falls back to English for a missing message', () => {
    const t = translator({ mk: {}, en: { a: { b: 'Hello {name}' } } }, 'mk')
    expect(t('a.b', { name: 'Ana' })).toBe('Hello Ana')
    expect(t('a.missing')).toBeNull()
  })
})

describe('the price range in the structured data', () => {
  const shell = '{ "lowPrice": "1", "highPrice": "2" }'
  it('comes from the packages on sale, and stays as typed when they were not read', () => {
    const packages = { PROM: [{ price: 990, currentPrice: 790 }, { price: 3490 }], WEDDING: [{ currentPrice: 8999 }] }
    expect(withPriceRange(shell, packages)).toBe('{ "lowPrice": "790", "highPrice": "8999" }')
    expect(withPriceRange(shell, {})).toBe(shell)
  })
})

describe('what a page asks for first', () => {
  it('its own language, and for a design its page and the few texts it shows', () => {
    expect(firstParts('sq', ['sq', 'packages'])).toEqual(['virtual:site-texts/sq'])
    expect(firstParts('sq', ['sq'])).toEqual(['virtual:site-texts/sq'])
    expect(firstParts('sq', ['sq', 'blog'])).toEqual(['src/i18n/locales/sq.json'])
    expect(firstParts('mk', ['mk', 'invitations', 'garden-gate'])).toEqual(['virtual:guest-texts/mk', 'UnifiedWeddingInvitation'])
    expect(withPreloads('<head></head>', ['assets/mk-1.js'])).toContain('<link rel="modulepreload" crossorigin href="/assets/mk-1.js">')
    expect(withPreloads('<head></head>', [])).toBe('<head></head>')
    expect(withPreloads('<head></head>', [], firstPicture(['mk']))).toContain('as="image" href="/thumbnails/elegant-chateau.webp"')
    expect(firstPicture(['mk', 'faq'])).toBeNull()
  })
})

describe('the price of one design', () => {
  const pkg = (packageType, price) => ({ packageType, packageCategory: 'WEDDING', price, currentPrice: price, currency: 'MKD', name: packageType, nameI18n: { mk: packageType }, features: [] })
  const priced = pagesFor('mk', messages, { ...data, packages: { WEDDING: [pkg('INV_BASIC', 2999), pkg('INV_PRO', 4999)] } }, BASE)
    .find((p) => p.segments[2] === 'garden-gate')

  it('is one offer, the sum the page says, and never an event', () => {
    expect(priced.seo.offer).toMatchObject({ '@type': 'Offer', price: '2999', priceCurrency: 'MKD', url: `${BASE}/mk/invitations/garden-gate` })
    expect(priced.body).toContain('2.999')
    const html = renderHtml(SHELL, priced.seo, { ogType: 'website' })
    expect(html.match(/"@type":"Offer"/g)).toHaveLength(1)
    expect(html).toContain(`data-ivy-page="${BASE}/mk/invitations/garden-gate"`)
    expect(html).not.toContain('"@type":"Event"')
  })

  it('is left out when no price was read', () => {
    expect(page('mk', 'invitations', 'garden-gate').seo.offer).toBeFalsy()
  })
})

it('the blog has its three guides for a reader without JavaScript, in each language', () => {
  for (const lang of ['mk', 'en', 'sq']) {
    const { body } = pagesFor(lang, { mk, en, sq }, data, BASE).find((p) => p.segments.join('/') === `${lang}/blog`)
    for (const path of ['raspored-po-masi', 'qr-galerija', 'save-the-date']) expect(body).toContain(`href="${BASE}/${lang}/${path}"`)
    expect(body.match(/<h2>/g)).toHaveLength(3)
  }
})

it('the seating guide has its table, its five steps and its author, and the weddings lead to it', () => {
  for (const lang of ['mk', 'en', 'sq']) {
    const { seatingGuide } = messages[lang]
    const guide = page(lang, 'raspored-po-masi').body
    expect(seatingGuide.steps).toHaveLength(5)
    // R30-17: the numbers a reader checks, the pictures, and the way there from "About".
    const { example, result } = seatingGuide
    expect(exampleResult(example.rows, '-').map(({ before, after }) => [before, after])).toEqual([[3, 3], [2, 3], [1, 0]])
    expect(guide).toContain(`<td>${result.all}</td><td>6</td><td>6</td>`)
    expect(guide).toContain(example.tag)
    for (const moment of ['before', 'after']) {
      expect(guide).toContain(`/guides/${lang}/seating-${moment}.webp`)
      expect(existsSync(resolve(`public/guides/${lang}/seating-${moment}.webp`))).toBe(true)
    }
    expect(page(lang, 'about').body).toContain(`/${lang}/raspored-po-masi#guide-example`)
    for (const text of [seatingGuide.byline, seatingGuide.codes.title, ...seatingGuide.steps.map((step) => step.title)]) expect(guide).toContain(text)
    expect(guide.match(/<tr>/g)).toHaveLength(7 + 5)
    expect(page(lang, 'designs', 'wedding').body).toContain(`${BASE}/${lang}/raspored-po-masi`)
    expect(page(lang, 'designs', 'birthday').body).not.toContain('raspored-po-masi')
  }
})

describe('the vendor directory before the app runs (NEW-02)', () => {
  const html = (lang, ...segments) => {
    const found = pagesFor(lang, messages, data, BASE).find((p) => p.segments.join('/') === segments.join('/'))
    return withBody(renderHtml(SHELL, found.seo, { ogType: 'website' }), lang, found.body)
  }
  for (const lang of ['mk', 'en', 'sq']) {
    it(`says in ${lang} what the page shows, and is a search result only when open`, () => {
      const { directory } = messages[lang]
      const own = `<link rel="canonical" href="${BASE}/${lang}/vendors">`
      for (const [state, lead] of [['invite', directory.vendorsLead], ['empty', directory.emptyLead], ['closed', directory.closedLead]]) {
        const page = html(lang, '_directory', state, lang)
        expect(page).toContain('<meta name="robots" content="noindex, follow">')
        expect(page).toContain(`<meta name="description" content="${lead}">`)
        expect(page).toContain(`<h1>${directory.vendorsHeading}</h1>`)
        expect(page).toContain(own)
      }
      const open = html(lang, '_directory', 'open', lang)
      expect(open).not.toContain('noindex')
      expect(open).toContain(messages[lang].seo.VendorDirectory.description)
      expect(open).toContain(`<h1>${directory.heading}</h1>`)
      expect(html(lang, lang, 'vendors')).toBe(html(lang, '_directory', 'invite', lang))
    })
  }
  it('has a page for every state the container can find', () => {
    expect(Object.keys(DIRECTORY_STATES)).toEqual(['open', 'invite', 'empty', 'closed'])
  })
})
