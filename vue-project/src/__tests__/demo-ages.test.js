import { describe, it, expect } from 'vitest'
import { ANIMATED_DESIGNS } from '@/animated/catalog.js'
import { ANIMATED_ORDER } from '@/animated/order.js'
import { demoAgeOf } from '@/animated/demoAges.js'

const place = (id) => { const i = ANIMATED_ORDER.indexOf(id); return i < 0 ? Infinity : i }
const ages = (adult) => Object.keys(ANIMATED_DESIGNS)
  .filter((id) => ANIMATED_DESIGNS[id].category === 'BIRTHDAY' && (ANIMATED_DESIGNS[id].group === 'adult') === adult)
  .sort((a, b) => place(a) - place(b))
  .map((id) => demoAgeOf(id, null))

describe('the ages on the birthday designs\' examples', () => {
  it('children\'s are 1 to 13, and never the same next to each other', () => {
    const list = ages(false)
    expect(list.length).toBeGreaterThanOrEqual(70)
    expect(new Set(list).size).toBe(13)
    list.forEach((age, i) => {
      expect(age).toBeGreaterThanOrEqual(1)
      expect(age).toBeLessThanOrEqual(13)
      expect(age).not.toBe(list[i + 1])
    })
  })
  it('grown-ups\' are all different', () => {
    const list = ages(true)
    expect(new Set(list).size).toBe(list.length)
    for (const age of list) expect(age >= 18 && age <= 99).toBe(true)
  })
})
