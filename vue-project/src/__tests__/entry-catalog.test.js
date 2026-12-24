import { beforeEach, describe, expect, it, vi } from 'vitest'
import { ENTRY_INTROS, ENTRY_TYPES, entryColours, normalizeEntry } from '@/config/entryCatalog.js'
import { ANIMATED_INTROS } from '@/animated'
import { DESIGN_PRESETS } from '@/config/designPresets/index.js'
import { checkContrast } from '@/composables/useBrandContrast'
import { entrySeen, rememberEntrySeen } from '@/utils/entrySeen'
import en from '@/i18n/locales/en.json'
import mk from '@/i18n/locales/mk.json'
import sq from '@/i18n/locales/sq.json'

// TD-07 §7.1: every opening saved before is drawn as the nearest one of today's.
const OLD = {
  envelope: ['envelop/blue-red-seal', 'envelop/white-blue-seal', 'envelop/white-gold-seal', 'envelop/red-blue-seal', 'envelop/blue-blue-seal',
    'heart/bloom', 'heart/pulse', 'wax/seal', 'wax/melt'],
  gallery: ['gallery/collage', 'gallery/polaroid'],
  doors: ['door/baroque-doors', 'door/rustic-doors', 'door/white-doors', 'door/french-doors'],
  curtain: ['door/red-curtain', 'door/red-curtain-dark'],
}

describe('normalizeEntry', () => {
  it('maps all 17 old openings', () => {
    expect(Object.values(OLD).flat()).toHaveLength(17)
    for (const [now, before] of Object.entries(OLD)) {
      for (const key of before) {
        const [type, design] = key.split('/')
        expect(normalizeEntry({ type, design }), key).toEqual({ type: now, design: '' })
      }
    }
  })

  it('keeps today\'s own and an animated design\'s intro; an unknown one is the envelope', () => {
    for (const type of ENTRY_TYPES) expect(normalizeEntry({ type })).toEqual({ type, design: '' })
    expect(normalizeEntry({ type: 'intro', design: 'bloom' })).toEqual({ type: 'intro', design: 'bloom' })
    expect(normalizeEntry({ type: 'constructor' }).type).toBe('envelope')
    expect(normalizeEntry().type).toBe('envelope')
  })
})

describe('the catalogue', () => {
  it('names an intro that exists, and has a name for each opening in mk, sq and en', () => {
    for (const id of Object.values(ENTRY_INTROS)) expect(ANIMATED_INTROS[id], id).toBeTruthy()
    for (const messages of [mk, sq, en]) {
      expect(Object.keys(messages.editSection.entries).sort()).toEqual([...ENTRY_TYPES].sort())
    }
  })

  it('every design opens with one of them (or its own intro)', () => {
    for (const p of Object.values(DESIGN_PRESETS)) expect([...ENTRY_TYPES, 'intro']).toContain(p.entryType)
  })
})

describe('entryColours', () => {
  it('names stay readable on doors and curtain with a pale accent', () => {
    for (const type of ['doors', 'curtain']) {
      const { accent } = entryColours({ palette: { accent: '#fde68a' } }, type)
      expect(checkContrast('#ffffff', accent).ratio).toBeGreaterThanOrEqual(7)
    }
    expect(entryColours({ palette: { accent: '#fde68a' } }, 'waves').accent).toBe('#fde68a')
  })

  it('a colour that is not plain hex is never handed to an intro', () => {
    const c = entryColours({ rootBg: 'linear-gradient(red, blue)', palette: { accent: 'rgba(0,0,0,.5)' }, cardStyle: { sectionBg: '#fff' } })
    for (const v of Object.values(c)) expect(v).toMatch(/^#([0-9a-f]{3}|[0-9a-f]{6})$/i)
  })
})

describe('entrySeen', () => {
  beforeEach(() => localStorage.clear())
  it('is per event, and refused storage only plays it again', () => {
    rememberEntrySeen('a')
    expect(entrySeen('a')).toBe(true)
    expect(entrySeen('b')).toBe(false)
    expect(entrySeen('')).toBe(false)
    const spy = vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => { throw new Error('refused') })
    expect(entrySeen('a')).toBe(false)
    spy.mockRestore()
  })
})
