import { describe, it, expect } from 'vitest'
import { addedFeatures, comparisonRows, isShared } from '@/utils/packageFeatures'

const f = (mk, included = true) => ({ name: mk, nameI18n: { mk }, included })
const basic = { features: [f('Мапа'), f('Распоред на гости по маси', false)] }
const pro = { features: [f('Мапа'), f('Распоред на гости по маси'), f('Пристап до сликите 1 година')] }
const premium = { features: [f('Мапа'), f('Распоред на гости по маси'), f('Пристап до сликите 2 години'), f('Детален PDF')] }

describe('what a package adds', () => {
  it('lists only what the one below does not have, a bigger number included', () => {
    expect(addedFeatures(basic, undefined, 'mk')).toEqual(['Мапа'])
    expect(addedFeatures(pro, basic, 'mk')).toEqual(['Распоред на гости по маси', 'Пристап до сликите 1 година'])
    expect(addedFeatures(premium, pro, 'mk')).toEqual(['Пристап до сликите 2 години', 'Детален PDF'])
  })

  it('does not repeat "everything from the previous package"', () => {
    expect(addedFeatures({ features: [f('Се од претходниот пакет'), f('Детален PDF')] }, basic, 'mk')).toEqual(['Детален PDF'])
  })

  it('compares in rows, with the number that differs in the cell', () => {
    const rows = comparisonRows([basic, pro, premium], 'mk')
    expect(rows.map((row) => [row.label, row.cells])).toEqual([
      ['Мапа', [true, true, true]],
      ['Распоред на гости по маси', [false, true, true]],
      ['Пристап до сликите', [false, '1 година', '2 години']],
      ['Детален PDF', [false, false, true]],
    ])
    expect(rows.filter(isShared).map((row) => row.label)).toEqual(['Мапа'])
  })
})
