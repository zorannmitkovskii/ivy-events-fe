import { describe, it, expect } from 'vitest'
import { demoBasicsLeft } from '@/utils/demoBasics'
import { invitationPageKey } from '@/utils/invitationPageKey'
import { DESIGN_PRESETS } from '@/config/designPresets/index.js'
import { getFutureWeddingDate, toLocalISO } from '@/utils/date'

const demo = DESIGN_PRESETS['coastal-breeze'].defaultConfig
const own = { brideName: 'Ана', groomName: 'Марко', weddingDateTime: '2031-02-03T17:00:00', venue: 'Кај нас' }

describe('demoBasicsLeft (FD-06a §3)', () => {
  it('names every part that is still the example, in the Info panel\'s order', () => {
    const wall = toLocalISO(getFutureWeddingDate(), '16:00:00')
    expect(demoBasicsLeft({ ...demo, weddingDateTime: wall })).toEqual(['brideName', 'date', 'location'])
  })
  it('one own name is not enough: the other is still the example', () => {
    expect(demoBasicsLeft({ ...own, groomName: demo.groomName }, 'coastal-breeze')).toEqual(['brideName'])
  })
  it('a name some other design\'s example has is the person\'s own', () => {
    expect(demoBasicsLeft({ ...own, brideName: 'Ива' }, 'boho')).toEqual([])
    expect(demoBasicsLeft({ ...own, brideName: 'Лука', groomName: '' }, 'kids-pirates')).toEqual([])
  })
  it('a whole example is one in any design', () => {
    const { brideName, groomName } = DESIGN_PRESETS.ohrid.defaultConfig
    expect(demoBasicsLeft({ ...own, brideName, groomName }, 'boho')).toEqual(['brideName'])
  })
  it('nothing for the person\'s own', () => {
    expect(demoBasicsLeft(own)).toEqual([])
  })
})

describe('invitationPageKey (FD-06a)', () => {
  const key = (query, name = 'weddingInvitation') => invitationPageKey({ name, query })
  it('the editor and its guest preview are one page; the demo and the small preview another', () => {
    expect(key({ edit: 'true', new: '1' })).toBe(key({ preview: '1', new: '1' }))
    expect(key({})).toBe(key({ preview: '1', embed: '1' }))
    expect(key({})).not.toBe(key({ edit: 'true' }))
  })
  it('an event sent on to its saved design starts anew; its editor does not', () => {
    const at = (design, query) => invitationPageKey({ name: 'weddingInvitation', params: { design }, query: { eventId: 'e1', ...query } })
    expect(at('satin-bow', {})).not.toBe(at('lavender', {}))
    expect(at('satin-bow', { edit: 'true' })).toBe(at('lavender', { edit: 'true' }))
  })
  it('no key for other routes', () => {
    expect(key({}, 'home')).toBeUndefined()
  })
})
