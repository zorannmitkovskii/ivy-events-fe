import { describe, it, expect } from 'vitest'
import { ANIMATED_DESIGNS } from '@/animated/catalog.js'
import { demoNamesOf } from '@/animated/demoNames.js'
import { DESIGN_PRESETS } from '@/config/designPresets/index.js'

const names = demoNamesOf(ANIMATED_DESIGNS)
const kindOf = (id) => `${ANIMATED_DESIGNS[id].category || 'WEDDING'} ${ANIMATED_DESIGNS[id].group || ''}`

describe('the names on the designs\' examples', () => {
  it('no two designs of a kind share them', () => {
    const seen = Object.entries(names).map(([id, n]) => `${kindOf(id)} ${n.brideName} & ${n.groomName}`)
    expect(new Set(seen).size).toBe(seen.length)
  })
  it('a wedding has two, every other event one', () => {
    for (const [id, n] of Object.entries(names)) expect(!!n.groomName, id).toBe(!ANIMATED_DESIGNS[id].category)
  })
  it('use only letters every display font has', () => {
    expect(Object.values(names).map((n) => n.brideName + n.groomName).join('')).not.toMatch(/[љњјѓќџѕЉЊЈЃЌЏЅ]/)
  })
  it('are the ones the designs show', () => {
    expect(DESIGN_PRESETS['kids-space'].defaultConfig).toMatchObject(names['kids-space'])
  })
})
