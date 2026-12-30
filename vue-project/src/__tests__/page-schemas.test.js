import { describe, it, expect, beforeEach } from 'vitest'
import { defineComponent, h, nextTick, ref } from 'vue'
import { mount, flushPromises } from '@vue/test-utils'
import { createI18n } from 'vue-i18n'
import { createMemoryHistory, createRouter } from 'vue-router'
import { useSeo } from '@/composables/useSeo'
import { usePageSchema } from '@/composables/usePageSchema'
import { designOfferSchema, faqSchema, offersSchema } from '@/utils/pageSchemas'
import { renderHtml } from '../../scripts/prerender-shared.mjs'

/** R30-06: a page says the same to search engines opened from a search and from another page. */

const BASE = 'https://ivyevents.mk'
const blocks = () => [...document.head.querySelectorAll('script[type="application/ld+json"]')].map((tag) => JSON.parse(tag.textContent))
const of = (type) => blocks().filter((block) => block['@type'] === type)
const GLOBAL = { '@context': 'https://schema.org', '@graph': [{ '@type': 'Organization' }, { '@type': 'WebSite' }] }

const questions = ref([])
const Questions = defineComponent({ setup: () => { usePageSchema('faq', (url) => faqSchema(questions.value, url)); return () => h('p') } })
const price = ref(null)
const Prices = defineComponent({ setup: () => { usePageSchema('offer', (url) => designOfferSchema({ pkg: price.value, title: 'Пакет', url, baseUrl: BASE, locale: 'mk' })); return () => h('p') } })

async function open(path) {
  const router = createRouter({ history: createMemoryHistory(), routes: [
    { path: '/:lang/faq', name: 'faq', component: Questions },
    { path: '/:lang/packages', name: 'packages', component: Prices },
    { path: '/:lang/pricing', name: 'pricing', component: Prices, meta: { canonical: 'packages' } },
    { path: '/:lang/about', name: 'about', component: { render: () => h('p') } },
  ] })
  const i18n = createI18n({ legacy: false, locale: 'mk', messages: { mk: {}, sq: {} }, missingWarn: false, fallbackWarn: false })
  router.afterEach((to) => { i18n.global.locale.value = to.params.lang })
  await router.push(path)
  const Site = defineComponent({ setup() { useSeo() }, template: '<router-view />' })
  const site = mount(Site, { global: { plugins: [router, i18n] } })
  await flushPromises()
  return { router, site, go: async (to) => { await router.push(to); await flushPromises() } }
}

beforeEach(() => {
  document.head.innerHTML = `<script type="application/ld+json">${JSON.stringify(GLOBAL)}</script>`
  questions.value = [{ question: 'Колку чини?', answer: 'Од 990 ден.' }]
  price.value = { price: 990, currency: 'MKD', name: 'Basic' }
})

describe('moving inside the site', () => {
  it('writes the page opened from another page, and nothing of the page before stays', async () => {
    const { go, site } = await open('/mk/about')
    expect(of('FAQPage')).toHaveLength(0)
    await go('/mk/faq')
    expect(of('FAQPage')).toHaveLength(1)
    expect(of('FAQPage')[0]).toMatchObject({ '@id': `${BASE}/mk/faq#faq`, mainEntity: [{ name: 'Колку чини?' }] })
    await go('/mk/packages')
    expect(of('FAQPage')).toHaveLength(0)
    expect(of('Offer')).toHaveLength(1)
    await go('/mk/faq')
    expect(of('Offer')).toHaveLength(0)
    expect(of('FAQPage')).toHaveLength(1)
    await go('/mk/about')
    expect([...of('FAQPage'), ...of('Offer')]).toEqual([])
    // What is true of the whole site is there all the time, once.
    expect(blocks().filter((block) => block['@graph'])).toEqual([GLOBAL])
    site.unmount()
  })

  it('follows the language, and a price that changes', async () => {
    const { go, site } = await open('/mk/packages')
    await go('/sq/packages')
    expect(of('Offer').map((offer) => offer.url)).toEqual([`${BASE}/sq/packages`])
    price.value = { ...price.value, price: 1290 }
    await nextTick()
    expect(of('Offer').map((offer) => offer.price)).toEqual(['1290'])
    site.unmount()
  })

  it('names the one address of two with the same prices', async () => {
    const { site } = await open('/mk/pricing')
    expect(of('Offer').map((offer) => offer.url)).toEqual([`${BASE}/mk/packages`])
    site.unmount()
  })
})

describe('the file a page is opened with', () => {
  const file = (data) => {
    const html = renderHtml('<html><head></head></html>', { title: 'x', canonicalUrl: `${BASE}/mk/faq`, structuredData: data }, { ogType: 'website' })
    document.head.insertAdjacentHTML('beforeend', html.match(/<script type="application\/ld\+json".*?<\/script>/s)[0])
  }

  it('is kept until the page knows its questions, then replaced, never doubled', async () => {
    file(faqSchema([{ question: 'Од фајлот', answer: 'Да.' }], `${BASE}/mk/faq`))
    questions.value = []
    const { site } = await open('/mk/faq')
    expect(of('FAQPage').map((page) => page.mainEntity[0].name)).toEqual(['Од фајлот'])
    questions.value = [{ question: 'Од страницата', answer: 'Да.' }]
    await nextTick()
    expect(of('FAQPage').map((page) => page.mainEntity[0].name)).toEqual(['Од страницата'])
    site.unmount()
  })
})

describe('the offers', () => {
  it('are the packages for sale with the sums of the price list', () => {
    const list = { WEDDING: [{ price: 1990, currentPrice: 1490, currency: 'MKD', nameI18n: { mk: 'Основен' }, packageType: 'INV_BASIC' }, { price: 0, packageType: 'INV_PRO' }] }
    const made = offersSchema({ categories: ['WEDDING', 'GALLERY'], packagesOf: (category) => list[category] || [], labelOf: () => 'Свадба', urlOf: (category) => `u?${category}`, url: 'u', t: () => null, locale: 'mk' })
    expect(made).toMatchObject({ '@id': 'u#offers', itemListElement: [{ '@type': 'Offer', price: '1490', priceCurrency: 'MKD', name: 'Свадба: Основен', url: 'u?WEDDING' }] })
    expect(made.itemListElement).toHaveLength(1)
  })
})
