// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest'
import { renderHtml } from '../../scripts/prerender-shared.mjs'
import { applySeo } from '@/composables/useDocumentSeo'

/** A page written at build time, then taken over by the running app: one of everything. */
const SHELL = '<html><head><title>x</title></head><body></body></html>'
const seo = (type) => ({
  title: 'A page', description: 'About it', canonicalUrl: 'https://ivyevents.mk/mk/a', locale: 'mk', tags: ['one'],
  alternates: ['mk', 'en', 'sq', 'x-default'].map((locale) => ({ locale, url: `https://ivyevents.mk/${locale}/a` })),
  structuredData: { '@context': 'https://schema.org', '@type': type },
})
const all = (selector) => document.head.querySelectorAll(selector)
const types = () => [...all('script[type="application/ld+json"]')].map((script) => JSON.parse(script.textContent)['@type'])
const load = (type) => {
  document.head.innerHTML = renderHtml(SHELL, seo(type), { ogType: 'website' }).match(/<head>([\s\S]*)<\/head>/)[1]
  applySeo(seo('BreadcrumbList'))
}

describe('the head after the app has started', () => {
  afterEach(() => { document.head.innerHTML = '' })

  it('names each language, tag and breadcrumb once', () => {
    load('BreadcrumbList')
    expect(all('link[hreflang]')).toHaveLength(4)
    expect(all('link[rel=canonical]')).toHaveLength(1)
    expect(all('meta[property="article:tag"]')).toHaveLength(1)
    expect(types()).toEqual(['BreadcrumbList'])
  })

  it('keeps the questions of a page beside its breadcrumbs', () => {
    load('FAQPage')
    expect(types()).toEqual(['FAQPage', 'BreadcrumbList'])
  })
})
