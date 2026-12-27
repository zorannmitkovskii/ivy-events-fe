import { describe, it, expect } from 'vitest'
import { DESIGN_PRESETS } from '@/config/designPresets/index.js'
import { DESIGN_STYLES, stylesAmong, stylesOf } from '@/config/designStyles.js'
import { isAdultBirthday } from '@/animated/presets.js'
import mk from '@/i18n/locales/mk.json'
import en from '@/i18n/locales/en.json'
import sq from '@/i18n/locales/sq.json'

const ids = Object.keys(DESIGN_PRESETS)

describe('the catalogue’s words for a design', () => {
  it('every design has a style and a name in three languages', () => {
    for (const id of ids) {
      expect(stylesOf(id).length, id).toBeGreaterThan(0)
      for (const texts of [mk, en, sq]) {
        expect(texts.onboarding.invitations.card.names[id], id).toBeTruthy()
        expect(texts.onboarding.invitations.card.designs[id], id).toBeTruthy()
      }
    }
  })

  it('every style is known and has a text', () => {
    for (const id of ids) for (const style of stylesOf(id)) expect(DESIGN_STYLES, id).toContain(style)
    for (const texts of [mk, en, sq]) expect(Object.keys(texts.designs.styles).sort()).toEqual([...DESIGN_STYLES].sort())
  })

  it('a birthday is a child’s or a grown-up’s, never both', () => {
    for (const id of ids.filter((x) => DESIGN_PRESETS[x].category === 'BIRTHDAY')) {
      const styles = stylesOf(id)
      expect(styles.includes('adult'), id).toBe(isAdultBirthday(id))
      expect(styles.includes('kids'), id).toBe(!isAdultBirthday(id))
    }
  })

  it('offers only the styles some design has', () => {
    expect(stylesAmong(['kids-dinosaurs', 'unknown'])).toEqual(['kids', 'animals'])
  })

  it('two designs of one occasion do not share a Macedonian name', () => {
    const seen = {}
    for (const id of ids) {
      const key = `${DESIGN_PRESETS[id].category || 'WEDDING'} ${mk.onboarding.invitations.card.names[id]}`
      expect(seen[key], `${id} / ${seen[key]}`).toBeUndefined()
      seen[key] = id
    }
  })
})
