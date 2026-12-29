import { describe, expect, it } from 'vitest'
import { DESIGN_PRESETS } from '@/config/designPresets/index.js'
import { exampleText } from '@/config/designPresets/exampleTexts.js'

/** A design's example is written in Macedonian and shown in the page's language. */
const OWN_DESIGNS = ['coastal-breeze', 'editorial', 'elegant-chateau', 'modern-collage', 'parisian-wedding', 'persian-wedding']

describe('the example texts', () => {
  it.each(OWN_DESIGNS)('%s has every example in Albanian and English', (design) => {
    const { defaultItems, legacyDefaultItems } = DESIGN_PRESETS[design]
    const texts = [defaultItems, legacyDefaultItems]
      .flatMap((items) => [...(items?.agenda || []), ...(items?.ourStory || [])])
      .map((item) => item.description)
      .filter(Boolean)
    expect(texts.length).toBeGreaterThan(5)
    for (const text of texts) {
      for (const lang of ['sq', 'en']) expect(exampleText(text, lang), `${lang}: ${text}`).not.toMatch(/[Ѐ-ӿ]/)
      expect(exampleText(text, 'mk')).toBe(text)
    }
  })

  it('leaves a text it does not know as it is', () => {
    expect(exampleText('Наша реченица', 'sq')).toBe('Наша реченица')
    expect(exampleText(undefined, 'sq')).toBe('')
  })
})
