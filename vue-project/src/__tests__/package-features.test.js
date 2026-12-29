import { describe, it, expect } from 'vitest'
import { addedFeatures, comparisonRows, highlightedFeatures, isShared, sectionsOf } from '@/utils/packageFeatures'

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

describe('a price card', () => {
  const many = (n) => Array.from({ length: n }, (_, i) => f(`Ставка ${'абвгдѓежзѕ'[i]}`))

  it('names six things for a wedding, five for another occasion and four for a gallery', () => {
    const pkg = (packageType) => ({ packageType, features: many(10) })
    expect(highlightedFeatures(pkg('INV_BASIC'), undefined, 'WEDDING', 'mk')).toHaveLength(6)
    expect(highlightedFeatures(pkg('INV_BASIC'), undefined, 'PROM', 'mk')).toHaveLength(5)
    expect(highlightedFeatures(pkg('GALLERY_BASIC'), undefined, 'GALLERY', 'mk')).toHaveLength(4)
  })

  it('puts the most telling first, and fills the place of one that was renamed', () => {
    const premium = { packageType: 'INV_PREMIUM', features: [...many(5), f('Буџет и следење трошоци'), f('Вклучена QR галерија до 5 GB · 24 месеци')] }
    expect(highlightedFeatures(premium, undefined, 'WEDDING', 'mk')).toEqual([
      'Вклучена QR галерија до 5 GB · 24 месеци', 'Буџет и следење трошоци', 'Ставка а', 'Ставка б', 'Ставка в', 'Ставка г',
    ])
  })
})

describe('the parts of a wedding comparison', () => {
  it('hold every row once, whatever it is called', () => {
    const names = ['Анимирано отворање', 'Save the Date со ист линк', 'Листа на гости во PDF', 'Распоред на гости по маси', 'Увоз на музичка листа од Spotify', 'Музика во позадина', 'Нешто сосема ново']
    const sections = sectionsOf(comparisonRows([{ features: names.map((name) => f(name)) }], 'mk'))
    expect(sections.map(({ key, rows }) => [key, rows.map((row) => row.label)])).toEqual([
      ['design', ['Анимирано отворање', 'Музика во позадина']], ['invitation', ['Save the Date со ист линк']], ['guests', ['Листа на гости во PDF']],
      ['hall', ['Распоред на гости по маси']], ['music', ['Увоз на музичка листа од Spotify']], ['other', ['Нешто сосема ново']],
    ])
  })
})
