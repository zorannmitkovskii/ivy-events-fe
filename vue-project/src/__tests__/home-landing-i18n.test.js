import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { HOME_EXAMPLES } from '@/config/homeExamples'
import { DESIGN_PRESETS } from '@/config/designPresets/index.js'

/**
 * Every message the landing page asks for, in all three languages. The keys
 * are read out of the components; what an interpolated part can be is listed
 * in EXPANSIONS.
 */
const COMPONENTS = ['HomeHero', 'HomeExamples', 'GuestDemo', 'OrganiserTools', 'HowItWorks', 'HomePrices', 'ChosenPlan']
  .map((name) => `src/components/landingPage/${name}.vue`)
  .concat(['src/pages/HomePage.vue', 'src/components/header/Header.vue'])

const EXPANSIONS = {
  'item.category': HOME_EXAMPLES.map((item) => item.category),
  choice: ['yes', 'withGuest', 'no'],
  'guest.key': ['airport', 'withChild', 'watchingOnline'],
  'guest.status': ['CONFIRMED', 'INVITED', 'DECLINED'],
  step: ['chooseDesign', 'addDetails', 'shareLink'],
  tab: ['guests', 'tables', 'budget', 'gallery'],
  'table.label': ['one', 'two', 'three'],
  'table.group': ['family', 'friends', 'colleagues'],
  'line.row': ['venue', 'photographer', 'music', 'decor'],
  'line.state': ['deposit', 'agreed', 'awaitingQuote', 'open'],
}

const LOCALES = ['mk', 'en', 'sq'].map((code) => [
  code,
  JSON.parse(readFileSync(resolve(process.cwd(), `src/i18n/locales/${code}.json`), 'utf8')),
])
const read = (path) => readFileSync(resolve(process.cwd(), path), 'utf8')
const lookup = (messages, key) => key.split('.').reduce((node, part) => (node == null ? node : node[part]), messages)

function keysIn(source) {
  const keys = [...source.matchAll(/\bt\(\s*'([^']+)'/g)].map((m) => m[1])
  for (const [, template] of source.matchAll(/\$t\(\s*`([^`]+)`/g)) {
    const slot = Object.keys(EXPANSIONS).find((name) => template.includes('${' + name + '}'))
    if (slot) EXPANSIONS[slot].forEach((value) => keys.push(template.replace('${' + slot + '}', value)))
    else if (!template.includes('${')) keys.push(template)
  }
  return keys
}

describe('the landing page’s messages', () => {
  for (const path of COMPONENTS) {
    it(`${path.split('/').pop()} asks for keys that exist`, () => {
      const missing = []
      for (const key of keysIn(read(path))) {
        for (const [code, messages] of LOCALES) {
          if (typeof lookup(messages, key) !== 'string') missing.push(`${code}: ${key}`)
        }
      }
      expect(missing).toEqual([])
    })
  }

  it('says nothing technical and claims no numbers we did not measure', () => {
    for (const [, messages] of LOCALES) {
      const text = JSON.stringify([messages.home.hero, messages.home.demo, messages.home.examples, messages.home.prices])
      expect(text).not.toMatch(/public\/|\.mp4|100 ?%|50 ?%/)
    }
  })

  it('keeps markup out of the messages', () => {
    const withMarkup = []
    for (const [code, messages] of LOCALES) {
      const walk = (node, path) => {
        for (const [key, value] of Object.entries(node)) {
          const here = path ? `${path}.${key}` : key
          if (value && typeof value === 'object') walk(value, here)
          else if (typeof value === 'string' && /<[a-z/]/i.test(value)) withMarkup.push(`${code}: ${here}`)
        }
      }
      walk(messages.home, 'home')
    }
    expect(withMarkup).toEqual([])
  })
})

describe('the examples on the landing page', () => {
  it('are designs of the occasion they stand for, one for each', () => {
    expect(new Set(HOME_EXAMPLES.map((item) => item.category)).size).toBe(HOME_EXAMPLES.length)
    for (const { category, design } of HOME_EXAMPLES) expect(DESIGN_PRESETS[design]?.category || 'WEDDING', design).toBe(category)
  })
})
